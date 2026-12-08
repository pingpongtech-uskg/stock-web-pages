import type { ChipReference, RankingRow, MetricStatus } from '../domain/types'
import { statementDogHealthCheckUrl } from '../domain/statementDog'
import type { StrategyKey, StrategyPresentation } from '../domain/strategyPresentation'
import { trackEvent } from '../domain/events'
import { EmptyState } from './EmptyState'

interface StrategyCardProps {
  presentation: StrategyPresentation
  rows: RankingRow[]
}

export function StrategyCard({ presentation, rows }: StrategyCardProps) {
  const visibleRows = rows.filter((row) => isRenderableRow(row, presentation.key))
  return (
    <section className={`strategy-card accent-${presentation.accent}`} data-strategy={presentation.key}>
      <header className="strategy-card-header">
        <div>
          <p className="strategy-eyebrow">{presentation.horizon}</p>
          <h2>{presentation.title}</h2>
          <p className="strategy-subtitle">{presentation.subtitle}</p>
        </div>
        <strong className="strategy-count">{visibleRows.length} 檔</strong>
      </header>

      <div className="strategy-description">
        <p>{presentation.description}</p>
        <p><strong>條件：</strong>{presentation.condition}</p>
        <p><strong>怎麼篩：</strong>{presentation.selection}</p>
        <p><strong>{presentation.valuationNote}</strong></p>
        <p className="valuation-formula"><strong>總報酬本益比（本站整理）：</strong>{presentation.valuationFormula}</p>
      </div>

      {visibleRows.length ? (
        <div className="stock-list" aria-label={`${presentation.title}股票清單`}>
          {visibleRows.map((row) => (
            <StockRow key={`${presentation.key}-${row.code}`} row={row} metricLabel={presentation.metricLabel} strategy={presentation.key} />
          ))}
        </div>
      ) : (
        <EmptyState title="目前沒有可顯示候選" body={presentation.emptyBody} />
      )}
    </section>
  )
}

function isRenderableRow(row: RankingRow, strategy: StrategyKey): boolean {
  if (strategy === 'trust') return row.entryStatus === 'new'
  if (strategy === 'lowPosition') {
    return row.status !== 'fail'
      && row.status !== 'not_applicable'
      && Number.isFinite(row.zScore)
      && Number.isFinite(row.slope)
  }
  return row.status !== 'fail' && row.status !== 'not_applicable'
}

function regressionWindowLabel(row: RankingRow): string | null {
  if (!row.regressionStart || !row.regressionEnd) return null
  const observations = Number.isFinite(row.regressionObservations) ? Number(row.regressionObservations) : null
  const expected = Number.isFinite(row.regressionExpectedObservations) ? Number(row.regressionExpectedObservations) : null
  const basisText = row.priceBasis === 'adjusted' ? 'Adj Close' : row.priceBasis === 'raw_proxy' ? '未調整收盤' : ''
  const countText = observations !== null && expected !== null ? `${observations}/${expected} 筆` : null
  const meta = [countText, basisText].filter(Boolean).join('，')
  return meta ? `回歸 ${row.regressionStart}～${row.regressionEnd}（${meta}）` : `回歸 ${row.regressionStart}～${row.regressionEnd}`
}

function formatMaybePrice(value: number | null | undefined): string {
  return Number.isFinite(value) ? formatPrice(Number(value)) : '—'
}

function formatMaybeTotalReturnPe(value: number | null | undefined): string {
  return Number.isFinite(value) ? Number(value).toFixed(2) : '不可用'
}

function growthValuationInputsLabel(row: RankingRow): string | null {
  const parts: string[] = []
  if (Number.isFinite(row.growthConservativeGrowth)) parts.push(`保守成長 ${(Number(row.growthConservativeGrowth) * 100).toFixed(1)}%`)
  if (Number.isFinite(row.growthDividendYield)) parts.push(`股利殖利率 ${(Number(row.growthDividendYield) * 100).toFixed(2)}%`)
  if (Number.isFinite(row.currentPe)) parts.push(`PE ${Number(row.currentPe).toFixed(2)}`)
  if (Number.isFinite(row.growthForwardEps)) parts.push(`Forward EPS ${Number(row.growthForwardEps).toFixed(2)}`)
  return parts.length ? parts.join(' · ') : null
}

