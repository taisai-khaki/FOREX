# Pipwise — EUR/USD research and paper-trading dashboard

Pipwise v1.3 is a responsive React + TypeScript dashboard for EUR/USD detector research, independent 72-rule historical simulations, session-aware paper trading, and a **source-only MetaTrader 5 EA download**. It keeps **market data**, **simulated fills**, **generated product demos**, and **real broker-order capability** explicitly separate.

## Data and evidence boundaries

| Surface | Data used | What the result means |
|---|---|---|
| Overview | Selected-timeframe valid Biquote response, imported CSV, or explicitly labeled simulated fallback | Original EMA/RSI/MACD detector output; indicative prices are not executable quotes |
| **Signal center** | **Independent M1/M5/M15/M30/H1/H4/D1 snapshot; validated H2 CSV only; per-interval Biquote, CSV, or explicit demo provenance** | **Original detector output for each interval, with connecting/warming/no-setup/stale/unavailable/blocked coverage; no public-history demo substitution** |
| **Historical rule backtests** | **Only validated Biquote closed candles or local CSV closes** | Independent simulated trades for each catalogue rule; never generated demo history |
| 72-rule paper lab | Current closed-candle series and optional indicative tick | Forward/session monitoring with simulated positions, costs, exits, and alarms |
| **Live rule alerts** | **Valid Biquote closed OHLC and fresh quote; nonempty calendar responses for calendar-dependent rules; stopped by default** | **Public-partial, signal-only evaluator drafts; not all-72 coverage and independent of paper trading or order routing** |
| Simulated fallback | Deterministic generated OHLC | Product demonstration only; not live data, historical evidence, or a valid backtest input |

Biquote prices are indicative MT5/CFD mid quotes, not exchange-official or executable broker prices. The web dashboard sends **no real orders** and uses no trading credentials or backend order automation. A separate downloadable MQL5 EA source can send orders on your terminal only when both terminal Algo Trading and its explicit `EnableOrderPlacement` input permit them. No credentials, backend order route, EX5 build, MetaTrader execution, or verified profitability claim is included.

## Run locally

```bash
npm install
npm run dev
```

The Vite server binds to `0.0.0.0` and accepts preview hosts.

```bash
npm run build
npm run preview
```

## Validate

```bash
npm test
npm run build
npm audit --audit-level=high
python3 scripts/audit_mt5_source.py
python3 scripts/build_mt5_package.py
git diff --check
```

Current validation checkpoint passed:

- **129/129 tests** across 17 test files, including the original foundation, public-partial Live rule alerts, Signal center regressions, stop/time-exit removal regressions, and MQ5 download-source/package regressions;
- TypeScript and the production Vite build (Vite retains its non-fatal large-chunk warning);
- **0 npm audit vulnerabilities**;
- MQL5 static audit: **167 definitions, 661 user calls, 429 external calls, 0 delimiter/arity issues**; the secondary transformed C++ grammar screen reported 0 error/missing nodes (neither is MetaEditor compilation);
- all 72 MQ5 registry rows matched the TypeScript catalogue and CSV for names, flags, timeframe masks, minimum bars, reasons, notes, H2 status, and Rule 29/30 synchronization details;
- dev-server and every download URL returned HTTP 200; production download files matched their public sources;
- an explicit-demo browser run verified byte-identical MQ5/CSV/ZIP downloads, the 72-row guide, no public-feed requests, no console/page errors, and no horizontal overflow at 390 px (`.arena/mq5-download-browser-report.json`; UI evidence only);
- diff and trailing-whitespace checks.

Coverage includes indicator math, original detector filters, independent multi-timeframe Signal center detection and provenance, coverage/warm-up/stale states, causal catalogue evaluators, hidden-future prefix comparisons for every evaluator, all 72 historical rows, synchronized lookback/gap rejection, Rule 29 BUY/SELL cancellation, Rule 30 immediate confirmation, selection migration, delayed-companion evaluation keys, accounting reconciliation, open-position marks, session-cutoff approximations, CSV interval validation, Biquote response validation, open-candle exclusion, backfilled metadata, stale/closed detection, and paper exits. Exit regressions prove that stop-only and maxBars/time-only candles remain open, same-bar stop/target touches may close at target, a real catalogue position remains open beyond its former bar limit, and target/mean/opposite/manual/session outcomes remain distinct.

