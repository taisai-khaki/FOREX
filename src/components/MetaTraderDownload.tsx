import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  Package,
  ShieldCheck,
} from 'lucide-react';

const MQ5_URL = '/downloads/Pipwise_72_Rule_Research_EA.mq5';
const GUIDE_URL = '/downloads/Pipwise_MetaTrader_Installation_Guide.html';
const CATALOGUE_URL = '/downloads/Pipwise_72_Rule_Catalogue.csv';
const ZIP_URL = '/downloads/Pipwise_MetaTrader_EA_Package.zip';

export default function MetaTraderDownload() {
  return (
    <section className="card mt5-download-card" aria-labelledby="mt5-download-title">
      <div className="mt5-download-heading">
        <span className="mt5-download-icon"><FileCode2 size={25} /></span>
        <div>
          <span className="eyebrow">METATRADER 5 · EXPERT ADVISOR</span>
          <h2 id="mt5-download-title">Download the 72-rule robot trader source</h2>
          <p>Compile the MQ5 file in MetaEditor, validate it in Strategy Tester and on demo, then attach the resulting EX5 to your chart.</p>
        </div>
        <span className="mt5-source-badge">SOURCE · NOT COMPILED</span>
      </div>

      <div className="mt5-download-stats" aria-label="Expert Advisor catalogue coverage">
        <span><strong>72</strong> catalogue rows listed</span>
        <span><strong>44</strong> research evaluator drafts</span>
        <span><strong>28</strong> forced off with reasons</span>
        <span><strong>OFF</strong> order placement by default</span>
      </div>

      <div className="mt5-download-actions">
        <a className="button primary" href={MQ5_URL} download><Download size={16} />Download MQ5 source</a>
        <a className="button secondary" href={GUIDE_URL} target="_blank" rel="noreferrer"><BookOpen size={16} />Open installation guide</a>
        <a className="button secondary" href={ZIP_URL} download><Package size={16} />Download all files</a>
        <a className="text-button" href={CATALOGUE_URL} download><FileSpreadsheet size={14} />72-row status CSV</a>
      </div>

      <div className="mt5-install-grid">
        <div><span>1</span><p><strong>Compile locally.</strong> MetaEditor → File → Open, select the MQ5 file, then Compile (F7). Resolve every error before use.</p></div>
        <div><span>2</span><p><strong>Validate first.</strong> Run Strategy Tester and demo tests. Confirm signals, position sizing, recovery, session handling and every retained exit.</p></div>
        <div><span>3</span><p><strong>Attach deliberately.</strong> Enable terminal Algo Trading and the EA’s EnableOrderPlacement input. Both gate every order request, including exits and manual close.</p></div>
        <div><span>4</span><p><strong>Verify your broker.</strong> Set and confirm its server-minus-UTC offset, symbol digits, volume step, tick value, filling mode and hedging support.</p></div>
      </div>

      <div className="mt5-download-notes">
        <div className="mt5-validity-note"><CheckCircle2 size={17} /><p><strong>Scope:</strong> Rules 13–15, 19–24 and 26–60 have evaluator drafts. Definition-only, missing-data and blocked rows cannot be enabled. Rules 29–30 require exact M5/H1 or M15/H4 completed-bar alignment. H2 catalogue entries remain blocked.</p></div>
        <div className="mt5-risk-note"><AlertTriangle size={18} /><p><strong>No automatic stop-loss, maxBars or bar-time expiration.</strong> Target, mean/custom, opposite-signal, session-cutoff and explicit manual behavior are retained. A position can lose substantially more than its nominal risk amount. Target-less setups never receive an invented target. The master order input blocks exits too; use per-rule switches to stop new entries.</p></div>
        <div className="mt5-validity-note"><ShieldCheck size={17} /><p><strong>Validation boundary:</strong> this workspace has not compiled the source with MetaEditor, run MetaTrader, sent a real order or verified profitability. Order-routing source is included, but it is unvalidated; testing and risk remain yours. Partial or uncertain outcomes require manual review.</p></div>
      </div>
    </section>
  );
}
