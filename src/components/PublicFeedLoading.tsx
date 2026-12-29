import { Database, FlaskConical, Radio, RefreshCw, ShieldCheck } from 'lucide-react';

export default function PublicFeedLoading({ onDemo, onData }: { onDemo: () => void; onData: () => void }) {
  return (
    <div className="view public-loading-view">
      <div className="page-heading">
        <div><span className="eyebrow">PUBLIC MARKET DATA</span><h1>Connecting to EUR/USD</h1><p>Waiting for validated candles and a quote before showing detector output.</p></div>
      </div>
      <section className="card public-loading-card">
        <span className="public-loading-icon"><Radio size={28} /><RefreshCw size={15} className="spin" /></span>
        <span className="eyebrow">BIQUOTE · INDICATIVE FEED</span>
        <h2>Requesting closed candles and the latest tick</h2>
        <p>No simulated prices or detector signals are shown while this initial public request is pending. You can wait, choose demo explicitly, or import a local CSV.</p>
        <div className="public-loading-meta">
          <span>Market<strong>EUR/USD only</strong></span>
          <span>Refresh<strong>Quote 1s · candles 30s</strong></span>
          <span>Confirmation<strong>Closed candles</strong></span>
        </div>
        <div className="public-loading-note"><ShieldCheck size={16} /><span>Browser-direct request · no API key · indicative MT5/CFD pricing</span></div>
        <div className="public-loading-actions">
          <button className="button secondary" onClick={onData}><Database size={16} />Data sources</button>
          <button className="button primary" onClick={onDemo}><FlaskConical size={16} />Use demo instead</button>
        </div>
      </section>
    </div>
  );
}
