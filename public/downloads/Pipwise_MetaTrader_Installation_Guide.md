# Pipwise 72-Rule MetaTrader 5 Expert Advisor

## Read this first

> **Source-only research delivery.** The MQ5 file has not been compiled with MetaEditor, run in MetaTrader or Strategy Tester, tested with a real order, or verified for profitability in this workspace. No EX5 file is supplied. You must compile and validate it yourself before considering live orders.

This Expert Advisor (EA) is intended for an **EUR/USD chart on MetaTrader 5**. It uses the broker's own closed `MqlRates` history and bid/ask quotes. It does not use Biquote, the web dashboard, an API key, or a backend service. Browser simulations and browser backtests are not evidence of broker fills or EA performance.

**Risk warning:** the selected policy has **no automatic stop-loss, maxBars exit, or bar-time expiration**. A position can lose substantially more than its nominal risk amount and can remain open indefinitely. Live trading can lose more than expected; testing and risk remain your responsibility.

## Files

- `Pipwise_72_Rule_Research_EA.mq5` — editable MQL5 Expert Advisor source.
- `Pipwise_72_Rule_Catalogue.csv` — all 72 rows, timeframe variants, source notes, MQ5 status, and disabled reasons.
- `Pipwise_MetaTrader_Installation_Guide.md` — this guide.
- `Pipwise_MetaTrader_Installation_Guide.html` — browser-readable version.
- `Pipwise_MetaTrader_EA_Package.zip` — the source, catalogue, guide, and validation note in one download.

## 1. Scope and rule activation

All **72 catalogue rows are listed** in the MQ5 inputs, initialization log, and CSV. Every rule input defaults to `false`.

| MQ5 status | Rules | Meaning |
|---|---|---|
| Implemented research evaluator drafts | **13–15, 19–24, 26–60** (44 rows) | Source evaluators are present, but every one is OFF by default and requires compilation/testing. |
| Forced disabled | **1–12, 16–18, 25, 61–72** (28 rows) | Definition-only, missing-data, calendar/state, market-microstructure, or other blocked rows. Their inputs are forced OFF even if set to `true`; the reason is printed and included in the CSV. |

The separate **16 public signal-only web drafts are not included** and must not be represented as ported catalogue evaluators. A draft count is not a readiness count or evidence of profitability.

Additional gates:

- A rule must support the selected timeframe. Slash-separated source variants remain separate research experiments.
- **H2 catalogue entries are blocked in this EA**, including H2 variants of otherwise implemented rows. This is not universal H2 support.
- **Rule 29** runs only on **M5** and requires at least **21 completed H1 bars** plus causal alignment across its full **13-bar base setup window**.
- **Rule 30** runs only on **M15** and requires at least **51 completed H4 bars** plus causal alignment at both bars of its **2-bar touch/confirmation window**.
- Missing, stale, misaligned, or insufficient companion history blocks the affected rule; it is not replaced with generated or resampled data.
- Approximation rows retain their research approximations. Confirmed pivots, chart patterns, order blocks, fair value gaps, and structure labels are numerical interpretations, not proof of dealer or institutional intent.

## 2. Install and compile in MetaEditor

1. Download `Pipwise_72_Rule_Research_EA.mq5` and keep a backup.
2. In MetaTrader 5, choose **File → Open Data Folder**. Open **MQL5 → Experts** and copy the MQ5 file there. Alternatively, open the file directly in MetaEditor and save it into that directory.
3. In **MetaEditor**, choose **File → Open**, select the MQ5 file, and press **F7** or **Compile**.
4. Resolve **every compiler error** before proceeding. Review warnings as well. Compilation in this workspace has **not** been performed.
5. After a successful local compile, MetaEditor creates the EX5. Return to MetaTrader, right-click **Navigator → Expert Advisors → Refresh**, and confirm that `Pipwise_72_Rule_Research_EA` appears.

Do not rename the MQ5 file after compiling unless you also update your installation records and accept that the Navigator name changes.

## 3. Attach it without enabling orders initially