function formatZ(value: number | null | undefined): string {
  return Number.isFinite(value) ? `Z ${Number(value).toFixed(2)}` : 'Z —'
}

function growthHealthStatus(row: RankingRow): string {
  return row.lowPositionEvidence?.growthHealthStatus ?? row.growthHealth?.status ?? 'unknown'
}

function healthLabel(row: RankingRow): string {
  const status = growthHealthStatus(row)
  if (status === 'unknown') return '成長健康：未知／未評估'
  if (status === 'pass') return `成長健康：通過${row.growthHealth ? ` ${row.growthHealth.passCount}/${row.growthHealth.total}` : ''}`
  if (status === 'fail') return '成長健康：未通過'
  return '成長健康：不適用'
}

function healthBadgeClass(row: RankingRow): string {
  const status = growthHealthStatus(row)
  if (status === 'pass') return 'evidence-badge formal'
  if (status === 'fail') return 'evidence-badge fail'
  return 'evidence-badge observation'
}

function chipStatusLabel(status: ChipReference['status'], passLabel: string): string {
  if (status === 'pass') return passLabel
  if (status === 'fail') return '未通過'
  return '未知／待補資料'
}

function freshnessLabel(freshness: ChipReference['dataFreshness']): string {
  if (freshness === 'current') return '目前'
  if (freshness === 'stale') return '資料較舊'
  return '資料不可用'
}

function chipObservationLabel(indicator: ChipReference['largeHolderTrend'] | ChipReference['directorSupervisor12m']): string {
  const parts: string[] = []
  if (indicator.sourceDates?.length) parts.push(`官方觀察日期：${indicator.sourceDates.join('／')}`)
  if (indicator.historicalBackfill) parts.push(`歷史資料補取得：${indicator.retrievedAt || '取得時間待補'}；發布時間未確認`)
  return parts.length ? ` · ${parts.join(' · ')}` : ''
}

export function ChipReferenceSummary({ chip }: { chip: ChipReference }) {
  return (
    <aside className="chip-reference" aria-label="籌碼參考（不影響策略篩選）">
      <strong>籌碼參考（不影響策略篩選）</strong>
      <span>大股東：{chipStatusLabel(chip.largeHolderTrend.status, '近三個月觀察值逐期增加')}（{chip.largeHolderTrend.value}）</span>
      <small>大股東期別：{chip.largeHolderTrend.period}{chipObservationLabel(chip.largeHolderTrend)}</small>
      <span>董監：{chipStatusLabel(chip.directorSupervisor12m.status, '較去年同月持平或增加')}（{chip.directorSupervisor12m.value}）</span>
      <small>董監期別：{chip.directorSupervisor12m.period}{chipObservationLabel(chip.directorSupervisor12m)}</small>
      <span>股東人數：{chipStatusLabel(chip.shareholderCountTrend.status, '近三個月觀察值逐期減少')}（{chip.shareholderCountTrend.value}）</span>
      <small>股東人數期別：{chip.shareholderCountTrend.period}{chipObservationLabel(chip.shareholderCountTrend)}</small>
      <small>資料新鮮度：{freshnessLabel(chip.dataFreshness)}{chip.availableAt ? ` · 可用於 ${chip.availableAt}` : ''}{chip.sourceRefs.length ? ` · 來源：${chip.sourceRefs.join('／')}` : ''}</small>
    </aside>
  )
}

