import type { Release } from './types'

export type StrategyKey = Extract<keyof Release['rankings'], 'trust' | 'growth' | 'lowPosition'>
export type StrategyAccent = 'hot' | 'growth' | 'low'

export interface StrategyPresentation {
  key: StrategyKey
  title: string
  subtitle: string
  horizon: string
  metricLabel: string
  description: string
  condition: string
  selection: string
  valuationNote: string
  valuationFormula: string
  emptyBody: string
  accent: StrategyAccent
}

export const GROWTH_TOTAL_RETURN_FORMULA = '保守獲利成長率 = 多年度 EPS 年複合成長率（CAGR）× 0.8。保守獲利成長率與已確認現金股利殖利率各自換算為百分點，相加得到總報酬率。總報酬本益比 = 總報酬率（百分點）÷ 目前 PE。E = TTM EPS，g = 保守獲利成長率（百分點，16.7% 取 16.7），D = 最近已確認的年度每股現金股利。參考價 P = (E × g + √((E × g)² + 400 × k × E × D)) ÷ (2 × k)。總報酬估值參考價 k = 1.0，低估門檻參考價 k = 1.2。總報酬本益比 ≥ 1.2 才列低估研究候選。缺已確認股利、缺多年度 EPS 或遇極端外推，估值參考價顯示為不可用。'

export const strategyPresentations: readonly StrategyPresentation[] = [
  {
    key: 'trust',
    title: '投信關注',
    subtitle: '官方十日淨買超新進榜',
    horizon: '數日～數週',
    metricLabel: '十日淨買超（股）',
    description: '只看今天新進入官方投信十日淨買超前 10 的股票；昨天已在前 10 內的續留股不顯示。',
    condition: '母體：兩市場官方十日買賣超前 100；今天榜單與前一交易日完整前 10 做差集。',
    selection: '篩選：TPEx 張數先換算成股；只保留 entryStatus=new，隔天不再新進榜即可消失。',
    valuationNote: '個股另列可用的總報酬估值。',
    valuationFormula: GROWTH_TOTAL_RETURN_FORMULA,
    emptyBody: '目前沒有官方投信十日淨買超前 10 新進榜股票。續留標的保留在榜單背景資料，不列為新進候選。',
    accent: 'hot',
  },
  {
    key: 'growth',
    title: '成長股',
    subtitle: '總報酬本益比（本站整理）',
    horizon: '6～36 個月',
    metricLabel: '總報酬本益比',
    description: '成長股不另建一個母體，直接在投信十日買超前 100 內尋找成長仍能支撐估值的標的。',
    condition: '母體：同一個投信十日買超前 100；總報酬本益比（本站整理） ≥ 1.2；且五項成長健康檢查至少 4/5（80%）。',
    selection: '篩選：使用可得完整年度 EPS 的多年度 CAGR；營收成長不代替獲利成長。缺已確認股利、多年度 EPS 或遇極端外推時不列為合理價候選。',
    valuationNote: '候選依總報酬本益比排序。',
    valuationFormula: GROWTH_TOTAL_RETURN_FORMULA,
    emptyBody: '目前沒有可列入成長股策略的候選；查看上方漏斗，區分缺少估值輸入、門檻未達與成長健康未達 4/5。',
    accent: 'growth',
  },
  {
    key: 'lowPosition',
    title: '低位觀察',
    subtitle: '共同 A 母體／3.5 年回歸',
    horizon: '6～24 個月',
    metricLabel: '3.5年 Z 值',
    description: '在同一個 A 母體內，觀察具有合格調整價歷史、長期趨勢向上，且目前價格位於 3.5 年回歸平均線下方的股票。',
    condition: '價格條件：合格調整價與 3.5 年回歸可用、Z ≤ 0、slope > 0。嚴格低位使用 Z ≤ -1。投信排名不是低位條件；財務健康狀態是旁證，不是價格觀察的必要門檻。',
    selection: '篩選：只列出正式訊號資格通過的調整價回歸觀察。raw proxy 或歷史不足不升級正式訊號。',
    valuationNote: '股票列提供 3.5 年回歸、成長健康狀態及可用的總報酬估值。',
    valuationFormula: GROWTH_TOTAL_RETURN_FORMULA,
    emptyBody: '目前沒有同時具備合格調整價歷史、3.5 年回歸 Z ≤ 0 與 slope > 0 的正式價格觀察。',
    accent: 'low',
  },
]
