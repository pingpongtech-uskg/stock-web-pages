"""Regression tests for bounded ownership generations."""
import tempfile
import unittest
from pathlib import Path

from pipeline.ownership_queue import new_state, save_receipt, load_state
from scripts.update_ownership_checkpoint import compact_checkpoint, TDCC_HISTORY_URL, MOPS_URL


class RetentionTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.files = self.root / 'receipts'
        self.files.mkdir()
        self.state = new_state(['2330'], [], '2026-12-18')

    def receipt(self, raw, day, source='DIRECTOR_PERIODS', url='https://openapi.twse.com.tw/v1/opendata/t187ap11_L'):
        return save_receipt(self.files, raw, source=source, url=url, parameters={},
                            retrieved_at=f'2026-12-{day:02d}T00:00:00Z', source_date=None, rows=[])

    def test_rotates_discovery_per_endpoint_and_preserves_shared_raw(self):
        old = self.receipt(b'old', 1)
        shared = self.receipt(b'shared', 2)
        current = self.receipt(b'shared', 3)
        dates = self.receipt(b'dates', 3, 'TDCC_DATES', TDCC_HISTORY_URL)
        state = {**self.state, 'receipts': [old, shared, current, dates]}
        result = compact_checkpoint(state, self.root)
        self.assertEqual(result['receipts'], [current, dates])
        self.assertEqual(load_state(self.root/'queue.json'), result)
        self.assertEqual({p.name for p in self.files.iterdir()},
                         {r[k] for r in [current, dates] for k in ['receiptFile', 'rawFile']})
        self.assertEqual(compact_checkpoint(result, self.root), result)
        self.assertEqual(len(state['receipts']), 4)

    def test_preserves_nested_comparison_evidence_and_drops_expired_rows(self):
        receipts = [self.receipt(bytes([day]), day, 'MOPS', MOPS_URL) for day in range(1, 5)]
        def observation(i, month):
            return {'code': '2330', 'period': month, 'source': 'MOPS',
                    'rawReceiptPath': 'receipts/'+receipts[i]['receiptFile']}
        rows = [observation(0, '2022-01'), observation(1, '2025-11'),
                {**observation(2, '2026-11'), 'sourceObservations':
                 [observation(2, '2026-11'), observation(3, '2026-11')]}]
        result = compact_checkpoint({**self.state, 'rows': rows, 'receipts': receipts}, self.root)
        self.assertEqual(result['rows'], rows[1:])
        self.assertEqual(result['receipts'], receipts[1:])

    def test_daily_replays_keep_latest_conflicts_and_verify_offline(self):
        from unittest.mock import patch
        from pipeline.ownership_inputs import merge_ownership_rows
        from scripts import update_ownership_checkpoint as checkpoint
        worker = checkpoint.make_worker(self.root, ['2330'], '2026-12-18')
        state = self.state
        for day, pct in [(1, 10), (8, 20), (8, 20), (8, 30)]:
            raw = f'資料日期,證券代號,持股分級,占集保庫存數比例%\n202612{day:02d},2330,15,{pct}\n'
            with patch.object(checkpoint, '_request', return_value=raw.encode()), \
                    patch.object(checkpoint, 'utc_now', return_value=f"2026-12-1{len(state['receipts'])}T00:00:00Z"):
                batch = worker({'source': 'TDCC_LATEST'}, None)
            state = {**state, 'rows': merge_ownership_rows(state['rows'], batch['rows']),
                     'receipts': [*state['receipts'], *batch['receipts']]}
        result = compact_checkpoint(state, self.root)
        self.assertEqual(len(result['receipts']), 2)
        observations = result['rows'][0]['sourceObservations']
        self.assertEqual([row['largeHolderPct'] for row in observations], [20, 30])
        output = self.root/'snapshot.json'
        checkpoint._save_snapshot(output, checkpoint._snapshot(result))
        checkpoint.build_manifest(self.root, output, 'a'*40)
        self.assertEqual(checkpoint.validate_generation(self.root), [])
        (self.files/result['receipts'][0]['rawFile']).write_bytes(b'corrupt')
        self.assertTrue(checkpoint.validate_generation(self.root))

    def test_empty_mops_evidence_rotates_independently_for_each_active_period(self):
        def empty(year, day):
            return save_receipt(self.files, b'{}', source='MOPS', url=MOPS_URL,
                                parameters={'companyId': '2330', 'year': str(year), 'month': '11'},
                                retrieved_at=f'2026-12-{day:02d}T00:00:00Z', source_date=None, rows=[])
        receipts = [empty(114, 1), empty(114, 2), empty(115, 3), empty(113, 4)]
        result = compact_checkpoint({**self.state, 'receipts': receipts}, self.root)
        self.assertEqual(result['receipts'], receipts[1:3])

    def test_partial_director_refresh_keeps_last_proof_for_missing_code(self):
        state = new_state(['2330', '2317'], [], '2026-12-18')
        periods = {'2330': '2026-11', '2317': '2026-10'}
        def discovery(day, codes):
            return save_receipt(self.files, bytes([day]), source='DIRECTOR_PERIODS',
                                url='https://openapi.twse.com.tw/v1/opendata/t187ap11_L', parameters={},
                                retrieved_at=f'2026-12-{day:02d}T00:00:00Z', source_date=None,
                                rows=[{'code': code, 'period': periods[code]} for code in codes])
        receipts = [discovery(1, periods), discovery(2, periods), discovery(3, ['2330'])]
        result = compact_checkpoint({**state, 'directorPeriods': periods, 'receipts': receipts}, self.root)
        self.assertEqual(result['receipts'], receipts[1:])