function StockRow({ row, metricLabel, strategy }: { row: RankingRow; metricLabel: string; strategy: StrategyKey }) {
  const href = statementDogHealthCheckUrl(row.code)
  const chipReference = row.chipReference
  const growth = strategy === 'growth'
  const observation = row.status !== 'pass'
  const lowPosition = strategy === 'lowPosition'
  const valuationAvailable = row.growthValuationStatus === 'available' && Number.isFinite(row.growthFairPrice)
  const totalReturnPe = valuationAvailable ? row.growthTotalReturnPe : null
  const growthInputsLabel = growthValuationInputsLabel(row)
  const windowLabel = regressionWindowLabel(row)
  const reason = knownReason(row.reason, row.valuationMethod === 'growth-total-return-pe' ? row.valuationGrowthMethodLabel : undefined, row.status)
  const content = (
    <>
      <span className="stock-rank">{String(row.rank).padStart(2, '0')}</span>
      <span className="stock-main">
        <strong>{row.code} {row.name}</strong>
        <small>{row.sector || '產業未填'}</small>
        <span className="stock-evidence">
          <em className={observation ? 'evidence-badge observation' : 'evidence-badge'}>{lowPosition ? '價格／回歸觀察' : observation ? '觀察候選' : '策略條件'}</em>
          {!lowPosition && growth && <em className="evidence-badge formal">總報酬估值</em>}
          {strategy === 'trust' && row.entryStatus === 'new' && <em className="evidence-badge new-entry">新進榜</em>}
          {strategy === 'trust' && row.entryStatus === 'retained' && <em className="evidence-badge">續留</em>}
          {strategy === 'trust' && row.entryStatus === 'unknown' && <em className="evidence-badge observation">前日排行待補</em>}
          {lowPosition && <em className={healthBadgeClass(row)}>{healthLabel(row)}</em>}
        </span>
        {row.dataFreshness === 'stale' && row.freshnessWarnings?.length ? (
          <small className="stock-freshness-warning">資料提醒：{row.freshnessWarnings.join('；')}</small>
        ) : null}
        <span className="stock-reason">{reason}</span>
      </span>
      <span className="stock-metric">
        <small>{metricLabel}</small>
        <strong>{lowPosition ? formatZ(row.zScore) : growth ? formatMaybeTotalReturnPe(totalReturnPe) : formatRankingValue(row)}</strong>
        {Number.isFinite(row.slope) && <small>slope {Number(row.slope).toFixed(3)}</small>}
      </span>
      <span className="stock-valuation">
        <small>總報酬本益比</small>
        <strong>{formatMaybeTotalReturnPe(totalReturnPe)}</strong>
        {Number(totalReturnPe) >= 1.2 && <em className="valuation-badge">≥ 1.20 低估研究</em>}
      </span>
      <span className="stock-prices">
        <span><small>現在價格</small><strong>{formatMaybePrice(row.currentPrice)}</strong></span>
        {valuationAvailable ? <>
          <span><small>總報酬估值參考價（本站整理）</small><strong>{formatMaybePrice(row.growthFairPrice)}</strong></span>
          <span><small>低估門檻參考價</small><strong>{formatMaybePrice(row.growthBuyZonePrice)}</strong></span>

        </> : <small className="valuation-unavailable">{row.growthValuationReason || '估值資料不足'}</small>}
        {windowLabel && <small className="stock-window">{windowLabel}</small>}
        {growthInputsLabel && <small className="stock-valuation-inputs">{growthInputsLabel}</small>}
      </span>
      {chipReference && strategy !== 'growth' && <ChipReferenceSummary chip={chipReference} />}
      <span className="health-link-label">財報狗健檢 ↗</span>
    </>
  )

  if (!href) return <div className="stock-link stock-link-invalid" data-stock-code={row.code}>{content}</div>
  return (
    <a
      className="stock-link"
      data-stock-code={row.code}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${row.code} ${row.name}${lowPosition ? '，價格／回歸觀察' : `，總報酬本益比 ${formatMaybeTotalReturnPe(totalReturnPe)}`}，開啟財報狗股票健檢`}
      onClick={() => trackEvent('candidate_external_open', { strategy, code: row.code })}
    >
      {content}
    </a>
  )
}

function knownReason(reason: string, methodLabel: string | undefined, status: RankingRow['status']) {
  const visible = reason.split(/[；;]/).map((part) => part.trim()).filter((part) => part && !/^(unknown|未知|待核對)$|peg|祖魯/i.test(part))
  if (status !== 'pass') visible.push('資料仍在觀察層級')
  if (methodLabel) visible.push(`成長輸入：${methodLabel}`)
  return visible.join('；') || '符合已知篩選條件'
}

function formatPrice(value: number) {
  return value.toLocaleString('zh-TW', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
}

function formatRankingValue(row: RankingRow) {
  if (row.value == null || !Number.isFinite(row.value)) return '—'
  return `${row.value.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}${row.valueLabel}`
}
