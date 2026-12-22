export function Header({ pack, lastUpdated, apiOk, featureCount }) {
  const packName = pack.id === "none" ? "No product pack loaded" : pack.displayName;
  return (
    <header className="top-bar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M4 7h10M4 12h14M4 17h8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="18.5" cy="16.5" r="3" fill="currentColor" />
          </svg>
        </span>
        <div>
          <div className="brand-name">TestNexus AI</div>
          <div className="brand-tag">Regression testing and release readiness</div>
        </div>
      </div>
      <div className="top-meta">
        <span className="chip" title={pack.targetLabel}>
          <span className="chip-dot" aria-hidden="true" />
          {packName}
          {pack.id !== "none" && <span className="chip-count">{featureCount} feature{featureCount === 1 ? "" : "s"}</span>}
        </span>
        <span className={apiOk ? "live ok" : "live bad"} role="status">
          {apiOk ? (lastUpdated ? `Updated ${lastUpdated}` : "Connecting…") : "API not reachable"}
        </span>
      </div>
    </header>
  );
}
