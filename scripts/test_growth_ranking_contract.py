"""Keep the total-return producer and publication gate aligned."""
import pytest

from pipeline.valuation import calculate_growth_total_return_valuation
from scripts.refresh_snapshot import _attach_valuation
from scripts.verify_snapshot import ranking_valuation_error


def growth_row():
    valuation = calculate_growth_total_return_valuation(
        current_price=100, current_pe=10, ttm_eps=10,
        earnings_growth=0.2, dividend_yield=0.02, cash_dividend=2,
    )
    return _attach_valuation(
        [{"code": "2330"}], {"2330": {"growthValuation": valuation}},
        require_growth_total_return_pe=1.2,
    )[0]


def test_producer_growth_without_optional_peg_passes_publication_gate():
    row = growth_row()
    assert "currentPeg" not in row
    assert row["fairPrice"] > 0
    assert ranking_valuation_error(row, "growth") is None


@pytest.mark.parametrize("field,value", [
    ("valuationMethod", "zulu-peg"), ("valuationFormulaVersion", "unknown"),
    ("growthValuationStatus", "unavailable"), ("extremeExtrapolation", True),
    ("currentPrice", None), ("currentPe", 0), ("currentEps", True),
    ("valuationGrowthInput", float("nan")), ("growthDividendYield", -0.01),
    ("growthTotalReturnPe", 1), ("growthConservativeGrowth", 0.1),
    ("growthForwardEps", None), ("growthFairPrice", 1),
    ("growthBuyZonePrice", 1), ("fairPrice", 1),
    ("valuePrice075", 75),
])
def test_growth_contract_rejects_incomplete_or_inconsistent_values(field, value):
    assert ranking_valuation_error({**growth_row(), field: value}, "growth")


def test_trust_accepts_the_same_valuation_without_using_it_as_a_ranking_gate():
    assert ranking_valuation_error({**growth_row(), "value": 200000}, "trust") is None


@pytest.mark.parametrize(("dividend_yield", "qualifies"), [
    (0.0199, False), (0.02, True), (0.0201, True),
])
def test_only_growth_rank_applies_the_inclusive_total_return_threshold(dividend_yield, qualifies):
    valuation = calculate_growth_total_return_valuation(
        current_price=100, current_pe=10, ttm_eps=10,
        earnings_growth=0.125, dividend_yield=dividend_yield, cash_dividend=100 * dividend_yield,
    )
    details = {"2330": {"growthValuation": valuation}}
    growth = _attach_valuation([{"code": "2330"}], details, require_growth_total_return_pe=1.2)
    assert bool(growth) is qualifies
    if qualifies:
        assert ranking_valuation_error(growth[0], "growth") is None
    for strategy in ("trust", "lowPosition"):
        row = _attach_valuation([{"code": "2330", "value": 123}], details)[0]
        assert row["value"] == 123
        assert ranking_valuation_error(row, strategy) is None


def test_optional_peg_does_not_hide_invalid_growth_formula():
    assert ranking_valuation_error(
        {**growth_row(), "currentPeg": 0.5, "growthFairPrice": 1}, "growth"
    )
