# CLAUDE.md

Guidance for Claude Code (and any other contributor) working in this repository.

## What this is

RuneReport is a static, client-side web app that backtests Old School RuneScape
Grand Exchange trading strategies against real price history from the
[OSRS Wiki Real-time Prices API](https://oldschool.runescape.wiki/w/RuneScape:Real-time_Prices).
Most GE tools answer "what should I buy right now?" RuneReport answers "would this
strategy have worked?": it replays user-defined buy/sell rules against an item's price
history while enforcing the budget, the GE buy limit and the 2% GE tax.

- Plain HTML, CSS and vanilla JavaScript. No build step, no framework, no backend.
- No accounts: everyone is a guest. Saved reports live in the browser's localStorage.
- User flow: find an item, set budget, time window and buy/sell conditions on the item
  page, Generate Report, view the report, optionally Save, reopen it from Saved Reports.

Credits: RuneReport started as a team capstone project,
[7Limes/CEN4090L-Project](https://github.com/7Limes/CEN4090L-Project). This repo continues it from
commit `9288141`, the state the team turned in. The README credits each member; keep those
credits when editing it.

## Repo layout

```
index.html / index.js / style.css    Homepage: search, Best Deals (top 5 by potential profit), Mini Report
browse/                              Browse all items: prefix search, sort, sort direction, pagination (10/page)
individual_item/
  index.html / index.js              Item stats (prices, margin after tax, volume, limit), Generate Report hand-off
  price_chart.js                     24-hour price chart (Chart.js, v2 timeseries lookback=7d, last 24h shown)
  report_settings.js                 Report Settings UI: budget, time window, buy/sell condition rows (AND/OR)
item_report/
  index.html / index.js              Reads settings from sessionStorage, runs the backtest, renders it
  save_report.js                     Save button; reopening a saved report (?report=<id>)
saved_reports/                       Saved Reports list, newest first, 10 per page, Delete with inline confirm
components/
  navbar.js                          Builds the same navbar on every page, highlights the current page
  geTax.js                           geTax(sellPrice): classic global function
  backtest/
    contract.js                      Data contract (JSDoc typedefs), WINDOWS/METRICS/OPERATORS/JOINS, validateSettings
    conditions.js                    metricValue, evaluateConditions, evaluateSeries, validateConditions
    history.js                       loadHistory(itemId, window): /timeseries -> SeriesPoint[]; buildSeries
    simulate.js                      simulate(series, settings, item, geTax), buyAndHoldProfit
    engine.js                        runBacktest(settings): the public entry point; summarize()
report_out/
  format.js                          Number/date formatting helpers
  chart.js                           Report price chart with buy/sell markers (Chart.js)
  render.js                          ReportOut.renderReport(result, container), ReportOut.renderMessage(...)
  report_out.css
fonts/                               OsFont (Paradoxis/OSRS-Font-Parser, MIT; keep its license file) + RuneScape Chat Font
e2e/run.js                           Playwright browser smoke test with every external request mocked
```

## Architecture rules (don't break these)

1. **Classic scripts only, no ES modules.** The site must work when `index.html` is
   opened straight from disk (`file://`), and browsers block `type="module"` scripts there.
   - Shared code attaches to globals: `Backtest`, `ReportOut` and `geTax`.
   - Backtest files are IIFEs. They also `module.exports` when loaded in Node, so they can
     be unit tested with `require()`.
2. **Top-level names are shared between classic scripts.** Two page scripts declaring the
   same top-level `const` is a SyntaxError. Keep new shared code inside IIFEs and attach
   it to an existing global namespace.
3. **Render API data with `textContent`, never `innerHTML`.**
4. **External dependencies:** Chart.js 4.6.1 from `cdn.jsdelivr.net`, the prices API at
   `prices.runescape.wiki`, and item icons from `oldschool.runescape.wiki/images/`.
   Nothing else; don't add a bundler or package manager to the site itself.
5. **Each backtest file checks its dependencies** and throws a clear error if something it
   needs hasn't loaded. Keep that pattern in new files.

### Script load order

As on `item_report/index.html`:

1. Chart.js from the CDN
2. `components/geTax.js`
3. `components/backtest/contract.js`, then `conditions.js`, `history.js`, `simulate.js`, `engine.js`
4. `report_out/format.js`, `chart.js`, `render.js`
5. the page's `index.js`, then `save_report.js`

`components/navbar.js` loads first on every page, and `fonts/os-font.js` last. The homepage
loads `geTax` and all five backtest files (for the Mini Report). The item page loads only
`geTax` and `contract.js` (for validation).

## Data sources (OSRS Wiki Real-time Prices API)

| Endpoint | Used by |
|---|---|
| `/api/v1/osrs/mapping` | Every page that needs names, icons, buy limits (the engine's `lookUpItem` caches it per page load) |
| `/api/v1/osrs/latest`, `/api/v2/osrs/latest?id=` | Homepage, item page current prices |
| `/api/v1/osrs/24h`, `/api/v1/osrs/1h` | Best Deals, item page volume |
| `/api/v1/osrs/timeseries?id=&timestep=1h\|6h\|24h` | Backtest history (up to 365 points) |
| `/api/v2/osrs/timeseries?id=&lookback=7d` | Item page price chart (the only lookback with hourly points) |

`avgHighPrice`/`high` is the **instant-buy** price (what a buyer pays right away).
`avgLowPrice`/`low` is the **instant-sell** price. Wiki content is CC BY-NC-SA 3.0; keep the
project non-commercial.

### Browser storage

- **sessionStorage `sentReport`:** the `BacktestSettings` handed from the item page to the
  report page. Cleared before each new hand-off.
- **localStorage `savedReports`:** a JSON array, newest first. Each entry is
  `{ id (Date.now()), itemId, itemName, icon, saveDate, result }`, where `result` is the full
  `BacktestResult`. Saved reports are re-rendered from `result`, so fresh and saved reports
  look identical. Deleting one on the Saved Reports page re-reads the list and writes it back
  without that `id`; an old `?report=<id>` link then shows "This saved report no longer exists".

### Homepage panels

- **Best Deals:** for each item, margin from last-hour prices after 2% tax; quantity is the
  smallest of the buy limit, 5% of daily buy volume, 5% of daily sell volume, and what
  10m gp buys; potential profit = quantity x margin after tax. Shows the top 5. Loads once
  per visit.
- **Mini Report:** backtests the #1 Best Deal with a fixed strategy:
  `{ budget: 10000000, window: "7d", buy: [price_change lte -1], sell: [price_change gte 1] }`.

## Backtest engine spec

Public API: `const result = await Backtest.runBacktest(settings);`. It rejects with an
`Error` whose `validationErrors` lists the problems when settings are invalid; network and
data errors have readable messages. Pipeline: `validateSettings` -> `lookUpItem` (`/mapping`)
-> `loadHistory` -> `simulate` -> `summarize`.

### Settings (`BacktestSettings`)

```js
{
  itemId: 4151,              // whole number > 0
  budget: 10000000,          // gp, whole number > 0
  window: "1m",              // "7d" | "1m" | "6m" | "1y"
  buy:  [ { metric, operator, threshold }, { metric, operator, threshold, join } ],
  sell: [ { metric, operator, threshold } ]
}
// metric:    "price" | "price_change" | "volume" | "margin"
// operator:  "gt" | "lt" | "gte" | "lte"
// threshold: a number; price and volume thresholds can't be negative
// join:      "and" | "or", required on every row except the first (ignored there)
```

The allowed values must match the dropdowns in `individual_item/index.html`.
`validateSettings` returns readable messages ("Budget: ...", "Buy condition 2: choose AND
or OR.") in a fixed order.

### Result (`BacktestResult`)

```js
{
  isSample: false,
  settings,                  // deep copy of the input
  timestep: "6h",            // "1h" | "6h" | "24h"
  series:  [ { time, buyPrice, sellPrice, volume } ],            // oldest first; time in Unix SECONDS; prices may be null
  trades:  [ { time, side, quantity, price, tax, cashAfter } ],  // side "buy" | "sell"; tax is 0 on buys
  summary: { startingBudget, endingValue, netProfit, returnPercent, completedTrades, winningTrades,
             winRate, totalTax, buyAndHoldProfit, buyAndHoldReturnPercent, openQuantity,
             unrealizedValue, noTrades }
}
```

Money is in gp. Percentages are not rounded. The result is plain JSON-safe data.

### Time windows (`Backtest.WINDOWS`)

| Key | Label | API timestep | Steps |
|---|---|---|---|
| 7d | Last 7 days | 1h | 168 |
| 1m | Last month | 6h | 120 |
| 6m | Last 6 months | 24h | 180 |
| 1y | Last year | 24h | 365 |

### History (`history.js`)

- Requests `/v1/osrs/timeseries?id=&timestep=` (v1, because only v1 covers every window).
- The series always has exactly `steps` points on a regular grid, ending at the last
  finished step. Missing steps are filled with `buyPrice: null, sellPrice: null, volume: 0`.
- Mapping: `avgHighPrice` -> `buyPrice`, `avgLowPrice` -> `sellPrice`,
  `highPriceVolume + lowPriceVolume` -> `volume`.
- Errors if fewer than 2 steps have prices.
- `buildSeries(entries, window, nowSeconds)` is separate from the download so it can be
  tested; `loadHistory` accepts `options.fetch` to inject a fake fetch.

### Metrics (`conditions.js`)

- **price:** `buyPrice`
- **volume:** `volume`
- **margin:** `buyPrice - sellPrice - geTax(buyPrice)`
- **price_change:** percent change of `buyPrice` against the step exactly 24 hours earlier;
  `null` in the first 24 hours of the window.

A condition whose value is `null` is false. Rows combine **top to bottom**, each joined to
the running result by its own AND/OR, with no AND-before-OR precedence
(`A OR B AND C` means `(A OR B) AND C`).

### Simulation (`simulate.js`)

- **One position at a time.** Not holding and the buy signal is true: buy. Holding and the
  sell signal is true: sell everything. A step does at most one of the two.
- **Fills:** buys at the step's `buyPrice` (instant-buy), sells at its `sellPrice`
  (instant-sell). A step whose price for that side is null is skipped.
- **Quantity** = the smallest of what the cash affords, the remaining GE buy limit, and that
  step's `volume`. If that is 0, nothing is bought.
- **Buy limit:** `item.limit` per 4 hours. On 1h steps the 4-hour timer is tracked exactly;
  a 6h step allows 1 limit, a 24h step allows 6. Items with no known limit are capped by
  cash and volume only.
- **Tax:** each sale pays `quantity x geTax(sellPrice)`.
- **End of window:** an open position is not sold; it's returned as `openQuantity`/`openCost`.

### Summary (`engine.js` `summarize`)

- A completed trade is a buy followed by its sale. A win is a sale whose proceeds after tax
  exceed the buy cost.
- `unrealizedValue` values the open quantity at the last available sell price, after tax.
- `endingValue = cash + unrealizedValue`.
- `buyAndHoldProfit`: buy at the first step with a buy price, sell at the last step with a
  sell price, using the same budget, caps and tax.

### GE tax (`components/geTax.js`)

`sellPrice < 50` -> 0. Otherwise `floor(sellPrice x 0.02)`, capped at 5,000,000 per item.
The game's tax-exempt items are not handled yet.

### Report output (`report_out/`)

`ReportOut.renderReport(result, container)` shows the period tested, headline stats, a
verdict against buy-and-hold, the strategy's conditions (with a note when AND and OR are
mixed), a price chart with buy/sell markers, and a trade table (Date, Action, Quantity,
Price, Tax, Profit, Cash after). `renderMessage` covers errors and "no trades". It only
reads the result, so keep it free of side effects.

## Conventions

- **Issues:** titled `area - description` (e.g. `backtester - trade simulation`,
  `homepage - mini reports`). Label bugs `bug`.
- **Branches:** `<issue#>_<short_name>` (e.g. `1_claude_md_e2e`).
- **Commits:** imperative mood, ending `- closes #N` or `- part of #N`.
- **Code:** 4-space indentation, double quotes, `const`/`let` in new code, plain-language
  user-facing error messages.

## Workflow

- Work on a feature branch named `<issue#>_<short_name>`. Never commit or push to `main`
  and never merge; `main` is protected and the maintainer reviews and merges.
- Every change is linked to an issue. Commit messages end `- closes #N` or `- part of #N`.
  Co-Authored-By trailers are fine.
- Run the tests before pushing. Then push the branch and open a PR that links the issue
  and explains what changed and how it was tested.
- Keep this file up to date when the architecture, conventions or roadmap change.

## Running the site

No build. Either open `index.html` directly from disk, or serve the repo root with any
static server (for example VS Code Live Server, or `python3 -m http.server`) and open
`http://localhost:8000/`. Both must keep working.

## Tests

### Browser smoke test (`e2e/run.js`)

A Playwright script that runs the real site in headless Chromium with every external
request mocked: the prices API (35 fake items; 1001 is "Abyssal whip", 1002 "Shark"),
the Chart.js CDN (served from a local copy) and wiki icons (404). It runs 34 checks across
the homepage, browse, item page, report page and saved reports (including deleting them),
with "no JS errors" on every page.

One-time setup, from the `e2e/` folder:

```
npm i playwright
npx playwright install chromium
npm pack chart.js@4.6.1          # then extract the tarball here, so e2e/package/dist/chart.umd.min.js exists
```

Set `CHROME_PATH` to use an existing Chrome/Chromium instead of Playwright's own. These
local dependencies are git-ignored.

Run from the repo root, in both modes:

```
node e2e/run.js . http    # serves the site from a tiny local server
node e2e/run.js . file    # opens it from disk (file://)
```

Both should print `34/34 passed`. The checks assert values that come from the mock data
(e.g. "Abyssal whip", "127 gp", "+18 gp"); update them if you change the mock.

### Unit tests

None yet. Planned: `tests/` with `node --test` (no dependencies) covering `buildSeries`,
`readMetric`/`evaluateSeries`, `simulate` (budget, buy limit, volume cap, tax, open
position), `summarize` and `geTax`, each with hand-worked expected numbers. Load the
backtest files with `require()`; inject a fake `fetch` rather than hitting the API.

## Known gaps and roadmap

Known issues: homepage and browse search match differently; Best
Deals never refreshes; the Mini Report runs a full backtest on every homepage load;
settings validation uses `alert()`; saved reports can't be renamed (and saving
twice duplicates); the item chart is 24h only; tax-exempt items aren't handled; no unit
tests or CI; no license; not deployed yet (GitHub Pages works as-is).

Roadmap ideas: rename saved reports, bulk delete and undo; a time-window toggle on the item chart;
compare strategies or items side by side; strategy presets and JSON import/export; more
metrics (moving averages, days held, stop-loss, take-profit); parameter sweeps; modelling
GE slots and multiple positions; patient-offer fills as an option; CSV export of trades and
shareable report links.