1. Open an **EUR/USD** chart. Use a symbol provided by your broker; confirm its digits, contract size, tick size/value, volume step, and filling modes.
2. Drag the EA onto the chart or attach it from Navigator.
3. In the EA properties, permit Algo Trading for the program, but leave **`EnableOrderPlacement = false`** for initial observation.
4. Choose `TradeTimeframe = PERIOD_CURRENT` or an explicit supported interval: **M1, M5, M15, M30, H1, H2, or H4**. D1 and unsupported custom intervals are rejected. H2 initializes only to display the catalogue block; it does not enable H2 entries.
5. Enable only implemented rules applicable to that interval. Unsupported and forced-disabled rows remain off.
6. Confirm that the chart label and Experts log show the expected timeframe, rule states, position count, session state, and order gate.

Initialization **does not backfill orders**. Only a newly observed closed bar can produce an entry. Missed bars are not replayed. The forming bar is never used as a closed signal bar.

## 4. Important inputs

| Input | Default | Purpose and caution |
|---|---:|---|
| `TradeTimeframe` | `PERIOD_CURRENT` | Closed-bar interval used for evaluation. It must match the intended chart/research variant. |
| `HistoryBars` | `500` | Closed bars loaded per timeframe, from 256 to 2000. More history can help warm-ups and recovery but does not repair missing companion alignment. |
| `EnableOrderPlacement` | `false` | Master EA order switch. **Every** entry/exit/manual order request requires this AND terminal/program/account permission. |
| `AllowDemoAccounts` | `true` | Allows demo entries only when all other gates pass. |
| `AllowLiveAccounts` | `true` | Live-capable as requested; still requires every other gate and your own validation. |
| `RiskPercent` | `0.5` | Equity fraction used for risk-based lot sizing, above 0 and no more than 5. It is not a guaranteed maximum loss. |
| `FixedLots` | `0.0` | Zero uses risk-based sizing. A positive value uses fixed lots after broker volume normalization. |
| `MaxOpenPositions` | `3` | Portfolio cap from 1 to 10 across positions matching this symbol and magic number. |
| `DeviationPoints` | `20` | Broker price-deviation tolerance in points, not pips. |
| `MagicNumber` | `73112026` | Identifies this EA's positions. Use a unique value for each independent instance. |
| `UseSessionCutoff` | `true` | Enables New York session entry gating and session-cutoff exits. |
| `BrokerUtcOffsetHours` | `0` | **Broker server time minus UTC.** Verify it with your broker; see the session section below. |
| `ConfirmBrokerUtcOffset` | `false` | Deliberate confirmation required before session automation or entries while the cutoff is enabled. |
| `ShowManualCloseButton` | `true` | Shows the two-click manual-close control. |
| `PrintCatalogueOnInit` | `true` | Prints all 72 rows and forced-off reasons to the Experts log. |
| `Rule01_Enable` … `Rule72_Enable` | `false` | Per-rule switches. Only implemented, applicable, ready rows can pass. |

Risk-based sizing uses the distance to the signal's **risk reference**, account equity, and `OrderCalcProfit` for a one-lot move at the broker's current contract/currency settings. Volume is rounded down in increments from the broker's minimum volume and capped at its maximum. This is an estimate, not a guaranteed loss limit. Gaps, slippage, commissions, spread, margin calls, changing tick values, and the absence of a stop can produce much larger losses. Verify the calculated volume manually before enabling orders.

## 5. Broker clock and New York session

`MqlRates` timestamps are broker-server timestamps, not guaranteed UTC. The EA therefore requires an explicit fixed offset:

```text
BrokerUtcOffsetHours = broker server clock − UTC clock
```

For example, if your broker shows 12:00 when UTC is 10:00, the offset is `+2`. Set `ConfirmBrokerUtcOffset = true` only after verifying that value and how your broker handles daylight-saving changes.

- The EA applies US New York DST rules for **2007 onward** after converting the server timestamp to UTC. Earlier years are blocked by the session clock.
- A fixed broker offset must be reviewed whenever the broker changes its server offset. An incorrect offset can produce wrong-time entries and exits.
- The retained convention is a **16:55 New York cutoff** and **17:00 reopening**, including the weekend/Friday gate used by the web paper monitor.
- With `UseSessionCutoff = true` and `ConfirmBrokerUtcOffset = false`, session automation and new entries are blocked.
- Setting `UseSessionCutoff = false` disables session-cutoff exits and session entry gating. That permits overnight/weekend exposure and is not a substitute for verifying the clock.

