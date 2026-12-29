import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  CircleAlert,
  Clock,
  Database,
  FlaskConical,
  Info,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import type { FeedStatus } from '../types';
import { RULE_CATALOG, RULE_CATEGORIES, RULE_TIMEFRAMES, getEvaluatorCount, getRuleDefinition, ruleTimeframeLabel, ruleTimeframeMilliseconds, type RuleDefinition, type RuleTimeframe } from '../lib/ruleCatalog';
import { getRuleReadiness, type SynchronizedSeries } from '../lib/ruleEngine';
import type { useSynchronizedSeries } from '../hooks/useSynchronizedSeries';
import { validatePaperSettings, type PaperDataKind, type PaperSettings } from '../lib/paperTrading';
import type { usePaperTrading } from '../hooks/usePaperTrading';
import { formatTime } from '../lib/format';
import { DirectionBadge, EmptyState, Toggle } from './ui';

type PaperController = ReturnType<typeof usePaperTrading>;
type LabTab = 'catalogue' | 'positions' | 'alarms';

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const signedMoney = (value: number) => `${value >= 0 ? '+' : ''}${money(value)}`;
const signedPips = (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(1)} pips`;

function RuleStatus({ rule, timeframe, historyLength, synchronized }: { rule: RuleDefinition; timeframe: RuleTimeframe | null; historyLength: number; synchronized: SynchronizedSeries | null }) {
  if (rule.evaluation === 'definition' || rule.dataStatus === 'missing') return <span className="rule-status blocked">DEFINITION / BLOCKED</span>;
  if (timeframe && !rule.timeframes.includes(timeframe)) return <span className="rule-status neutral">OTHER TIMEFRAME</span>;
  if (timeframe) {
    const readiness = getRuleReadiness(rule, timeframe, historyLength, synchronized);
    if (readiness.status === 'blocked') return <span className="rule-status blocked">BLOCKED HERE</span>;
  }
  return rule.evaluation === 'approximation' ? <span className="rule-status approximation">APPROXIMATION</span> : <span className="rule-status ready">NUMERIC EVALUATOR</span>;
}

export default function PaperLabView({ paper, timeframe, onTimeframeChange, historyLength, source, sourceLabel, feedStatus, synchronization }: {
  paper: PaperController;
  timeframe: RuleTimeframe | null;
  onTimeframeChange: (timeframe: RuleTimeframe) => void;
  historyLength: number;
  source: PaperDataKind;
  sourceLabel: string;
  feedStatus?: FeedStatus;
  synchronization: ReturnType<typeof useSynchronizedSeries>;
}) {
  const [tab, setTab] = useState<LabTab>('catalogue');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [filter, setFilter] = useState('ALL');
  const [draft, setDraft] = useState<PaperSettings>(paper.settings);
  const [settingsError, setSettingsError] = useState('');
  const [expandedRule, setExpandedRule] = useState<number | null>(null);

  useEffect(() => setDraft(paper.settings), [paper.settings]);

  const evaluatorCount = useMemo(() => getEvaluatorCount(), []);
  const compatibleEnabled = useMemo(() => paper.enabledRuleIds.filter((id) => {
    const rule = getRuleDefinition(id);
    return rule && timeframe && rule.timeframes.includes(timeframe) && !['blocked', 'not-applicable'].includes(getRuleReadiness(rule, timeframe, historyLength, synchronization.series).status);
  }).length, [paper.enabledRuleIds, timeframe, historyLength, synchronization.series]);
  const unreadAlarms = paper.state.alarms.filter((alarm) => !alarm.read).length;
  const filteredRules = useMemo(() => RULE_CATALOG.filter((rule) => {
    const matchesQuery = `${rule.id} ${rule.name} ${rule.category}`.toLowerCase().includes(query.toLowerCase());
    const matchesCategory = category === 'ALL' || rule.category === category;
    const matchesFilter = filter === 'ALL'
      || filter === 'ENABLED' && paper.enabledRuleIds.includes(rule.id)
      || filter === 'BLOCKED' && (rule.evaluation === 'definition' || rule.dataStatus === 'missing' || Boolean(timeframe && getRuleReadiness(rule, timeframe, historyLength, synchronization.series).status === 'blocked'))
      || filter === 'READY' && rule.evaluation !== 'definition' && rule.dataStatus === 'available';
    return matchesQuery && matchesCategory && matchesFilter;
  }), [query, category, filter, paper.enabledRuleIds, timeframe, historyLength, synchronization.series]);

  const saveSettings = () => {
    const error = paper.updateSettings(draft);
    setSettingsError(error ?? '');
  };

  const entryStatus = !paper.running
    ? 'Paper monitor stopped'
    : !timeframe
      ? 'Select an intraday dashboard timeframe'
      : source === 'csv'
        ? 'Static CSV · automatic entries disabled'
        : compatibleEnabled === 0
          ? 'No selected rules eligible here · entries blocked'
          : source === 'biquote' && feedStatus !== 'live'
            ? `Entries blocked · public feed ${feedStatus ?? 'unknown'}`
            : paper.sessionGate && !paper.sessionGate.open
              ? `Entries blocked · ${paper.sessionGate.reason}`
              : paper.canOpen
                ? 'Watching for newly closed candles'
                : 'Scanner paused · entries blocked';
  const synchronizedFirstOpen = synchronization.series?.candles[0]?.time ?? null;
  const synchronizedLastClose = synchronization.series?.candles.length && synchronization.requirement
    ? synchronization.series.candles[synchronization.series.candles.length - 1].time + ruleTimeframeMilliseconds(synchronization.requirement.higherTimeframe)
    : null;
  const synchronizedHigherLabel = synchronization.requirement ? ruleTimeframeLabel(synchronization.requirement.higherTimeframe) : '';

  return (
    <div className="view paper-lab-view">
      <div className="page-heading">
        <div><span className="eyebrow">72-RULE RESEARCH CATALOGUE</span><h1>Paper trading lab</h1><p>Encoded setups, simulated fills, monitored exits, and auditable P&L—without a broker connection.</p></div>
        <div className="page-actions">
          <label className="paper-timeframe-select">Test timeframe<select value={timeframe ?? ''} onChange={(event) => { if (event.target.value) onTimeframeChange(event.target.value as RuleTimeframe); }}><option value="" disabled>Select interval</option>{RULE_TIMEFRAMES.map((item) => <option key={item} value={item}>{ruleTimeframeLabel(item)}{item === '2h' ? ' · data required' : ''}</option>)}</select></label>
          <button className="button secondary" onClick={() => void paper.requestAlarmPermission()}><Bell size={16} />{paper.alarmPermission === 'granted' ? 'Browser alarms on' : 'Enable browser alarms'}</button>
          <button className={`button ${paper.running ? 'secondary' : 'primary'}`} onClick={() => paper.setRunning((value) => !value)}>{paper.running ? <Pause size={16} /> : <Play size={16} />}{paper.running ? 'Pause paper monitor' : 'Start paper monitor'}</button>
        </div>
      </div>

          <div className="paper-risk-banner"><ShieldCheck size={19} /><div><strong>Simulation only · no broker orders.</strong><span>Paper entries use mid-price fills plus explicit slippage and cost assumptions. Stop and maxBars/time exits are disabled: stop levels size risk only. Target, mean/custom-signal, session-cutoff, and manual exits remain. A positive result does not establish profitability.</span></div><span className="demo-chip">PAPER / DEMO</span></div>

      <section className="card paper-control-card">
        <div className="paper-control-status"><span className={`paper-status-dot ${paper.running && paper.canOpen && paper.sessionGate?.open ? 'online' : ''}`} /><div><strong>{entryStatus}</strong><span>{sourceLabel} · {timeframe ? ruleTimeframeLabel(timeframe) : 'No intraday timeframe'} · {historyLength} retained closes · {compatibleEnabled} selected {compatibleEnabled === 1 ? 'rule' : 'rules'} eligible here</span></div><span className="paper-source-chip">{source === 'biquote' ? 'INDICATIVE FEED' : source === 'csv' ? 'LOCAL CSV' : 'SIMULATED SERIES'}</span></div>
        <div className="paper-settings-grid">
          <label>Starting balance<div className="input-prefix"><span>$</span><input type="number" min="100" step="1000" value={draft.startingBalance} onChange={(event) => setDraft({ ...draft, startingBalance: Number(event.target.value) })} /></div></label>
          <label>Risk per trade %<input type="number" min="0.1" max="5" step="0.1" value={draft.riskPercent} onChange={(event) => setDraft({ ...draft, riskPercent: Number(event.target.value) })} /></label>
          <label>Max open positions<input type="number" min="1" max="10" step="1" value={draft.maxOpenPositions} onChange={(event) => setDraft({ ...draft, maxOpenPositions: Number(event.target.value) })} /></label>
          <label>Round-trip cost (pips)<input type="number" min="0" max="20" step="0.1" value={draft.costPips} onChange={(event) => setDraft({ ...draft, costPips: Number(event.target.value) })} /></label>
          <label>Slippage / fill (pips)<input type="number" min="0" max="10" step="0.1" value={draft.slippagePips} onChange={(event) => setDraft({ ...draft, slippagePips: Number(event.target.value) })} /></label>
          <div className="paper-settings-actions"><button className="button primary small" onClick={saveSettings}><Settings2 size={14} />Apply settings</button><button className="button secondary small" onClick={() => paper.resetAccount()}><RotateCcw size={14} />Reset account</button></div>
        </div>
        {settingsError && <div className="form-error" role="alert"><Info size={15} />{settingsError}</div>}
        {!validatePaperSettings(draft) && <p className="paper-settings-note">Existing positions retain their original cost and slippage assumptions. Changing starting balance resets the simulated account.</p>}
        <div className="paper-control-footer"><span><Info size={14} />Closed candles only · 16:55 New York cutoff / 17:00 reopening · earlier broker-specific closes are not modeled. Browser alarms require this app to stay open.</span><div><button className="text-button" onClick={paper.enableAllRules}>Select all 72 rules</button><button className="text-button" onClick={paper.disableAllRules}>Clear enabled rules</button></div></div>
      </section>

      {synchronization.requirement && <section className={`card historical-data-status ${synchronization.error ? 'error' : synchronization.series && !synchronization.loading ? 'ready' : 'loading'}`} aria-live="polite">
        <span className="historical-data-icon">{synchronization.error ? <CircleAlert size={20} /> : <Database size={20} />}</span>
        <div>
          <strong>{synchronization.error ? `Rule ${synchronization.requirement.ruleId} blocked · synchronized ${synchronizedHigherLabel} required` : synchronization.loading ? `${synchronization.series ? 'Refreshing' : 'Loading'} synchronized ${synchronizedHigherLabel} data for Rule ${synchronization.requirement.ruleId}` : synchronization.series ? `${synchronization.series.candles.length} synchronized ${synchronizedHigherLabel} closes · Rule ${synchronization.requirement.ruleId} data ready` : `Loading synchronized ${synchronizedHigherLabel} data for Rule ${synchronization.requirement.ruleId}`}</strong>
          <p>{synchronization.error || (synchronization.series ? `${synchronization.series.label ?? 'Validated pair'} · first open ${synchronizedFirstOpen ? formatTime(synchronizedFirstOpen) : '—'} · last close ${synchronizedLastClose ? formatTime(synchronizedLastClose) : '—'}` : 'Only a validated real or imported pair can enable this rule; generated charts are not paired.')}</p>
          <small>Completed-bar alignment is checked at the current setup window. Missing or stale pair data blocks new Rule {synchronization.requirement.ruleId} entries only; other selected rules keep their own readiness checks.</small>
        </div>
        <span className="demo-chip">{synchronization.error ? 'SYNC BLOCKED' : synchronization.series && !synchronization.loading ? 'SYNCHRONIZED' : 'LOADING PAIR'}</span>
      </section>}

      <div className="paper-metrics-grid">
        <article className="card paper-metric"><span>Catalogue</span><strong>72</strong><small>{evaluatorCount} evaluators · {72 - evaluatorCount} definition/blocked</small></article>
        <article className="card paper-metric"><span>Selected rules</span><strong>{paper.enabledRuleIds.length}</strong><small>{compatibleEnabled} eligible here · blocked rows never trade</small></article>
        <article className="card paper-metric"><span>Open paper positions</span><strong>{paper.metrics.openTrades}</strong><small>Limit {paper.settings.maxOpenPositions} · per-rule lock active</small></article>
        <article className="card paper-metric"><span>Closed paper trades</span><strong>{paper.metrics.closedTrades}</strong><small>{paper.metrics.winRate.toFixed(1)}% winners · {paper.metrics.expectancyR.toFixed(2)}R expectancy</small></article>
        <article className="card paper-metric"><span>Simulated net P&amp;L</span><strong className={paper.metrics.netPnl >= 0 ? 'profit-text' : 'loss-text'}>{signedMoney(paper.metrics.netPnl)}</strong><small>Equity {money(paper.metrics.equity)} · unrealized {signedMoney(paper.metrics.unrealizedPnl)}</small></article>
        <article className="card paper-metric"><span>Unread alarms</span><strong>{unreadAlarms}</strong><small>Browser permission: {paper.alarmPermission}</small></article>
      </div>

      <div className="paper-tabs" role="tablist" aria-label="Paper lab sections">
        <button role="tab" aria-selected={tab === 'catalogue'} className={tab === 'catalogue' ? 'active' : ''} onClick={() => setTab('catalogue')}><ListChecks size={16} />Rule catalogue <span>72</span></button>
        <button role="tab" aria-selected={tab === 'positions'} className={tab === 'positions' ? 'active' : ''} onClick={() => setTab('positions')}><Activity size={16} />Paper positions <span>{paper.state.positions.length + paper.state.closedPositions.length}</span></button>
        <button role="tab" aria-selected={tab === 'alarms'} className={tab === 'alarms' ? 'active' : ''} onClick={() => setTab('alarms')}><Bell size={16} />Alarm log {unreadAlarms > 0 && <span>{unreadAlarms}</span>}</button>
      </div>

      {tab === 'catalogue' && (
        <section className="paper-catalogue-section">
          <div className="paper-section-heading"><div><h2>All 72 setups from the attached guide</h2><p>All rows can be selected; only selected, compatible, data-ready evaluators can open paper positions.</p></div><span className="demo-chip">RESEARCH · NOT VERIFIED PROFIT</span></div>
          <div className="paper-filter-bar"><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search rule number, name, or category…" aria-label="Search rule catalogue" /></label><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter rule category"><option value="ALL">All categories</option>{RULE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter rule status"><option value="ALL">All statuses</option><option value="READY">Evaluators</option><option value="BLOCKED">Definition / blocked</option><option value="ENABLED">Selected</option></select></div>
          <div className="paper-catalogue-note"><CircleAlert size={16} /><p><strong>Selection never overrides readiness.</strong> All 72 rows are selected by default, including blocked definitions. Approximate evaluators remain labeled research interpretations; missing calendars, forecasts, yields, flow, depth, cost history, H2, or synchronized data keep the affected row non-tradable.</p></div>
          <div className="rule-catalog-list">{filteredRules.map((rule) => {
            const enabled = paper.enabledRuleIds.includes(rule.id);
            const readiness = timeframe ? getRuleReadiness(rule, timeframe, historyLength, synchronization.series) : null;
            const expanded = expandedRule === rule.id;
            return <article className={`card rule-catalog-card ${enabled ? 'enabled' : ''}`} key={rule.id}>
              <div className="rule-card-top"><span className="rule-number">{String(rule.id).padStart(2, '0')}</span><div className="rule-title"><div><h3>{rule.name}</h3><span className="rule-evidence">{rule.evidence}</span></div><p>{rule.category}</p></div><RuleStatus rule={rule} timeframe={timeframe} historyLength={historyLength} synchronized={synchronization.series} /><Toggle checked={enabled} onChange={() => paper.toggleRule(rule.id)} label={`${enabled ? 'Disable' : 'Enable'} rule ${rule.id} paper entries`} /></div>
              <div className="rule-timeframes">{rule.timeframes.map((item) => <span key={item} className={timeframe === item ? 'current' : ''}>{ruleTimeframeLabel(item)}</span>)}</div>
              <p className="rule-entry-summary">{rule.entry}</p>
              <button className="rule-details-toggle" onClick={() => setExpandedRule(expanded ? null : rule.id)} aria-expanded={expanded}>{expanded ? 'Hide' : 'View'} entry, exit & data requirements <span>{expanded ? '−' : '+'}</span></button>
              {expanded && <div className="rule-details"><div><strong>Source-guide exit reference</strong><p>{rule.exit}</p><small>Simulation override: stop and maxBars/time exits mentioned in source text are not executed. Implemented target, mean/custom-signal, session-cutoff, and explicit manual exits remain.</small></div><div><strong>Required inputs</strong><div className="rule-input-list">{rule.inputs.map((input) => <span key={input}>{input}</span>)}</div></div><div><strong>Implementation note</strong><p>{rule.note}</p></div>{readiness?.status === 'blocked' && <div className="rule-blocked-reason"><CircleAlert size={14} />{readiness.reason}</div>}{(rule.evaluation === 'definition' || rule.dataStatus === 'missing') && <div className="rule-blocked-reason"><CircleAlert size={14} />Selected for research, but non-tradable until its missing data or dedicated order-state requirements are supplied.</div>}</div>}
              {(rule.evaluation === 'definition' || rule.dataStatus === 'missing') && <p className="rule-disabled-note">Selected · blocked / non-tradable with current inputs</p>}
            </article>;
          })}</div>
          {!filteredRules.length && <EmptyState icon={<Search size={24} />} title="No rules match" description="Clear the search or choose another category/status filter." />}
        </section>
      )}

      {tab === 'positions' && (
        <section className="paper-positions-section">
          <div className="paper-section-heading"><div><h2>Open paper positions</h2><p>Marked to the latest indicative mid or simulated close; automatic exits use later closed candles, while manual and session-cutoff exits use the latest mark.</p></div><span className="record-count">{paper.state.positions.length} open</span></div>
          {paper.state.positions.length ? <div className="paper-position-list">{paper.state.positions.map((position) => {
            const mark = paper.marks[position.id];
            return <article className="card paper-position-card" key={position.id}><div className="paper-position-top"><div><span className="rule-number">R{String(position.ruleId).padStart(2, '0')}</span><h3>{position.ruleName}</h3><p>{position.timeframe} · {position.source} · {position.approximation ? 'approximation' : 'numeric evaluator'}</p></div><DirectionBadge direction={position.direction} /></div><div className="paper-position-levels"><span>Entry<strong>{position.entry.toFixed(5)}</strong></span><span>Risk reference<strong>{position.stopLoss.toFixed(5)}</strong></span><span>Target<strong>{position.takeProfit?.toFixed(5) ?? 'No target'}</strong></span><span>Mark<strong>{mark?.markPrice.toFixed(5) ?? '—'}</strong></span></div><div className="paper-position-pnl"><span>Unrealized<strong className={(mark?.unrealizedPnl ?? 0) >= 0 ? 'profit-text' : 'loss-text'}>{mark ? signedMoney(mark.unrealizedPnl) : '—'}</strong></span><span>Pips<strong>{mark ? signedPips(mark.unrealizedPips) : '—'}</strong></span><span>R<strong>{mark ? `${mark.unrealizedR >= 0 ? '+' : ''}${mark.unrealizedR.toFixed(2)}R` : '—'}</strong></span><button className="button secondary small" onClick={() => paper.closePosition(position.id)}>Close paper position</button></div></article>;
          })}</div> : <div className="card"><EmptyState icon={<Activity size={24} />} title="No open paper positions" description="Start the paper monitor and enable a compatible rule. Entries are considered only on newly closed candles." /></div>}

          <div className="paper-section-heading closed-heading"><div><h2>Closed paper trades</h2><p>Realized simulated P&L after the configured cost and slippage assumptions.</p></div><span className="record-count">{paper.state.closedPositions.length} closed</span></div>
          {paper.state.closedPositions.length ? <div className="table-scroll"><table className="signals-table paper-trades-table"><thead><tr><th>Rule</th><th>Side</th><th>Entry</th><th>Exit</th><th>Reason</th><th>P&amp;L</th><th>Pips</th><th>R</th></tr></thead><tbody>{paper.state.closedPositions.slice(0, 100).map((position) => <tr key={position.id}><td><strong>R{String(position.ruleId).padStart(2, '0')}</strong><small>{position.ruleName}</small></td><td><DirectionBadge direction={position.direction} /></td><td className="mono">{position.entry.toFixed(5)}<small>{formatTime(position.entryTime)}</small></td><td className="mono">{position.exitPrice?.toFixed(5) ?? '—'}<small>{position.exitTime ? formatTime(position.exitTime) : ''}</small></td><td>{position.exitReason}</td><td className={`mono ${position.pnl >= 0 ? 'profit-text' : 'loss-text'}`}>{signedMoney(position.pnl)}</td><td className="mono">{signedPips(position.pnlPips)}</td><td className="mono">{position.pnlR >= 0 ? '+' : ''}{position.pnlR.toFixed(2)}R</td></tr>)}</tbody></table></div> : <div className="card"><EmptyState icon={<Clock size={24} />} title="No closed paper trades yet" description="Closed positions will appear here after a target, mean/centre, opposite-signal, session-cutoff, or explicit manual exit. Stop and maxBars/time exits are disabled." /></div>}
        </section>
      )}

      {tab === 'alarms' && (
        <section className="paper-alarms-section">
          <div className="paper-section-heading"><div><h2>Paper alarm log</h2><p>Entries and exits are recorded in-app even when browser permission is denied.</p></div><div className="page-actions"><button className="button secondary small" onClick={() => void paper.requestAlarmPermission()}><Bell size={14} />Request browser permission</button><button className="button secondary small" onClick={paper.clearAlarms}>Clear log</button></div></div>
          <div className="paper-alarm-permission"><Bell size={18} /><div><strong>Browser permission: {paper.alarmPermission}</strong><span>Notifications are created while Pipwise is open. Closing the browser stops this client-side monitor; no push service or external alarm account is configured.</span></div></div>
          {paper.state.alarms.length ? <div className="paper-alarm-list">{paper.state.alarms.map((alarm) => <button key={alarm.id} className={`card paper-alarm-card ${alarm.read ? 'read' : ''} ${alarm.kind}`} onClick={() => paper.markAlarmRead(alarm.id)}><span className="alarm-kind-icon">{alarm.kind === 'entry' ? <Play size={16} /> : alarm.kind === 'exit' ? <Check size={16} /> : alarm.kind === 'warning' ? <CircleAlert size={16} /> : <Info size={16} />}</span><div><strong>{alarm.title}</strong><p>{alarm.body}</p><small>{formatTime(alarm.timestamp)} · {alarm.read ? 'read' : 'unread'} · simulated event</small></div></button>)}</div> : <div className="card"><EmptyState icon={<Bell size={24} />} title="No paper alarms yet" description="Start the monitor and enable a compatible rule. Entry, exit, settings, and data-change alarms will be recorded here." /></div>}
        </section>
      )}

      <div className="paper-methodology-note"><FlaskConical size={18} /><div><strong>How to read this lab</strong><p>Numeric and approximate evaluators are code paths, not validated edges. Definition-only rules retain their PDF entry/exit but cannot trade without the listed inputs. Paper fills use mid + slippage, subtract configured round-trip costs, and size from simulated equity. Always paper trade, include worse costs, and use out-of-sample data before considering real capital.</p></div><Database size={18} /></div>
    </div>
  );
}
