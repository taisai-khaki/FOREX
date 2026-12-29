import { useMemo, useState } from 'react';
import {
  Bell,
  CircleAlert,
  Clock,
  Database,
  ListChecks,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { LiveRuleFeedController } from '../hooks/useLiveRuleFeed';
import { LIVE_CALENDAR_REFRESH_MS, LIVE_HISTORY_REFRESH_MS, LIVE_QUOTE_REFRESH_MS } from '../hooks/useLiveRuleFeed';
import { RULE_CATALOG, RULE_TIMEFRAMES, ruleTimeframeLabel, ruleTimeframeMilliseconds, type RuleTimeframe } from '../lib/ruleCatalog';
import type { LiveRuleVariant } from '../lib/liveRuleEngine';
import { formatTime } from '../lib/format';
import { DirectionBadge, EmptyState } from './ui';

const variantLabel = (status: LiveRuleVariant['status']) => ({
  ready: 'READY',
  approximation: 'APPROXIMATION',
  warming: 'WARMING',
  blocked: 'BLOCKED',
})[status];

function TimeframeCard({ timeframe, controller }: { timeframe: RuleTimeframe; controller: LiveRuleFeedController }) {
  const state = controller.series[timeframe];
  const latest = state?.candles[state.candles.length - 1];
  const close = latest ? latest.time + ruleTimeframeMilliseconds(timeframe) : null;
  const label = timeframe === '2h'
    ? 'BLOCKED · Biquote does not supply H2'
    : state?.error
      ? state.error
      : state?.status === 'ready' && latest
        ? `${state.candles.length} validated closes · last close ${formatTime(close!)}`
        : state?.status === 'stale'
          ? `STALE · ${state.candles.length} retained closes; new alerts blocked`
          : controller.running ? 'Waiting for validated public history…' : 'Monitor stopped';
  return <article className={`card live-timeframe-card ${state?.error ? 'error' : state?.status === 'ready' ? 'ready' : ''}`}>
    <div><strong>{ruleTimeframeLabel(timeframe)}</strong><span className={`rule-status ${state?.status === 'ready' ? 'ready' : 'blocked'}`}>{state?.status ?? 'NO DATA'}</span></div>
    <p>{label}</p>
    {latest && <small>First retained open {formatTime(state!.candles[0].time)}</small>}
  </article>;
}

export default function LiveRuleFeedView({ controller }: { controller: LiveRuleFeedController }) {
  const [tab, setTab] = useState<'alerts' | 'coverage'>('alerts');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [expandedRule, setExpandedRule] = useState<number | null>(null);
  const readyVariants = controller.variants.filter((variant) => variant.status === 'ready' || variant.status === 'approximation');
  const blockedVariants = controller.variants.filter((variant) => variant.status === 'blocked');
  const warmingVariants = controller.variants.filter((variant) => variant.status === 'warming');
  const readyRuleCount = new Set(readyVariants.map((variant) => variant.ruleId)).size;
  const filteredRules = useMemo(() => RULE_CATALOG.filter((rule) => {
    const variants = controller.variants.filter((variant) => variant.ruleId === rule.id);
    const matchesQuery = `${rule.id} ${rule.name} ${rule.category}`.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === 'ALL'
      || filter === 'READY' && variants.some((variant) => variant.status === 'ready' || variant.status === 'approximation')
      || filter === 'WARMING' && variants.some((variant) => variant.status === 'warming')
      || filter === 'BLOCKED' && variants.length > 0 && variants.every((variant) => variant.status === 'blocked');
    return matchesQuery && matchesFilter;
  }), [controller.variants, query, filter]);

  return <div className="view live-rule-feed-view">
    <div className="page-heading">
      <div><span className="eyebrow">PUBLIC DATA · SIGNAL-ONLY · PARTIAL COVERAGE</span><h1>Live rule alerts</h1><p>Independent closed-candle detection across every declared rule timeframe—without opening paper positions.</p></div>
      <div className="page-actions">
        <button className="button secondary" onClick={() => void controller.requestNotificationPermission()}><Bell size={16} />{controller.permission === 'granted' ? 'Browser alerts on' : 'Enable browser alerts'}</button>
        <button className={`button ${controller.running ? 'secondary' : 'primary'}`} onClick={controller.running ? controller.pause : controller.start}>{controller.running ? <Pause size={16} /> : <Play size={16} />}{controller.running ? 'Pause public monitor' : 'Start public monitor'}</button>
      </div>
    </div>

    <div className="paper-risk-banner live-partial-banner"><CircleAlert size={20} /><div><strong>Not all 72 rules. {controller.evaluatorCount} evaluator drafts; {controller.blockedRuleCount} rules remain blocked.</strong><span>{readyRuleCount} rules currently have at least one ready variant. Warm-up, fresh quotes, calendars, and companion data still gate alerts. Missing yield/OIS, venue flow/depth, true volume, long history, fix calendars, and H2 are never fabricated.</span></div><span className="demo-chip">PUBLIC PARTIAL</span></div>

    <section className="card live-monitor-card">
      <div className="paper-control-status"><span className={`paper-status-dot ${controller.running && controller.quoteStatus === 'live' ? 'online' : ''}`} /><div><strong>{controller.running ? controller.quoteStatus === 'live' ? 'Watching newly closed candles' : `Alerts held · quote ${controller.quoteStatus}` : 'Public monitor stopped'}</strong><span>OHLC {LIVE_HISTORY_REFRESH_MS / 1000}s · quote {LIVE_QUOTE_REFRESH_MS / 1000}s · calendar {LIVE_CALENDAR_REFRESH_MS / 1000}s · first window is a baseline, not backfilled alerts</span></div><span className="paper-source-chip">BIQUOTE PUBLIC · NO DEMO</span></div>
      <div className="live-feed-status-grid"><span>Quote<strong>{controller.quoteStatus}</strong></span><span>Calendar<strong>{controller.calendarStatus}</strong></span><span>Ready variants<strong>{readyVariants.length}</strong></span><span>Warming variants<strong>{warmingVariants.length}</strong></span><span>Blocked variants<strong>{blockedVariants.length}</strong></span></div>
      {(controller.quoteError || controller.calendarError) && <div className="form-error" role="alert"><CircleAlert size={15} />{controller.quoteError || controller.calendarError}</div>}
      <p className="live-monitor-note" role="status">{controller.notice}</p>
    </section>

    <div className="paper-metrics-grid live-metrics-grid">
      <article className="card paper-metric"><span>Evaluator drafts</span><strong>{controller.evaluatorCount}/72</strong><small>44 catalogue + 16 public signal-only</small></article>
      <article className="card paper-metric"><span>Rules ready now</span><strong>{readyRuleCount}</strong><small>At least one compatible variant</small></article>
      <article className="card paper-metric"><span>Blocked rules</span><strong>{controller.blockedRuleCount}</strong><small>No honest public input/evaluator</small></article>
      <article className="card paper-metric"><span>New signal alerts</span><strong>{controller.events.length}</strong><small>Since this app session started</small></article>
      <article className="card paper-metric"><span>Unread alerts</span><strong>{controller.unreadCount}</strong><small>Browser permission: {controller.permission}</small></article>
    </div>

    <section className="live-timeframe-section"><div className="paper-section-heading"><div><h2>Concurrent public timeframe state</h2><p>Each interval has its own validated history, baseline, errors, and closed-candle state.</p></div><Radio size={18} /></div><div className="live-timeframe-grid">{RULE_TIMEFRAMES.map((timeframe) => <TimeframeCard key={timeframe} timeframe={timeframe} controller={controller} />)}</div></section>

    <div className="paper-tabs" role="tablist" aria-label="Live rule feed sections">
      <button role="tab" aria-selected={tab === 'alerts'} className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}><Bell size={16} />Signal log <span>{controller.events.length}</span></button>
      <button role="tab" aria-selected={tab === 'coverage'} className={tab === 'coverage' ? 'active' : ''} onClick={() => setTab('coverage')}><ListChecks size={16} />Rule coverage <span>72</span></button>
    </div>

    {tab === 'alerts' && <section className="live-alert-section">
      <div className="paper-section-heading"><div><h2>New closed-candle alerts</h2><p>Only candles arriving after startup can alert. Late calendar/companion evaluations and stale-quote recovery are labeled delayed.</p></div><button className="button secondary small" onClick={controller.clearEvents}>Clear log</button></div>
      {controller.events.length ? <div className="live-alert-list">{controller.events.map((event) => <button key={event.id} className={`card live-alert-card ${event.read ? 'read' : ''} ${event.delayed ? 'delayed' : ''}`} onClick={() => controller.markEventRead(event.id)}>
        <div className="live-alert-top"><span className="rule-number">R{String(event.ruleId).padStart(2, '0')}</span><div><h3>{event.ruleName}</h3><p>{ruleTimeframeLabel(event.timeframe)} · {event.evaluatorKind === 'catalog' ? 'catalogue evaluator' : 'public signal-only draft'}</p></div><DirectionBadge direction={event.direction} /></div>
        <div className="live-alert-price"><span>Detected price<strong>{event.price.toFixed(5)}</strong></span><span>Candle close<strong>{formatTime(event.candleCloseTime)}</strong></span><span>Recorded<strong>{formatTime(event.detectedAt)}</strong></span></div>
        <div className="live-alert-labels">{event.approximation && <span className="rule-status approximation">APPROXIMATION</span>}{event.delayed && <span className="rule-status blocked">DELAYED EVALUATION</span>}<span className="rule-status neutral">{event.read ? 'READ' : 'UNREAD'}</span></div>
        <ul>{event.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        {(event.stopLoss !== null || event.takeProfit !== null) && <small>Research levels only · risk reference {event.stopLoss?.toFixed(5) ?? '—'} · target {event.takeProfit?.toFixed(5) ?? '—'} · not orders</small>}
      </button>)}</div> : <div className="card"><EmptyState icon={<Clock size={24} />} title={controller.running ? 'No new alerts since startup' : 'Public monitor stopped'} description={controller.running ? 'The first validated window established a baseline. New alerts appear only when a later closed candle satisfies a ready evaluator.' : 'Start the public monitor to request Biquote OHLC, quote, and calendar data. No demo signals are generated.'} /></div>}
    </section>}

    {tab === 'coverage' && <section className="paper-catalogue-section">
      <div className="paper-section-heading"><div><h2>All 72 rules · honest coverage</h2><p>Expand any row for every declared timeframe, warm-up count, evaluator type, and blocked reason.</p></div><span className="demo-chip">SELECTION ≠ LIVE COVERAGE</span></div>
      <div className="paper-filter-bar"><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search rule number, name, or category…" aria-label="Search live rule coverage" /></label><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter live rule coverage"><option value="ALL">All statuses</option><option value="READY">Has ready variant</option><option value="WARMING">Has warming variant</option><option value="BLOCKED">Fully blocked</option></select></div>
      <div className="rule-catalog-list">{filteredRules.map((rule) => {
        const variants = controller.variants.filter((variant) => variant.ruleId === rule.id);
        const expanded = expandedRule === rule.id;
        const aggregate = variants.some((variant) => variant.status === 'ready' || variant.status === 'approximation') ? 'ready' : variants.some((variant) => variant.status === 'warming') ? 'warming' : 'blocked';
        return <article className="card rule-catalog-card" key={rule.id}>
          <div className="rule-card-top"><span className="rule-number">{String(rule.id).padStart(2, '0')}</span><div className="rule-title"><div><h3>{rule.name}</h3><span className="rule-evidence">{rule.evidence}</span></div><p>{rule.category}</p></div><span className={`rule-status ${aggregate === 'ready' ? 'ready' : aggregate === 'warming' ? 'approximation' : 'blocked'}`}>{aggregate === 'ready' ? 'HAS READY VARIANT' : aggregate === 'warming' ? 'WARMING' : 'BLOCKED'}</span></div>
          <div className="rule-timeframes">{variants.map((variant) => <span key={variant.key} className={variant.status === 'ready' || variant.status === 'approximation' ? 'current' : ''}>{ruleTimeframeLabel(variant.timeframe)} · {variantLabel(variant.status)}</span>)}</div>
          <p className="rule-entry-summary">{rule.entry}</p>
          <button className="rule-details-toggle" onClick={() => setExpandedRule(expanded ? null : rule.id)} aria-expanded={expanded}>{expanded ? 'Hide' : 'View'} live readiness and data requirements <span>{expanded ? '−' : '+'}</span></button>
          {expanded && <div className="rule-details live-rule-details">{variants.map((variant) => <div key={variant.key}><strong>{ruleTimeframeLabel(variant.timeframe)} · {variantLabel(variant.status)} · {variant.evaluatorKind ?? 'no evaluator'}</strong><p>{variant.reason}</p><small>{variant.availableBars} retained closes{ variant.minimumBars ? ` · minimum ${variant.minimumBars}` : ''}</small></div>)}<div><strong>Required inputs</strong><div className="rule-input-list">{rule.inputs.map((input) => <span key={input}>{input}</span>)}</div></div></div>}
        </article>;
      })}</div>
      {!filteredRules.length && <EmptyState icon={<Search size={24} />} title="No rules match" description="Clear the search or choose another coverage filter." />}
    </section>}

    <div className="paper-methodology-note"><ShieldCheck size={18} /><div><strong>Public partial monitor · research only</strong><p>Polling is near-live closed-candle monitoring, not exchange streaming or a guarantee against background-tab throttling. Keep the app open for alerts. Browser notifications require permission. No real orders, paper entries, stop changes, margin changes, position-limit changes, or order-routing changes are made. Real Biquote reachability depends on the browser and network; errors remain visible.</p></div><Database size={18} /></div>
  </div>;
}
