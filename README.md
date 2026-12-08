# 台股三策略選股

首頁是三個策略 tab：投信關注、成長改善、低位觀察。三個 tab 共用 TWSE＋TPEx 官方投信十日買超前 100 的 A 母體；切換 tab 後才顯示該策略股票。

## 策略 tab 與篩選條件

- **投信關注**：顯示官方投信十日淨買超前 10 相對前一交易日的新進榜。估值不影響名次或入選。
- **成長改善**：同一個 A 母體，成長健康檢查至少 4/5（80%），且總報酬本益比 ≥ 1.2。依總報酬本益比排序。
- **低位觀察**：同一個 A 母體，要求合格的 3.5 年價格回歸，`Z ≤ 0` 且 `slope > 0`。嚴格低位使用 `Z ≤ -1`。

三個 tab 共用總報酬估值。公式與輸入規則見 [總報酬估值契約](docs/GROWTH_VALUATION.md)。

```text
保守獲利成長率 = 多年度 EPS CAGR × 0.8
總報酬率（百分點）= 保守獲利成長率 × 100 + 已確認現金股利殖利率 × 100
總報酬本益比 = 總報酬率（百分點）÷ 目前 PE
Forward EPS = TTM EPS ×（1 + 保守獲利成長率的小數值）
總報酬估值參考價 = Forward EPS × 總報酬率（百分點）
```

缺已確認股利、缺多年度 EPS 或遇極端外推時，估值參考價顯示為不可用。

## 目前範圍

- 今日研究、選股器、排行榜、個股、比較、自選與紀律、策略檢驗、方法與資料八頁。
- 3.5 年固定窗口線性回歸（`[市場日−1278 天, 市場日]`，舊快照多出的歷史不會把窗口變寬）、十個市場交易日投信指標、三個月營收成長公式都有單元測試。
- FinMind client 有 token 不落前端、30 秒 timeout、最多三次嘗試、Retry-After、402/429 停止、每 run 300 次且不超過帳號剩餘 80% 的預算閘門。
- 發布器會以 yfinance `Adj Close` 補齊 3.5 年價格回歸；若 Yahoo 暫時不可用，才退回明示的 FinMind 未調整收盤代理。
- 財務品質保留嚴格三年規則，同時呈現 yfinance 最新年度淨利、營業現金流、營業利益率、ROE 與淨負債／EBITDA 代理；代理不冒稱正式通過。低基期成長／品質榜由發布器分別計算，共同要求合格價格、Z≤−1、正向 slope，投信名次只作排序。
- 投信榜把 TPEx 張數換算成股，再與 TWSE 股數合併計算十個交易日淨買超。
- 每次發布提供篩選漏斗與 manifest。 `scripts/verify_snapshot.py` 檢查覆蓋率、估值、3.5 年窗口及 manifest 的 `codeCommit`、`formulaVersions` 和 `rankingsHash`。
- 股票策略使用普通股。 `funnel.instrumentExcluded` 記錄排除的 ETF、ETN 與權證。
- 自選／筆記／交易紀錄留在瀏覽器本機 IndexedDB；匯出檔由使用者自己保存，不做雲端同步。

## 啟動

```bash
npm install
npm run test:unit
npm run typecheck
npm run build
npm run dev
```

打開 `http://localhost:5173`。若尚未生成 `public/data/latest.json`，網站會顯示資料不可用狀態，不會偷偷塞示範股票。

## 生成 FinMind 快照

正式執行時把 token 放在執行環境或 GitHub Actions secret `FINMIND_TOKEN`。本機可從 Infisical 取值後，以記憶體環境變數傳給腳本；token 不寫入檔案、前端或 log：

```bash
FINMIND_TOKEN='(由安全注入工具提供)' python3 scripts/fetch_finmind.py --output public/data
python3 scripts/refresh_snapshot.py --output public/data
python3 scripts/verify_snapshot.py
```

`fetch_finmind.py` 只建立來源 seed；`refresh_snapshot.py` 才發布 3.5 年 enrichment release；`verify_snapshot.py` 不通過就不可 build/deploy。上面只是介面示意；不要把真實 token 寫進 shell history、repo 或聊天。腳本只使用 `https://api.finmindtrade.com/api/v4/data`，另以 `https://api.web.finmindtrade.com/v2/user_info` 讀取配額資訊。不能取得配額時會 fail closed，不以未知額度冒險抓取。

## 資料與研究邊界

- 金融資料來源 allowlist 只有 FinMind、TWSE、TPEx、yfinance；目前發布器會用 FinMind 的法人／營收／財報資料，並用 yfinance 補齊調整後價格與最新年度財務代理。
- 公開快照會保留 yfinance 的來源標記、期間與處理版本；若 yfinance 不可用，才退回明示的 FinMind 未調整收盤代理，不能把代理誤稱為正式條件。
- 產品條件是研究規則，不是投資建議、報酬保證或已證明的護城河。50% CAGR／30% 回撤目標若資料不足，顯示 `not_evaluable`。
- 這個 base 不是完整 P5 回測認證。研究頁會明示資料與績效缺口。

目前所有策略共用 A 母體：TWSE＋TPEx 官方每日投信買賣超合併後，最近 10 個市場日累積淨買超前 100。每日先保存當期與前一期完整排行，再只對這 100 檔抓取與計算，避免把有限的免費資料與運算分散到全市場。每個數值保留來源、期間與口徑；研究代理候選不代表投資建議或績效。

完整產品規格見 `PLAN.md`；可用資料盤點與替代策略見 `docs/SOURCES.md`、`docs/RESEARCH_PROTOCOL.md`。