The terminal, EA, timer, and connection must remain operational for session exits. **Terminal Algo Trading and `EnableOrderPlacement` must also remain ON**; turning either off blocks session closes as well as entries. A power, VPS, terminal, broker, network, or permission failure can prevent the EA from closing positions. Flat weekend positioning is not guaranteed.

## 6. Exactly when EA order requests are allowed

The two principal gates apply to **every** `OrderSend` path—new entries, target/mean/custom/opposite closes, session-cutoff closes, and the two-click manual close:

1. **Terminal Algo Trading is ON**, including permission for the EA/chart.
2. **`EnableOrderPlacement = true`** in the EA inputs.

Both are necessary but not sufficient. Every request also requires terminal connection, account trading/Expert permissions, and no uncertain-order review latch. New entries additionally check:

- demo/live account allowances;
- a **hedging account** for this multi-rule position manager (netting entries are blocked);
- valid metadata and no metadata warning;
- an enabled, implemented, timeframe-applicable, sufficiently warmed rule;
- H2 and synchronized-companion readiness;
- an open/validated session when the cutoff is enabled;
- no existing position for that rule, no same-bar re-entry after that rule exited, and room under `MaxOpenPositions`;
- valid current bid/ask, risk sizing, and broker volume limits.

Turning `EnableOrderPlacement` off blocks **all EA order requests, including exits and manual close**. Do not disable either master gate while relying on the EA to manage an open position. To stop new entries while retaining exit capability, keep the master input and terminal Algo Trading ON and turn off the applicable `RuleXX_Enable` inputs, then reattach; recovered open positions are still evaluated for their retained exits. Separately, an uncertain/partial order outcome sets a review latch that blocks **all further EA order requests** until you inspect the account and reattach the EA.

Entry requests explicitly set **SL = 0 and TP = 0**. Risk references are used for sizing/R context only and are never sent as stop-losses. Targets are managed by the EA rather than hidden broker TP orders.

## 7. Retained exit policy

| Exit | EA behavior |
|---|---|
| Target | Checked on a newly processed closed bar using that bar's high/low. The close request is then sent at the **current executable quote**. |
| Mean/centre | Retained after target handling, using the same closed-bar/current-quote convention. |
| Rule-specific custom | Retained for the coded rules, including SMA/EMA/cloud/ROC/channel/RSI/stochastic/DI/SAR/Supertrend and synchronized Rule 29–30 conditions. |
| Opposite signal | Retained only for signals whose source definition enables it. |
| Session cutoff | Checked on ticks/timer against the configured broker/New York clock and closed at the current quote when permitted. |
| Manual | The chart button requires **two clicks within five seconds** and both master order gates. It closes all open positions matching the chart symbol and EA magic number, including other timeframe instances using that same pair/magic. Review the label before confirming. |
| Stop-loss | **Never automatically applied.** Touching a risk reference does not close a position. |
| maxBars / bar-time expiration | **Never applied.** |

Target-less custom rules do not receive an invented target. Rules 38–40 retain their coded custom exits; any target-less exposure without another retained exit depends on session/manual handling. No stop or time exit is added to make a rule look complete.

**Fill difference:** the web paper engine uses simulated prices and explicit cost/slippage assumptions. The EA cannot send a historical target-price fill after a closed bar is processed. A target touched intrabar may therefore be acted on later, at a different price. Real spread, slippage, commission, partial fills, and broker rejections can materially change results.

## 8. Recovery, reconciliation, and manual review

