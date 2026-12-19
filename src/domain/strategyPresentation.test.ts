import { describe, expect, it } from 'vitest'
import { strategyPresentations, GROWTH_TOTAL_RETURN_FORMULA } from './strategyPresentation'

describe('strategy presentation', () => {
  it('keeps exactly three tabs in stable order', () => {
    expect(strategyPresentations.map((item) => item.key)).toEqual(['trust', 'growth', 'lowPosition'])
  })

  it('uses the same total-return formula for all three strategies', () => {
    expect(strategyPresentations.every((item) => item.valuationFormula === GROWTH_TOTAL_RETURN_FORMULA)).toBe(true)
    expect(GROWTH_TOTAL_RETURN_FORMULA).toContain('多年度 EPS 年複合成長率（CAGR）× 0.8')
    expect(GROWTH_TOTAL_RETURN_FORMULA).toContain('各自換算為百分點')
    expect(GROWTH_TOTAL_RETURN_FORMULA).toContain('總報酬本益比 ≥ 1.2')
    expect(GROWTH_TOTAL_RETURN_FORMULA).not.toMatch(/PEG|祖魯|Forward EPS/)
    expect(GROWTH_TOTAL_RETURN_FORMULA).toContain('400 × k × E × D')
    expect(GROWTH_TOTAL_RETURN_FORMULA).toContain('低估門檻參考價 k = 1.2')
  })

  it('explains the actual trust and low-position empty conditions', () => {
    const trust = strategyPresentations.find((item) => item.key === 'trust')!
    const low = strategyPresentations.find((item) => item.key === 'lowPosition')!
    expect(trust.emptyBody).toContain('投信十日淨買超前 10 新進榜')
    expect(trust.emptyBody).toContain('續留')
    expect(low.emptyBody).toContain('3.5 年回歸 Z ≤ 0')
    expect(low.emptyBody).toContain('slope > 0')
    expect(low.emptyBody).not.toContain('至少 4/5')
    expect(trust.emptyBody).not.toContain('成長率')
  })
})
