// End-to-end check of RuneReport with the prices API mocked.
// usage: node run.js <siteRoot> <http|file>
//
// Setup (once): npm i playwright, then `npm pack chart.js@4.6.1` and extract it next
// to this file so package/dist/chart.umd.min.js exists (the CDN copy is served from it).
// Browser: Playwright's own Chromium by default (`npx playwright install chromium`).
// To use another Chrome/Chromium, set CHROME_PATH to its executable.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const http = require("http");

const SITE = path.resolve(process.argv[2]);
const MODE = process.argv[3] || "http";
const CHART = fs.readFileSync(path.join(__dirname, "package/dist/chart.umd.min.js"));

// ---- fake API data, same shapes as prices.runescape.wiki ----
const NOW = Math.floor(Date.now() / 1000);
const mapping = [];
const latest = {}, day = {}, hour = {};
for (let i = 1; i <= 35; i++) {
    const id = 1000 + i;
    const price = 100 * i + 7;
    mapping.push({ id, name: (i === 1 ? "Abyssal whip" : i === 2 ? "Shark" : "Item " + String(i).padStart(2, "0")),
        examine: "Examine text " + i, members: true, lowalch: 10 * i, highalch: 15 * i, limit: 100 * i, value: 20 * i, icon: "Item " + i + ".png" });
    latest[id] = { high: price + 20, highTime: NOW, low: price, lowTime: NOW };
    day[id] = { avgHighPrice: price + 15, highPriceVolume: 5000 + i, avgLowPrice: price, lowPriceVolume: 5000 + i };
    hour[id] = { avgHighPrice: price + 15, highPriceVolume: 300, avgLowPrice: price, lowPriceVolume: 300 };
}
function timeseries(step) {
    const s = step === "5m" ? 300 : step === "1h" ? 3600 : step === "6h" ? 21600 : 86400;
    const data = [];
    for (let k = 364; k >= 0; k--) {
        const t = Math.floor(NOW / s) * s - k * s;
        data.push({ timestamp: t, avgHighPrice: 1200 + (k % 13) * 3, avgLowPrice: 1180 + (k % 13) * 3, highPriceVolume: 50, lowPriceVolume: 60 });
    }
    return { data, itemId: 1001 };
}

const apiLog = [];
async function route(page) {
    await page.route("https://prices.runescape.wiki/**", r => {
        const u = new URL(r.request().url());
        apiLog.push(u.pathname + u.search);
        let body;
        if (u.pathname.endsWith("/mapping")) body = mapping;
        else if (u.pathname.endsWith("/latest")) {
            const id = u.searchParams.get("id");
            body = { data: id ? (latest[id] ? { [id]: latest[id] } : {}) : latest };
        }
        else if (u.pathname.endsWith("/24h")) body = { data: day, timestamp: NOW };
        else if (u.pathname.endsWith("/1h")) body = { data: hour, timestamp: NOW };
        else if (u.pathname.endsWith("/timeseries")) body = timeseries(u.searchParams.get("timestep") || "1h");
        else return r.fulfill({ status: 404, body: "{}" });
        r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    });
    await page.route("https://cdn.jsdelivr.net/**", r => r.fulfill({ status: 200, contentType: "application/javascript", body: CHART }));
    await page.route("https://oldschool.runescape.wiki/**", r => r.fulfill({ status: 404, body: "" }));
}

function serve() {
    return new Promise(res => {
        const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".woff": "font/woff", ".svg": "image/svg+xml", ".eot": "application/octet-stream" };
        const srv = http.createServer((req, resp) => {
            let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
            if (p.endsWith("/")) p += "index.html";
            const f = path.join(SITE, p);
            if (!f.startsWith(SITE) || !fs.existsSync(f)) { resp.writeHead(404); return resp.end(); }
            resp.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
            fs.createReadStream(f).pipe(resp);
        }).listen(0, () => res(srv));
    });
}

const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); }

