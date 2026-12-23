# RuneReport

**RuneReport tests Old School RuneScape Grand Exchange trading strategies against real price history.**

Most Grand Exchange (GE) tools tell you what to buy right now. RuneReport answers a different question: *would this strategy have worked?* You set the rules for when to buy and when to sell, and RuneReport replays them against an item's past prices while enforcing your budget, the item's GE buy limit and the 2% GE tax.

RuneReport does not recommend trades. It measures the strategies you give it.

## About this repository

RuneReport was built by a team of five as the capstone project for CEN4090L at Florida State University in Fall 2026. The original repository is [7Limes/CEN4090L-Project](https://github.com/7Limes/CEN4090L-Project).

This repository continues that project from the state the team turned in, and is maintained by [Agustin Camus](https://github.com/C-Agus). The team's full commit history is kept here, up to commit [`9288141`](https://github.com/C-Agus/RuneReport/commit/9288141). Everything up to that commit is the team's work, and [everything after it](https://github.com/C-Agus/RuneReport/compare/9288141...main) was added in this repository.

## The team

All five members designed and built the original RuneReport:

| Name | Contributions to the original project |
|---|---|
| Miles Burkart ([@7Limes](https://github.com/7Limes)) | Original repository, first Browse page and page styling, live data on the item page, homepage Mini Report |
| Colton Bregoff ([@cbregoffid](https://github.com/cbregoffid)) | Navbar design and links, Best Deals panel, saving reports in the browser, 24-hour price chart on the item page |
| Agustin Camus ([@C-Agus](https://github.com/C-Agus)) | Shared navbar component, Report Settings and buy/sell conditions, Browse sorting, Saved Reports pagination, backtest engine |
| Ricardo Furst ([@ricfrst](https://github.com/ricfrst)) | First item and report pages, homepage search bar, live item list and pagination on Browse, report output (stats, chart and trade table) |
| William Kilduff ([@Killiam-duff](https://github.com/Killiam-duff)) | First Saved Reports page, RuneScape fonts, homepage and Browse search, passing settings from the item page to the report, shared GE tax function |

The team's original planning and work are in its [issues](https://github.com/7Limes/CEN4090L-Project/issues?q=is%3Aissue) and [pull requests](https://github.com/7Limes/CEN4090L-Project/pulls?q=is%3Apr).

### Added since the original project

- Deleting saved reports
- An automated browser test covering every page
- Developer documentation in [CLAUDE.md](CLAUDE.md)

## Features

- **Homepage:** search for an item, see the five Best Deals by potential profit, and read a Mini Report that backtests a simple strategy on the top deal.
- **Browse:** search all items and sort them by price, daily volume or High Alchemy value.
- **Item page:** current prices, margin after tax, daily volume, buy limit and a 24-hour price chart.
- **Strategy settings:** choose a budget, a time window (7 days, 1 month, 6 months or 1 year) and buy and sell conditions. Conditions can use price, price change, trade volume or margin, and are combined with AND/OR.
- **Report:** net profit, return, win rate and tax paid, a comparison with simply buying and holding, a price chart marking each buy and sell, and a table of every trade.
- **Saved Reports:** save a report, reopen it later or delete it. Reports are stored in your browser, so there are no accounts.

## How the backtest works

- It holds one position at a time: it buys when your buy conditions are met, then sells everything when your sell conditions are met.
- It buys at the instant-buy price and sells at the instant-sell price.
- Each purchase is capped by your cash, the item's GE buy limit (per 4 hours) and the volume traded in that step.
- It pays the 2% GE tax on every sale.

It does not model GE offer slots, offers that wait for a better price, or the items that are exempt from the tax. Past results don't guarantee future profit.

## Running it

RuneReport is plain HTML, CSS and JavaScript, with nothing to build or install. Download or clone this repository and open `index.html` in your browser. You need an internet connection for live prices.

To serve it locally instead, run `python3 -m http.server` in the repository folder and open `http://localhost:8000/`.

The code layout, backtest rules and test setup are described in [CLAUDE.md](CLAUDE.md).

## Data and third-party credits

- **Prices and item data:** the [OSRS Wiki Real-time Prices API](https://oldschool.runescape.wiki/w/RuneScape:Real-time_Prices), a partnership between the Old School RuneScape Wiki and RuneLite. Item icons also come from the wiki. Wiki content is licensed under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/), and this project is non-commercial.
- **Charts:** [Chart.js](https://www.chartjs.org/).
- **RuneScape text effects:** [OSRS-Font-Parser](https://github.com/Paradoxis/OSRS-Font-Parser) by Luke Paris, under the [MIT License](fonts/LICENSE-OSRS-Font-Parser.txt).

## Disclaimer

RuneScape and Old School RuneScape are trademarks of Jagex Limited. RuneReport is a fan-made project and is not affiliated with or endorsed by Jagex.