- Each entry comment contains the rule, timeframe bit, and signal bar-open time. Parsing keeps `StringToInteger`'s 64-bit `long` result and requires the canonical comment, so a numeric prefix with trailing junk is rejected. Terminal Global Variables cache target/centre/risk metadata.
- After a restart, the EA first tries that cached metadata and can reconstruct a signal from retained closed history. The broker's actual position open price remains authoritative.
- Terminal Global Variables are not a permanent database and can expire. Keep sufficient history, but do not assume reconstruction is always possible.
- If metadata cannot be recovered, **all rule-based target/mean/custom/opposite automation for that position is paused**, new entries are blocked, and recovery retries. Session-cutoff and explicit manual controls do not depend on target metadata, but still require both master order gates and no review latch. **Review the ticket manually.**
- The EA stores both `POSITION_TICKET` and the stable `POSITION_IDENTIFIER`. A disconnect, failed lookup, changed ticket, identifier/comment/direction mismatch, or unreadable position list is **not** treated as proof that a position closed. State is retained and new entries are blocked.
- A matching symbol/magic position with an unrecognized comment is retained as an explicit rule/timeframe-zero **unknown-metadata state**. It cannot enter rule-based exit logic; session/manual controls can still close it when both master order gates permit. Its warning is not cleared merely because a later position-list read is incomplete.
- Tracked state is removed only when the open-position scan finds no matching position **and** `HistorySelectByPosition` deals confirm that exiting volume covers entering volume. History delays therefore cause a temporary review warning rather than an assumed close. Reversals and missing identifiers are not accepted as proof of a flat position. An incomplete position-list read blocks entries and aborts that session/manual close snapshot rather than proceeding with partial information.
- A clean entry requires `DONE` plus one uniquely verified symbol/magic/comment/direction position. A clean close requires `DONE` plus reconciliation to a flat position history. `DONE_PARTIAL`, an unresolved ticket, a remaining position, or conflicting history sets the review latch.
- Timeout, connection loss, processing error, `PLACED`, `ORDER_CHANGED`, `LOCKED`, `CLOSE_ORDER_EXIST`, failed `OrderSend`, and unrecognized retcodes are review-blocking. `PRICE_OFF` is treated as an explicit no-quotes/non-execution response, not mislabeled as an uncertain fill. Only `INVALID_FILL` is automatically retried with another filling mode, and close retries first reverify that the position is unchanged.
- The review latch blocks further entries, automatic exits, session closes, and manual-close requests. Inspect **Toolbox → Trade/Positions, Orders, History and Journal** for actual deals and remainders. Do not blindly retry. Reattach only after review; this clears the session-local review latch.
- Use **one chart per symbol/magic-number instance**. Multiple charts sharing a symbol and magic can interact through the portfolio cap and manual-close-all control.
- Only positions matching the current symbol and magic are managed. Other traders/EAs should use different magic numbers.

## 9. Required validation before any live activation

Perform and document at least these checks on your own broker and platform:

1. **MetaEditor:** compile with zero unresolved errors; record platform build and warnings.
2. **Default safety:** with `EnableOrderPlacement = false`, confirm that no entry, automatic-exit, session-close, or manual-close request is sent while signals/status still initialize.
3. **Both gates:** for each of those four order paths, verify that terminal Algo Trading alone is insufficient and the EA input alone is insufficient. Verify that per-rule OFF inputs stop new entries without disabling recovered-position exits while the master input remains ON.
4. **Catalogue:** confirm all 72 log/CSV rows, 44 drafts, 28 forced-off reasons, timeframe locks, and H2 blocking.
5. **Closed bars:** verify no forming-bar signals and no initialization/backlog entries.
6. **Synchronization:** test Rule 29 without H1, Rule 30 without H4, stale/misaligned companions, and valid M5/H1 and M15/H4 windows.
7. **Entries:** test BUY/SELL, fixed and risk-based volume, min/step/max volume, position cap, per-rule lock, and no same-bar re-entry.
8. **Exits:** prove that stop-only and maxBars/time-only conditions leave a position open; test target, mean/custom, opposite, session, and two-click manual outcomes separately. Verify that an exit attempt prevents same-bar re-entry even when rejected.
9. **Target-less exposure:** confirm that no target or stop is invented and understand how long the position can remain open.
10. **Session:** test the 16:55/17:00 New York boundary, Friday/weekend, both DST transitions, an incorrect offset, timer operation, and connection loss.
11. **Recovery:** restart the terminal/EA with an open position; test cached recovery, history reconstruction, missing metadata, external close, delayed history, disconnect reconciliation, and changed ticket/identifier/comment cases. Confirm invalid metadata pauses rule-based exits.
12. **Order failures:** test definite rejection, `PRICE_OFF`, unsupported filling mode, timeout/connection/lock uncertainty, partial entry, partial close, `POSITION_CLOSED`, duplicate comments, and manual review without duplicate entries or closes.
13. **Sizing:** compare `OrderCalcProfit`, minimum/step/maximum volume, account currency, fixed lots, and risk-based lots with the broker's contract specification.
14. **Strategy Tester:** use appropriate real-tick data where available and test every intended timeframe/rule independently before combining rules.
15. **Demo:** observe live demo behavior for long enough to cover your intended session and volatility conditions.
16. **Live decision:** only after the above, decide yourself whether any small-size live test is acceptable. No profitability or safety guarantee is made.