The MQ5 tests separately verify source structure for all 72 inputs/registry rows, 44 evaluator definitions, 28 forced-disabled reasons, default-off rule and master order inputs, terminal-plus-EA gates on every order path, zero requested SL/TP, H2 and Rule 29/30 synchronization safeguards, broker-clock/manual-close checks, identifier/history reconciliation, retcode classification, metadata-gated exits, CSV counts, guide coverage, and exact stored-ZIP content freshness. They are **not** an MQL5 compiler or runtime test. No MetaEditor, Strategy Tester, MetaTrader, demo-order, real-order, or profitability verification has been performed.

## MetaTrader 5 EA download

Open **Data & MT5 downloads** and use the **MetaTrader 5 Expert Advisor** card for the MQ5 source, 72-row CSV, installation guide, and ZIP. The separate EA is intentionally source-only and uncompiled:

- all **72 catalogue rows** appear in the source and CSV;
- **44 implemented evaluator drafts** (rules 13–15, 19–24, 26–60) default OFF;
- **28 rows** (1–12, 16–18, 25, 61–72) are forcibly disabled with reasons;
- H2 catalogue variants are blocked in the EA, including otherwise implemented rows;
- Rule 29 uses M5 with at least 21 completed H1 bars and a 13-bar alignment window; Rule 30 uses M15 with at least 51 completed H4 bars and a two-bar touch/confirmation window;
- the 16 public signal-only web drafts are not represented as ported catalogue evaluators;
- **every EA order request**—entries, automatic/session exits, and manual close—requires terminal Algo Trading **and** `EnableOrderPlacement = true`, plus the applicable account/program, connection, symbol, volume, metadata, session, history, and per-rule gates;
- turning the master order input off blocks exits too; to stop new entries while retaining exits, keep it ON and turn off the applicable per-rule inputs;
- no stop-loss, maxBars, or time expiration is applied; retained target/mean/custom/opposite, session, and manual exits follow the download guide when the master gates permit;
- disconnected position lookup, unknown comments, and uncertain/partial order outcomes fail closed pending identifier/history reconciliation and manual review.

The EA uses the broker's own history and quotes. Web backtests are not evidence of EA fills or profitability. Read the guide and complete local MetaEditor/Strategy Tester/demo validation before any live decision. The guide and package explicitly record that compilation and runtime validation remain outstanding.

## Verified connection state — 29 December 2026 UTC

Two different checks must not be confused:

1. **Tool-side Biquote reachability succeeded.** At `2026-12-29T14:49:52Z`, a direct tool fetch of [`/api/EURUSD?allowStale=true`](https://biquote.io/api/EURUSD?allowStale=true) reported `marketState: "open"`, `stale: false`, `quoteAgeSeconds: 1`, bid `1.06712`, ask `1.06717`, mid `1.067145`, and source `arwenprime.com`. The sandbox clock independently read `2026-12-29T14:49:50Z`. This proves tool-side reachability only.
2. **The real, unfrozen app browser could not connect.** Chromium requests failed with `net::ERR_CONNECTION_CLOSED` and no HTTP response arrived. Overview and Data sources displayed the actual error and labeled the fallback as simulated. Backtesting displayed **“Historical data unavailable — no results shown”**, rendered **0 result rows**, and did not substitute demo candles. JavaScript `pageErrors` was empty; console errors were the expected network failures.

Therefore this sandbox has **not** demonstrated a live browser quote or browser CORS success. The failure is a browser/sandbox network failure, not evidence that EUR/USD was closed and not proof of a CORS rejection.

The earlier general real-browser check ran at `2026-12-29T15:00:34.153Z`; the later synchronized failure-path check is documented below. Viewer-accessible evidence copies are ignored by Git through `verification/`; originals remain in `.arena/`:

- `verification/live-browser-report.json`
- `verification/live-overview-feed-failure.png`
- `verification/live-data-feed-failure.png`
- `verification/live-backtest-feed-failure.png`

A separate controlled browser run used a persistent **“CONTROLLED MOCK RESPONSE · UI VERIFICATION ONLY · NOT MARKET EVIDENCE”** banner. It verified 72 rows, filters, rule selection, both CSV exports, H2 failure handling, local CSV import, and 390/390 px mobile width with no console or runtime errors. Its deterministic synthetic fixture and results are **not market evidence**:

- `verification/catalog-browser-mocked-report.json`
- `verification/catalog-backtest-controlled-ui-only.png`
- `verification/catalog-backtest-controlled-mobile-ui-only.png`
- `.arena/catalog-backtest-mocked-detail.png` (internal detailed capture)

The latest controlled timer check observed four quote requests in 3.301 seconds (1002/998/999 ms intervals), successive displayed-price updates, no additional OHLC requests, and no polling while paused. See `verification/quote-polling-report.json`. This verifies timer behavior with mocked responses, not live-market reachability.

### Synchronized-rule verification — 29 December 2026 UTC

Controlled browser suites (`mocked: true`, deterministic fixtures, not market evidence) verified:

- valid M5/H1 and M15/H4 Backtesting rows, paired CSV import, synchronized export fields, companion-failure isolation, and 390 px layouts (`verification/synchronized-backtest-report.json`);
- migration from `[19,26,31,43]` to **72/72 selected**, working blocked-row toggles, zero positions for blocked Rule 25 alone, affected-rule-only H1 failure, and recovery (`verification/paper-selection-sync-report.json`);
- an 8-second delayed H1 response: zero positions while pending, exactly one controlled Rule 29 paper position afterward, no duplicate on later quotes, and one companion request (`verification/delayed-paper-sync-report.json`);
- actual Data Sources CSV pairing in either order, visible companion filename/range, missing-pair blocking, and continued static-CSV entry disablement (`verification/paper-csv-sync-report.json`).

Key controlled captures are `verification/synchronized-backtest-m5-controlled.png`, `verification/paper-72-selected-sync-controlled.png`, `verification/paper-delayed-sync-entry-controlled.png`, and `verification/data-sources-paired-csv-controlled.png`. Additional mobile/backtest captures and all reports are in `verification/`. Controlled runs had empty console/page error arrays.

A separate **real, unmocked, unfrozen** M5/H1 check at `2026-12-29T15:29:46.886Z` received no Biquote HTTP responses. It visibly blocked Rule 29, refused to pair generated demo series, displayed “No selected rules eligible here · entries blocked,” opened zero paper positions, and rendered zero Backtesting rows; `pageErrors` was empty and expected network console errors remained visible. This is failure-path evidence, not live-market success: `verification/live-sync-failure-report.json`, `verification/live-sync-paper-feed-failure.png`, and `verification/live-sync-backtest-feed-failure.png`.

## Public-partial live rule alerts

**Live rule alerts** is an independent, stopped-by-default monitoring surface. It is deliberately **not an all-72 live signal service**:

- The catalogue has **60 evaluator drafts** (44 catalogue evaluators plus 16 public signal-only drafts) and **12 rules without an honest public evaluator**: Rules **3–6 and 65–72**. A draft count is not a ready count or a guarantee that any signal will occur. Warm-up, approximation, missing-history, companion, calendar, and quote gates remain visible per rule/timeframe.
- Rules 65–72 still require validated intraday yield/OIS, true traded size, observed signed flow, best-three-level depth, long synchronized history, or leakage-safe cost/training data. Tick volume, daily fixings, inferred flow/depth, and generated history are not substituted. Fix-calendar Rules 3–6 also remain blocked.
- Every timeframe declared by the supplied intraday catalogue is polled concurrently: **M1, M5, M15, M30, H1, and H4**. **H2 remains visibly blocked** because Biquote does not supply it. Biquote also supplies D1, but no rule in this intraday catalogue declares D1, so the feed does not invent a D1 variant; a regression test requires polling and catalogue declarations to stay synchronized.
- The first validated window per interval is a baseline, not historical backfill. History polls every **10 seconds**, quotes every **5 seconds**, and the calendar every **15 seconds**, with a **12-second** request timeout and no overlapping request for the same key. Stopped mode makes no dedicated feed requests and has no demo fallback.
- Alerts are signal-only. This hook and monitor do not call the paper-trading hook, create paper entries or paper alarms, change the three-position cap, alter risk references/margin/leverage, or route orders. Browser notifications require explicit permission and operate only while the app remains open; background delivery is not claimed.

### Closed-candle, recovery, and calendar boundaries

- The provider excludes `isOpen: true` bars and validates response shape and OHLC ranges. The live monitor additionally rejects misaligned candles and any candle whose computed close is later than the response processing time. A rejected refresh retains earlier validated candles as stale and emits nothing.
- A non-live or failed quote holds pending closes until a fresh quote arrives. A timeframe failure does not erase its validated candles or block unrelated timeframes; synchronized dependents remain gated by their companion.
- Late calendar/companion recovery re-evaluates up to **500 recently eligible closes per timeframe**, including earlier confirmation bars in a multi-candle backlog. Signals are de-duplicated by **rule + timeframe + candle open time**. Identical calendar/companion responses do not trigger repeated evaluation work.
- Rules 29–30 retain the causal completed-companion alignment described above; later base or companion candles cannot rewrite an earlier evaluation. Later economic releases are excluded from an earlier confirmation close rather than masking its own event.
- The range endpoint is **`GET /api/calendar`**, documented separately from `/api/calendar/upcoming`. A successful live-monitor response is treated as a complete nonempty window: withdrawn rows are removed, while an empty or failed response blocks calendar-dependent alerts instead of assuming there were no releases or holidays. Other OHLC-only evaluators remain independent.
- Calendar observations freeze the timely pre-release forecast and the **first observed actual value and timestamp**. A later revision may update the provider's latest `actual` field but cannot rewrite that frozen first-print vintage. Rules 61–64 remain labeled approximations: browser-observed Biquote vintages and scheduled timestamps are not verified official first-print/median-forecast archives.

### Public-feed verification evidence

Controlled browser evidence used mocked OHLC/quote/calendar responses and a stubbed `Notification` constructor, with a persistent **CONTROLLED MOCK DATA + NOTIFICATIONS · UI ONLY · NOT MARKET EVIDENCE** banner. It verified zero stopped-state requests/alerts, six concurrent interval loads, 72 coverage rows with 12 fully blocked rules, one controlled Rule 1 in-app alert and one stubbed notification without duplication, and 390 px mobile layout without overflow or runtime errors. It does **not** prove real-market signals or operating-system notification delivery:

- `verification/live-rule-feed-controlled-report.json`
- `verification/live-rule-feed-controlled-ui-only.png`
- `verification/live-rule-feed-controlled-mobile-ui-only.png`

A separate real, unmocked, unfrozen browser run requested all six intervals, quote, and the documented calendar range. Every Biquote request failed before an HTTP response with `ERR_CONNECTION_CLOSED`; the UI showed the errors, produced **0 alerts**, left the paper monitor stopped, and kept **0 open paper positions**. `pageErrors` was empty. This is failure-path evidence, not live-market success:

- `verification/live-rule-feed-real-report.json`
- `verification/live-rule-feed-real-failure.png`

Tool-side fetches did reach the documented `/api/calendar` range endpoint and D1 OHLC endpoint and returned valid response shapes. That establishes tool-side field availability only; it does not establish browser reachability, first-print vintage correctness, genuine all-72 coverage, or profitability.

## Public EUR/USD feed

The live market hook requests:

```text
GET https://biquote.io/api/EURUSD/ohlc?interval=1h&limit=360
GET https://biquote.io/api/EURUSD?allowStale=true
```

The interval changes with the selected timeframe. The historical tab uses a history-only request with `limit=1000`, so it does not depend on a successful tick request:

```text
GET https://biquote.io/api/EURUSD/ohlc?interval=1h&limit=1000
```

Supported public intervals are `1m`, `5m`, `15m`, `30m`, `1h`, `4h`, and `1d`. H2 remains visible as **data required** and fails explicitly rather than being silently resampled. See the [Biquote API reference](https://biquote.io/docs/).

Biquote describes these series as rolling windows, not a complete archive. Its documented windows are approximately 300 M1, 288 M5, 192 M15/M30, 168 H1, 180 H4, and 500 D1 bars. The app displays the **actual first open and last close returned**, plus gap and backfilled counts. It does not invent 1M/3M/6M coverage. The paper monitor merges rolling responses by timestamp while it remains open; the historical tab clears and reloads its own selected window.

### Refresh and fallback behavior

- Initial market bootstrap fetches closed candles and the latest tick together.
- While that first request is pending, market views show a loading state and suppress detector events.
- While auto-scan is active, the public **quote/tick refreshes every 1 second** and closed-candle history refreshes every **30 seconds**. Quote requests do not overlap; a slow request can therefore skip a tick. Requests time out after **12 seconds**.
- A previously fresh quote expires client-side after **five minutes**, including while scanning is paused.
- A failed refresh after success keeps the last validated real candles and labels them stale.
- An initial failure shows generated candles only as an **explicit simulated fallback**, with the actual error visible.
- The public-feed choice is persisted locally. CSV import suspends public requests.
- **The historical tab has no demo fallback.** Pending, failed, or invalid data produces no performance table.

### Validation and privacy

The provider adapter requires `EURUSD`, verifies the returned interval, excludes `isOpen: true` bars, validates timestamps and OHLC ranges, deduplicates/sorts candles, requires at least 60 closes, uses tick volume, preserves explicit `backfilled: true` flags, and derives freshness from `marketState`, `stale`, and `quoteAgeSeconds`.

Requests go directly from the user’s browser to Biquote, which can see the IP address and requested symbol. No API key is stored. CSV files are processed locally. A deployment can use a same-origin backend proxy if needed; browser code should then use a relative URL rather than calling another service on localhost.

## Multi-timeframe Signal center

The original **Signal center** no longer derives its signals from the H1-only `marketSeries` used by Overview. It builds a dedicated snapshot for **M1, M5, M15, M30, H1, H4, and D1**. The selected interval remains owned by `useEurusdFeed`; the other supported intervals are requested concurrently by `useSignalCenterHistory`, with a 30-second history refresh and a 12-second timeout. Additional history requests stop when Signal center is closed. The selected-timeframe Overview feed, the separate Live rule alerts monitor, paper trading, and order routing are not replaced by this snapshot.

- **H2 is explicitly blocked** when no validated H2 CSV is imported. Biquote does not supply H2, and the app does not resample another interval to invent it. A validated imported H2 series can be evaluated and is labeled CSV.
- The coverage panel distinguishes **connecting**, **warming up** (insufficient bars for the current strategy), **no qualifying setup**, **setup detected**, **stale**, **unavailable**, and **blocked**. A ready interval with no matching setup is not presented as a connection failure.
- Every current setup, history row, notification, inspector selection, and Signal center export retains its own interval and source. Signal center exports additionally include a `coverage` column. Other views retain their previous selected-feed export behavior.
- Failed public history never silently becomes demo data in Signal center. Retained real bars are labeled stale and cannot become current setups until revalidated. Importing one CSV leaves other unimported intervals unavailable rather than filling them with generated candles. Generated candles are used only after explicit demo selection and are labeled simulated per interval.
- The original detector still evaluates closed candles only. Its outcomes remain simulated exits with costs excluded; multi-timeframe detection is not a profitability claim or a live-order signal.

Controlled, mocked browser evidence for this increment is in `verification/signal-center-controlled-report.json` (UI copy: `verification/signal-center-controlled-ui-only.png`). It verified all seven supported request intervals, no H2 request, no additional OHLC requests after leaving the view, 390 px mobile width, and an HTTP-500 M5 response remaining **Unavailable · No demo is substituted**. A second controlled mode-switch run (`verification/signal-center-modes-controlled-report.json`) verified explicit demo provenance and a real file-input H1 CSV import leaving every unimported interval unavailable without public OHLC requests. These are controlled UI/request-scheduling results, not live-market evidence. The deterministic unit regression also requires a qualifying fixture to emit a correctly labeled signal on every supported interval.

## Simulated position exit policy

The same policy applies to Signal center/original-detector outcomes, forward paper positions, catalogue backtests, and the deprecated shared legacy detector backtest path:

- **Stop hits are disabled.** `stopLoss` / stop distance remains only as a risk-sizing and R-multiple reference; touching it never closes a simulated position.
- **`maxBars` and other bar-count/time-expiration exits are disabled.** Reaching the former limit leaves the position open, and a later retained exit can still close it.
- If stop and target levels are touched in the same candle, the target may close the position; stop no longer has priority.
- Original-detector trades have only `active` (`Monitoring`) and `target` (`Target hit`) outcomes. For an active trade, the legacy exit fields contain the latest mark, not a fabricated close.
- Paper/catalogue simulations retain target, mean/centre, opposite/custom-signal, New York session-cutoff, and explicit manual-close behavior. Session cutoffs use the distinct `session` status, not the removed generic `time` status.
- Open/unresolved paper and catalogue positions remain open and are marked separately from realized P&L. The deprecated legacy realized ledger includes target-closed trades only; it does not invent open-position accounting.
- Source-guide `rule.exit` text is preserved as research reference in the catalogue. Where it mentions stops or bar/time exits, the UI labels those as **not executed** under this simulation policy.

## Historical catalogue backtests

The corrected **Backtesting → Historical rule backtests** view replaces the old original-strategy/demo-candle screen.

### Independent experiments, not a portfolio

- All **72 catalogue rows** are retained. Each applicable rule starts independently with the configured balance and can hold at most one position at a time.
- Results are never summed into a combined equity curve or portfolio return.
- Numeric and approximate evaluators remain research drafts. Definition-only, missing-data, insufficient-history, and not-applicable rows show reasons instead of fabricated zero-profit trades.
- Globally there are 44 numeric/approximation evaluator drafts and 28 definition/blocked entries; compatibility, readiness, and warm-up requirements vary by selected interval.
- No multiple-testing adjustment, out-of-sample validation, or profitability inference is performed.

### Closed data and causal behavior

- Generated demo candles are excluded at the TypeScript source boundary as well as in the UI.
- Biquote’s unfinished bar is excluded. CSV timestamps must be unique, strictly increasing, have spacing compatible with the selected interval, and contain at least one exact adjacent interval pair. Weekend/holiday gaps are retained and counted.
- Actual source, filename, download time, first open, last close, gap count, and backfilled count are visible and exported.
- Entries use the signal candle’s close plus explicit slippage. Only later bars can exit.
- Ordinary-bar target/mean/opposite exits reuse the paper lab’s accounting. Stop and maxBars/time exits are disabled; a same-bar stop/target touch may resolve to the target, with gap-aware target pricing.
- A rule cannot re-enter on the bar that closed its prior position. Size uses current realized balance × risk percentage ÷ risk-reference distance.
- Open risk is marked at every close for equity and drawdown. Realized balance, unrealized P&L, and ending equity are shown separately; win rate, profit factor, and expectancy use closed trades only.
- Tests compare every evaluator with a prefix where all later candles are hidden, and verify that appending future candles does not change already completed trades.

### Synchronized Rules 29–30

- **Rule 29 (H1 + M5):** the latest completed H1 CCI(20) extreme beyond +100/−100 sets direction. An M5 CCI pullback must make its first zero cross in that direction within 12 bars; an hourly direction change cancels the setup.
- **Rule 30 (H4 + M15):** completed H4 EMA(20)/EMA(50) direction must agree at both the M15 EMA touch and the immediately confirming close. The confirmation must exceed the touch bar’s high for a buy or fall below its low for a sell.
- At each base-bar close, alignment selects only a higher-timeframe candle whose close is `<=` the base close and whose age is less than one higher-timeframe interval. Forming, future, stale, unsorted, wrong-timeframe, and insufficient series are rejected rather than silently resampled or backfilled.
- Historical validation includes Rule 29’s full 13-bar evaluation window and Rule 30’s two-bar touch/confirmation window from the first simulated bar onward. A regression covers an early H1 gap even when the latest setup window is fresh.
- Backtesting requests the base and companion Biquote series together. A companion failure preserves unrelated independent results while the affected rule remains blocked. CSV mode has a separate companion-file input and exports synchronized source/range/count fields.
- The paper monitor refreshes its companion with the slower closed-base-history cycle, not on every 1-second quote. If the companion arrives after the base close, one de-duplicated re-evaluation is allowed; quote updates do not create duplicate entries.
- **Data sources → CSV candle interval** retains explicitly imported intervals in either order, allowing H1 + M5 or H4 + M15 pairs. Generated demo charts are never substituted for a missing real pair. Static CSV paper monitoring remains entry-disabled.

### Costs and session limitations

Defaults are **$10,000 per independent rule**, **0.5% risk**, **1 pip round-trip cost**, and **0.2 pip slippage per fill**. These are configurable simulated assumptions, not bid/ask executions. Margin, swap, latency, partial fills, and venue-specific liquidity are not modeled.

The New York 16:55 cutoff / 17:00 reopening gate is applied conservatively:

- entries are skipped on bars touching a session boundary;
- an already closed session uses a labeled bar-open approximation;
- a cutoff inside a bar uses a labeled close-price approximation and skips re-entry.

OHLC cannot reconstruct the exact intrabar sequence between a retained exit and the cutoff. Session closes have status `session`; every approximation is counted, shown, and exported. Use suitable lower-timeframe data and a dedicated order-state model for cutoff-sensitive research.

Exports include the source, actual range, evaluator/status/reason, closed and open counts, realized/unrealized accounting, costs, drawdown, and session-approximation counts. Selected-rule exports contain closed trades only; open marks are not mixed into realized P&L.

## 72-rule research and paper-trading lab

The **72-rule paper lab** encodes every numbered entry/exit definition from the supplied `EURUSD_Intraday_Rules.pdf`. Slash-separated intervals are separate selectable tests.

- Numeric and approximate evaluators use closed candles only. Visual-pattern, swing, and platform-specific interpretations are labeled **approximation**.
- All **72 rule IDs are selected by default** through a one-time versioned migration; every row can be toggled, including blocked definitions. Selection is not trading eligibility: compatibility, warm-up, source, session, synchronization, and evaluator readiness still gate every entry.
- Missing calendars, forecasts, yields, signed flow, depth, true traded size, and training/cost history remain visibly **blocked/data-required** and non-tradable.
- Rule 25 remains definition-only because its resting trigger, expiry, partial fill, and trailing-stop state machine is not implemented. Rules 29–30 require synchronized higher-timeframe series.
- Selecting a blocked definition alone opens zero paper positions. Static CSV mode also keeps automatic entries disabled; live paper entries require a fresh Biquote feed.
- Minimum warm-up history is enforced. Rule 39 needs 201 closes; a short window remains blocked with an explicit reason.
- Paper entries are simulated mid-price fills plus slippage and a separate round-trip cost. They are not broker executions.
- Stop and maxBars/time exits are disabled in the simulation engine; stop levels remain risk-sizing references only. Target, mean/custom-signal, session-cutoff, and explicit manual exits remain. The existing position cap is unchanged, margin/leverage is not modeled, and this web paper engine sends no real orders. The separate MT5 download is not connected to this simulation state.
- Entries and open positions follow the guide’s New York cutoff/reopening, including DST and weekend flattening. Earlier broker-specific closes are not inferred.
- In-app alarms record entries, exits, settings, and data changes. Browser notifications require permission and only run while the client is open.
- The paper lab is forward/session monitoring. The separate Backtesting view provides the independent historical simulations described above.

## Original detector and outcome labels

The original **BUY** detector requires price above the fast EMA, fast EMA above slow EMA, RSI within the configured bullish band, positive MACD histogram, sufficient rule-strength confidence, and long permission. **SELL** uses the inverse conditions.

Confidence is a normalized rule-strength score, not a win probability. Original-detector outcome calculations close only at the profit target; stop touches and maxBars/time limits leave the trade `active`, and costs remain excluded. They are not the 72-rule catalogue backtester. Overview keeps its selected-timeframe feed, while Signal center evaluates its independent multi-timeframe snapshot and labels each interval’s Biquote history, imported CSV history, or explicit simulated forward outcome. Signal center exports and the signal inspector retain that per-signal provenance; generated demo outcomes are never called historical evidence. The deprecated legacy performance function in `lib/backtest.ts` is isolated to regression tests and has no UI import or market-source validation. The Overview no longer displays a demo-derived “Historical win rate.”

## CSV imports

Open **Data sources → CSV candle import**, or choose **Local CSV history** inside Backtesting. In Data sources, choose the file’s interval explicitly; other imported intervals are retained for synchronized pairs, while switching to public/demo mode clears imported files. Backtesting keeps base and companion file inputs separate.

```csv
time,open,high,low,close,volume
2026-12-24T08:00:00Z,1.08410,1.08455,1.08390,1.08442,1240
```

`time` accepts an ISO date, Unix seconds, or Unix milliseconds. `volume` is optional and must be non-negative. At least 60 valid rows are required. The historical tab additionally verifies uniqueness, ordering, and the selected candle interval. The downloadable product template contains simulated candles and is labeled as such; it is not historical evidence.

## Project structure

```text
src/
  components/
    BacktestView.tsx     Actual-source 72-rule comparison, details, and exports
    MetaTraderDownload.tsx
                         MQ5/CSV/guide/ZIP download card and validation warnings
    LiveRuleFeedView.tsx Public-partial readiness, timeframe state, and signal log
    Overview.tsx         Market overview without demo-derived historical metrics
    SignalsView.tsx      Multi-timeframe Signal center and coverage panel
    SignalsTable.tsx     Detector rows with optional per-interval provenance
    PaperLabView.tsx     Forward paper catalogue, positions, and alarms
    SignalModal.tsx      Source-aware detector outcome inspector
  hooks/
    useEurusdFeed.ts     Public history, freshness, errors, and explicit fallback
    useSignalCenterHistory.ts
                         Concurrent additional Signal center histories, active only in that view
    useLiveRuleFeed.ts   Stopped-by-default partial polling and optional notifications
    useSynchronizedSeries.ts
                         Validated H1/M5 and H4/M15 companion loading
    usePaperTrading.ts   Session-scoped simulated entries, exits, and accounting
  lib/
    signalCenter.ts      Independent multi-timeframe detector snapshot and coverage states
    signalCenter.test.ts Supported-interval, provenance, warm-up, and stale regressions
    liveRuleEngine.ts    Combined readiness and signal-only detection shaping
    liveMonitor.ts       Closed-candle baselines, pending recovery, and de-duplication
    publicRuleEngine.ts  Public session/economic evaluator registry
    publicSessionRules.ts
                         Public signal-only session drafts
    publicEconomicRules.ts
                         First-observed-vintage economic signal drafts
    economicCalendar.ts  Strict calendar parsing and frozen observation vintages
    sessionTime.ts       DST-aware session and holiday helpers
    catalogBacktest.ts   Independent causal historical simulations and validation
    catalogBacktest.test.ts
                         Hidden-future, accounting, session, and CSV regressions
    ruleCatalog.ts       All 72 PDF definitions and timeframe variants
    ruleIndicators.ts    Causal indicators and confirmed-pivot helpers
    ruleEngine.ts        Numeric/approximate evaluators and readiness
    paperTrading.ts      Simulated fills, gap-aware exits, sessions, and P&L
    providers.ts         Validating Biquote quote/history adapters
    detectorHistory.ts   Original-detector events; not a catalogue backtester
    backtest.ts          Deprecated test-only legacy experiment; never UI-wired
    market.ts            Explicit demo OHLC and local CSV parsing
  App.tsx                Data modes, navigation, and source labeling
  styles.css             Responsive terminal and historical-research design
```

## Risk

FOREX and CFD trading involve substantial risk. Indicative public quotes may differ from executable broker prices. Numeric and approximate rules are not verified PDF-identical strategies. Past, simulated, indicative, or controlled-fixture performance does not establish future returns. Use actual out-of-sample data, worse cost assumptions, and paper trading before considering real capital.