(async () => {
    let srv, base;
    if (MODE === "http") { srv = await serve(); base = "http://localhost:" + srv.address().port + "/"; }
    else base = "file://" + SITE + "/";

    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await route(page);
    const errors = [];
    page.on("pageerror", e => errors.push("pageerror: " + e.message));
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
    page.on("requestfailed", r => { if (!/oldschool\.runescape\.wiki/.test(r.url())) errors.push("requestfailed: " + r.url() + " " + (r.failure() || {}).errorText); });
    page.on("response", r => { if (r.status() >= 400 && !/oldschool\.runescape\.wiki/.test(r.url())) errors.push("http " + r.status() + ": " + r.url()); });
    const dialogs = [];
    page.on("dialog", d => { dialogs.push(d.message()); d.dismiss(); });
    const settle = () => page.waitForTimeout(1200);

    // ---------- homepage ----------
    errors.length = 0;
    await page.goto(base + "index.html"); await settle();
    const deals = await page.$$eval("#best-deals-list li", l => l.map(x => x.textContent.trim()));
    check("home: Best Deals loads 5 items", deals.length === 5 && !/Loading|Unable/.test(deals.join()), deals.slice(0, 2));
    await page.waitForTimeout(1500);
    const mini = await page.$eval("#mini-report", x => x.innerText.trim()).catch(e => "MISSING " + e.message);
    check("home: Mini Report shows a real backtest", /Net profit/.test(mini) && !/placeholder|Unable/i.test(mini), mini.slice(0, 160));
    await page.fill("#item-search", "sha"); await page.waitForTimeout(200);
    const opts = await page.$$eval("#item-datalist option", o => o.map(x => x.value));
    check("home: search suggestions", opts.includes("Shark"), opts);
    await page.fill("#item-search", "Shark"); await page.press("#item-search", "Enter"); await settle();
    check("home: Enter on exact name opens item page", /individual_item\/index\.html\?id=1002/.test(page.url()), page.url());
    check("home: no JS errors", errors.length === 0, errors.slice());

    // ---------- browse ----------
    errors.length = 0;
    await page.goto(base + "browse/index.html"); await settle();
    let cards = await page.$$eval("#item-list .item-card h3", l => l.map(x => x.textContent));
    check("browse: lists 10 items, priced high-to-low", cards.length === 10 && cards[0] === "Item 35", cards.slice(0, 3));
    const pages = await page.$$eval("#page-numbers button", b => b.map(x => x.textContent));
    check("browse: page buttons", pages.includes("4"), pages);
    await page.click("#page-numbers button:text-is('2')"); await page.waitForTimeout(200);
    cards = await page.$$eval("#item-list .item-card h3", l => l.map(x => x.textContent));
    check("browse: page 2 shows next items", cards[0] === "Item 25", cards[0]);
    await page.click("#sort-direction"); await page.waitForTimeout(200);
    cards = await page.$$eval("#item-list .item-card h3", l => l.map(x => x.textContent));
    check("browse: reverse sort", cards[0] === "Abyssal whip", cards[0]);
    await page.fill("#item-search", "sh"); await page.waitForTimeout(200);
    cards = await page.$$eval("#item-list .item-card h3", l => l.map(x => x.textContent));
    check("browse: search filters", cards.length === 1 && cards[0] === "Shark", cards);
    check("browse: no JS errors", errors.length === 0, errors.slice());

    // ---------- item page ----------
    errors.length = 0;
    await page.goto(base + "individual_item/index.html?id=1001"); await settle();
    const stats = await page.evaluate(() => ({
        name: document.getElementById("item-name").textContent,
        buy: document.getElementById("item-buy-price").textContent,
        margin: document.getElementById("item-margin").textContent,
        volume: document.getElementById("item-volume").textContent,
        limit: document.getElementById("item-limit").textContent,
    }));
    check("item: stats load", stats.name === "Abyssal whip" && stats.buy === "127 gp", stats);
    // high 127 low 107 tax floor(127*0.02)=2 -> +18
    check("item: margin uses shared tax", stats.margin === "+18 gp", stats.margin);
    const chartOk = await page.evaluate(() => {
        const c = document.getElementById("price-chart");
        const ch = window.Chart && Chart.getChart(c);
        return { visible: c.style.display !== "none", points: ch ? ch.data.datasets[0].data.length : -1 };
    });
    check("item: 24h price chart draws", chartOk.visible && chartOk.points >= 24, chartOk);
    check("item: no JS errors on load", errors.length === 0, errors.slice());

    // invalid settings -> alert, no navigation
    dialogs.length = 0;
    await page.click("#report-button"); await page.waitForTimeout(400);
    check("item: incomplete settings are blocked with a message", dialogs.length === 1 && /Budget/.test(dialogs[0]) && /individual_item/.test(page.url()), dialogs[0]);

    // valid settings
    await page.click(".report-settings summary");
    await page.fill("#report-budget", "10000000");
    await page.selectOption("#report-window", "1m");
    const fillRow = async (group, n, metric, op, val) => {
        const row = page.locator(`.condition-group[data-group="${group}"] .condition`).nth(n);
        await row.locator('[data-field="metric"]').selectOption(metric);
        await row.locator('[data-field="operator"]').selectOption(op);
        await row.locator('[data-field="threshold"]').fill(String(val));
    };
    await fillRow("buy", 0, "price_change", "lt", -5);
    await page.click('.condition-group[data-group="buy"] .condition-add[data-join="or"]');
    await fillRow("buy", 1, "volume", "gte", 1000);
    await fillRow("sell", 0, "price_change", "gt", 5);
    dialogs.length = 0;
    await page.click("#report-button"); await settle();
    const sent = await page.evaluate(() => sessionStorage.getItem("sentReport"));
    check("item: valid settings open the report page", /item_report\/index\.html\?id=1001/.test(page.url()) && dialogs.length === 0, page.url());
    const sentObj = sent && JSON.parse(sent);
    check("item: settings object matches the contract", sentObj && sentObj.itemId === 1001 && sentObj.budget === 10000000
        && sentObj.buy.length === 2 && sentObj.buy[1].join === "or" && sentObj.buy[0].join === undefined
        && sentObj.buy[0].threshold === -5 && sentObj.sell.length === 1, sentObj);

    // ---------- report page ----------
    await page.waitForTimeout(1500);
    const report = await page.evaluate(() => ({
        name: document.getElementById("item-name").textContent,
        text: document.getElementById("item-report").innerText,
        engineLoaded: typeof window.Backtest !== "undefined" && typeof Backtest.runBacktest === "function",
    }));
    check("report: item header", report.name === "Abyssal whip", report.name);
    check("report: engine scripts loaded on the report page", report.engineLoaded, report);
    check("report: shows backtest results (not placeholder)", !/placeholder/i.test(report.text), report.text.slice(0, 120));
    check("report: no JS errors", errors.length === 0, errors.slice());

    // save + saved reports
    await page.evaluate(() => localStorage.clear());
    await page.click("#save-report-button"); await page.waitForTimeout(200);
    check("report: save button", (await page.textContent("#save-report-button")) === "Saved!");
    await page.goto(base + "saved_reports/index.html"); await settle();
    const saved = await page.$$eval("#report-list-id .report-box a", l => l.map(x => x.textContent));
    check("saved: report listed", saved.length === 1 && saved[0] === "Abyssal whip", saved);
    await page.click("#report-list-id .report-box a"); await settle();
    const reopened = await page.evaluate(() => ({ name: document.getElementById("item-name").textContent, hidden: document.getElementById("save-report-button").hidden }));
    check("saved: reopens the saved snapshot", reopened.name === "Abyssal whip" && reopened.hidden, reopened);
    check("saved: no JS errors", errors.length === 0, errors.slice());

    await browser.close();
    if (srv) srv.close();

    console.log("\n=== " + MODE.toUpperCase() + " ===");
    for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name + (r.ok ? "" : "  -> " + JSON.stringify(r.detail)));
    console.log("API calls seen:", [...new Set(apiLog.map(a => a.replace(/\?.*/, "")))].join(", "));
    console.log(results.filter(r => r.ok).length + "/" + results.length + " passed");
})().catch(e => {
    console.log("\n=== " + MODE.toUpperCase() + " (stopped early: " + e.message.split("\n")[0] + ") ===");
    for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name + (r.ok ? "" : "  -> " + JSON.stringify(r.detail)));
    process.exit(1);
});