## 10. Validation boundary for this download

Static source checks and the React/TypeScript test/build pipeline have been run in the workspace. They check catalogue coverage, source structure, call arity, order-gate source safeguards, and existing web behavior. A secondary C++-grammar syntax screen is not an MQL5 compiler.

**Not performed here:** MetaEditor compilation, EX5 generation, MetaTrader attachment, Strategy Tester execution, demo-order verification, real-order verification, or profitability validation. Those remain required user-side steps.

## 11. All 72 catalogue rows

The CSV is the authoritative machine-readable status sheet. `IMPLEMENTED_RESEARCH_DRAFT` means source is present but OFF by default and uncompiled/untested in MetaTrader; it does not mean ready or profitable.

| ID | Rule | Timeframes | Source type | MQ5 status | Reason / research note |
|---:|---|---|---|---|---|
| 01 | European morning | 1H | definition / missing | **FORCED DISABLED** | Validated London/New York session clocks and executable session model are not ported. Catalogue note: Requires validated London/New York clocks, DST transitions, weekday calendar, and executable bid/ask fills. |
| 02 | US session | 1H | definition / missing | **FORCED DISABLED** | Validated New York session clocks and executable session model are not ported. Catalogue note: Requires validated New York session clocks and historical execution assumptions. |
| 03 | Tokyo fix reversal | 5M | definition / missing | **FORCED DISABLED** | Tokyo fixing calendar, DST and rollover inputs are not ported. Catalogue note: Requires Tokyo fixing calendar, session boundaries, DST handling, and rollover data. |
| 04 | European fix reversal | 5M | definition / missing | **FORCED DISABLED** | ECB/London fixing calendars and session-state inputs are not ported. Catalogue note: Requires historical/current ECB and London fix calendars plus validated session clocks. |
| 05 | Month-end London reversal | 1M 5M 15M | definition / missing | **FORCED DISABLED** | Official month-end fixing calendar and event-state inputs are not ported. Catalogue note: Requires the official fix timestamp, month-end fixing calendar, and h-specific variants. |
| 06 | Large move into the London fix | 5M | definition / missing | **FORCED DISABLED** | London fixing calendar and next-quote event data are not ported. Catalogue note: Requires the London fixing calendar and next-quote execution data; only 56 secondary EUR/USD observations are reported. |
| 07 | London breakout | 15M | definition / conditional | **FORCED DISABLED** | Validated London range calendar and next-bar order state are not ported. Catalogue note: Requires a validated London date/session calendar and next-bar order handling. |
| 08 | European range with a buffer | 5M | definition / conditional | **FORCED DISABLED** | Validated fixed-GMT range calendar and persistence state are not ported. Catalogue note: Requires fixed-GMT range alignment and two-bar persistence state. |
| 09 | London retest | 5M | definition / conditional | **FORCED DISABLED** | Frozen London ranges and stateful retest tracking are not ported. Catalogue note: Requires frozen London ranges and stateful retest/cancellation tracking. |
| 10 | Failed London breakout | 5M | definition / conditional | **FORCED DISABLED** | Frozen London ranges and failed-break state are not ported. Catalogue note: Requires frozen London ranges and failed-break state. |
| 11 | New York opening range | 5M | definition / conditional | **FORCED DISABLED** | New York range calendar and announcement segmentation are not ported. Catalogue note: Requires New York range alignment and an announcement calendar for segmented results. |
| 12 | London opening impulse | 15M | definition / conditional | **FORCED DISABLED** | London impulse calendar and timed order state are not ported. Catalogue note: Requires London opening-range alignment and a timed exit calendar. |
| 13 | Repeated support or resistance | 1M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: confirmed-swing selection and “first new test” state are explicit research choices, not a verified dealer-level model. |
| 14 | Round-number rejection | 5M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 15 | Round-number continuation | 5M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 16 | Prior session high or low | 15M | definition / conditional | **FORCED DISABLED** | Complete prior-session aggregation and holiday/DST validation are not ported. Catalogue note: Requires complete prior-session aggregation and holiday/DST validation. |
| 17 | Pivot support or resistance | 15M | definition / conditional | **FORCED DISABLED** | Validated prior-session pivots and calendar inputs are not ported. Catalogue note: Requires a validated prior complete session and fixed pivot calculations. |
| 18 | Pivot breakout | 30M | definition / conditional | **FORCED DISABLED** | Validated prior-session pivots and first-signal state are not ported. Catalogue note: Requires prior-session pivots and first-signal-per-session state. |
| 19 | EMA crossover | 15M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 20 | Price and a rising average | 1H 4H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 21 | Directional movement | 30M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: Wilder smoothing and platform-specific DI/ADX initialization must be validated against the chosen data platform. |
| 22 | Supertrend flip | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: Supertrend initialization and flip conventions can differ by platform. |
| 23 | Parabolic SAR reversal | 30M 2H | approximation / available | **Draft ported; OFF by default**; **H2 blocked** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: SAR initialization and H2 data alignment require platform validation; Biquote does not provide H2. |
| 24 | Ichimoku cloud breakout | 1H 4H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: this implementation uses an unshifted current-bar cloud to prevent look-ahead; compare with platform-specific Ichimoku plotting. |
| 25 | Five-minute Momo | 5M | definition / conditional | **FORCED DISABLED** | Resting triggers, partial fills and trailing order state are not ported. Catalogue note: Definition encoded; resting trigger orders, unfilled-trigger expiry, partial fills, and trailing exits require a dedicated order-state engine. |
| 26 | MACD signal cross | 15M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 27 | Rate-of-change momentum | 30M 2H | numeric / available | **Draft ported; OFF by default**; **H2 blocked** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric M30 implementation; H2 is definition-only until a validated H2 series is supplied. |
| 28 | Moving Momentum | 15M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 29 | CCI correction | 5M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Requires synchronized completed H1 and M5 series. Each M5 close may use only an H1 bar that has already closed and is less than one H1 interval old. Synchronization: M5+H1; minimum 21 completed H1 bars; 13-bar base alignment window; exact causal alignment required. |
| 30 | Higher-timeframe pullback | 15M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Requires synchronized completed H4 and M15 series. Each M15 close may use only an H4 bar that has already closed and is less than one H4 interval old; no future H4 candles may be used. Synchronization: M15+H4; minimum 51 completed H4 bars; 2-bar base alignment window; exact causal alignment required. |
| 31 | Donchian breakout | 15M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 32 | Bollinger squeeze | 15M 30M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: percentile interpolation and the six-bar watch state are explicit research choices. |
| 33 | Keltner breakout | 30M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 34 | Bollinger inside Keltner | 5M 15M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: containment and release-bar alignment are implemented as a explicit three-prior-bar test. |
| 35 | Narrowest of seven bars | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: the three-bar breakout watch is evaluated from frozen NR7 candidates. |
| 36 | ATR expansion | 5M 30M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 37 | Bollinger re-entry | 5M 15M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 38 | RSI recovery | 15M 30M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 39 | Connors-style RSI(2) | 30M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 40 | Slow stochastic reversal | 5M 15M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 41 | RSI divergence | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: two-bar confirmed swing detection and latest-pivot selection are explicit; compare with the chosen charting platform. |
| 42 | Distance from a rolling mean | 5M 30M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 43 | Engulfing reversal | 15M 4H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 44 | Hammer or shooting star | 5M 15M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 45 | Inside-bar continuation | 15M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 46 | Outside-bar reversal | 5M 30M | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 47 | Three-bar star reversal | 30M 2H | numeric / available | **Draft ported; OFF by default**; **H2 blocked** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric M30 implementation; H2 is definition-only until a validated H2 series is supplied. |
| 48 | Doji at a recent extreme | 15M 1H | numeric / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Numeric research implementation; validate parameters and fills before drawing conclusions. |
| 49 | Double bottom or top | 5M 30M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: alternating confirmed pivots and the six-bar break window are explicit research choices; the cited M5 study found profits too small for costs. |
| 50 | Head and shoulders | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: confirmed alternating pivots and linear neckline interpolation are research implementations, not visual pattern recognition. |
| 51 | Ascending or descending triangle | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: latest-four-pivot selection and trend-line tolerances are explicit research choices. |
| 52 | Symmetrical triangle | 30M 2H | approximation / available | **Draft ported; OFF by default**; **H2 blocked** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: pivot selection and line-intersection tests are explicit; H2 is not supplied by Biquote. |
| 53 | Flag continuation | 5M 15M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: impulse/pullback alignment and drift measurement are explicit numerical interpretations of a visual pattern. |
| 54 | AB = CD reversal | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: confirmed pivot ratios are numerical examples, not a verified harmonic-pattern classifier. |
| 55 | Break of structure | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: confirmed swing structure and one-break-per-level state require validation against the chosen platform. |
| 56 | Change of character | 5M 15M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: confirmed swing ordering and structure freeze are explicit research choices. |
| 57 | Liquidity sweep | 1M 5M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: visible price rejection only; candles cannot establish who placed an order or why. |
| 58 | Fair value gap retest | 5M 15M | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: three-candle gap detection and first-touch state are explicit; this is not evidence of institutional order intent. |
| 59 | Order block retest | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: order-block labels are visible-price constructs, not proof of order intent; break/retest state is explicitly approximated. |
| 60 | Midpoint pullback | 15M 1H | approximation / available | **Draft ported; OFF by default** | Uncompiled research port; MetaEditor, Strategy Tester and demo validation required. Approximation: completed-swing selection and midpoint retest state are explicit research choices. |
| 61 | Nonfarm payroll inside bar | 15M | definition / missing | **FORCED DISABLED** | Actual payroll timestamps and event-specific order state are not ported. Catalogue note: Requires the actual payroll release timestamp, release-bar alignment, and event-specific order state. |
| 62 | Payroll V reversal | 5M | definition / missing | **FORCED DISABLED** | Actual payroll timestamps and pre-news snapshots are not ported. Catalogue note: Requires the actual payroll release timestamp and pre-news ATR/price snapshot. |
| 63 | US inflation surprise | 5M | definition / missing | **FORCED DISABLED** | First-release CPI vintages and forecast inputs are not ported. Catalogue note: Requires first-release core/headline CPI values and the contemporaneous pre-release median forecast; revisions must not leak into the signal. |
| 64 | Euro area inflation surprise | 5M | definition / missing | **FORCED DISABLED** | First-flash HICP vintages and forecast inputs are not ported. Catalogue note: Requires first-flash headline/core HICP values, forecasts, and actual release timestamps. |
| 65 | ECB decision or press conference | 5M | definition / missing | **FORCED DISABLED** | Synchronized yield/OIS and ECB event-calendar inputs are not ported. Catalogue note: Requires synchronized two-year euro OIS quotes, ECB event calendars, and press-conference cutoffs. |
| 66 | Federal Reserve decision | 5M | definition / missing | **FORCED DISABLED** | Live US yields and Federal Reserve event-calendar inputs are not ported. Catalogue note: Requires live US two-year yields, FOMC statement/press-conference timestamps, and synchronized event data. |
| 67 | Session VWAP pullback | 5M | definition / missing | **FORCED DISABLED** | True traded-size VWAP inputs are not available; tick volume is not substituted. Catalogue note: True traded-size VWAP is unavailable from Biquote; tick volume is not aggregate euro volume. A tick-weighted variant must be labeled separately. |
| 68 | Tick volume breakout | 5M 15M | definition / conditional | **FORCED DISABLED** | Aligned 20-day tick-volume calendar history is not ported. Catalogue note: Requires at least 20 prior London trading dates of aligned tick-volume history and a validated local-bar calendar. |
| 69 | Signed trade flow | 1M | definition / missing | **FORCED DISABLED** | Observed buyer/seller-initiated flow is not available; tick volume is not substituted. Catalogue note: Requires a venue feed with observed buyer/seller-initiated trade direction and EUR volume; Biquote tick volume cannot supply it. |
| 70 | Order-book imbalance | 1M | definition / missing | **FORCED DISABLED** | Timestamped best-three-level order-book depth is not available. Catalogue note: Requires timestamped best-three-level bid/ask depth and latency/disappearing-quote simulation; Biquote does not provide depth. |
| 71 | Flow-confirmed breakout | 1M | definition / missing | **FORCED DISABLED** | Synchronized signed-flow and order-book depth inputs are not available. Catalogue note: Requires synchronized signed flow and order-book depth from one venue; neither is available from Biquote. |
| 72 | Cost-filtered return forecast | 5M | definition / missing | **FORCED DISABLED** | Leakage-safe cost/training history and rolling forecast state are not ported. Catalogue note: Requires 60 completed sessions of training outcomes, a leakage-safe rolling linear model, and historical cost estimates; no forecast is inferred from the current candle alone. |
