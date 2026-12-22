import { useEffect, useState } from "react";

import { formatDuration, relativeTime } from "../lib/format.js";
import { StatusBadge } from "./StatusBadge.jsx";
import "../styles/gates.css";

// Milliseconds since startedAt, read from the clock on every tick so it never starts negative.
function useElapsed(startedAt) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!startedAt) return undefined;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt ? Math.max(0, Date.now() - new Date(startedAt).getTime()) : null;
}

// Shown when the active pack has no suites. It offers the packs this engine found that do have suites, with the command
// that starts each one. The engine does not name any product here.
function NoSuites() {
  const [packs, setPacks] = useState(null);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    fetch("/api/packs")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => setPacks(body ? body.packs.filter((pack) => pack.valid && pack.suites > 0) : []))
      .catch(() => setPacks([]));
  }, []);

  async function copy(id) {
    const command = `PRODUCT_PACK=${id} npm run dev:all`;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(id);
    } catch {
      setCopied(null);
    }
  }

  return (
    <section className="panel empty-state" aria-labelledby="no-suites-title">
      <h2 id="no-suites-title">No suites yet</h2>
      <p>
        The active product pack has no suites. Add them in <code>products/&lt;id&gt;/suites.json</code>, or start the API with a
        pack that already has suites. Live suites also need <code>TARGET_BASE_URL</code>.
      </p>
      {packs === null && <p className="muted small">Looking for packs…</p>}
      {packs && packs.length === 0 && <p className="muted small">No other pack with suites was found in <code>products/</code>.</p>}
      {packs && packs.length > 0 && (
        <ul className="pack-start-list">
          {packs.map((pack) => (
            <li key={pack.id}>
              <div>
                <strong>{pack.displayName}</strong>
                <span className="muted small"> · {pack.suites} suite{pack.suites === 1 ? "" : "s"}</span>
                <p className="mono small">PRODUCT_PACK={pack.id} npm run dev:all</p>
              </div>
              <button type="button" className="button ghost small" onClick={() => copy(pack.id)}>
                {copied === pack.id ? "Copied" : "Copy command"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small" role="status">{copied ? "Paste it in a terminal in the project folder." : ""}</p>
    </section>
  );
}

export function Suites({ suites, activeRun, onRun, onCancel, pending }) {
  const elapsed = useElapsed(activeRun?.startedAt);

  if (suites.length === 0) return <NoSuites />;

  const busy = Boolean(activeRun);
  return (
    <section className="panel" aria-labelledby="suites-heading">
      <div className="panel-head">
        <h2 id="suites-heading">Suites</h2>
        {busy && (
          <div className="run-banner" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>
              Running <strong>{suites.find((s) => s.id === activeRun.suiteId)?.label || activeRun.suiteId}</strong>
              {elapsed != null && <> for {formatDuration(elapsed)}</>}
            </span>
            <button type="button" className="button ghost" onClick={() => onCancel(activeRun.id)} disabled={pending}>
              Cancel run
            </button>
          </div>
        )}
      </div>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Suite</th>
              <th scope="col">Last result</th>
              <th scope="col">Live target</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {suites.map((suite) => (
              <tr key={suite.id} className={suite.running ? "row-running" : undefined}>
                <td>
                  <div className="suite-name">{suite.label}</div>
                  {suite.description && <div className="muted small">{suite.description}</div>}
                  <div className="mono small muted">{suite.run}</div>
                </td>
                <td>
                  {suite.lastRun ? (
                    <div className="stack">
                      <StatusBadge status={suite.lastRun.status} />
                      <span className="muted small" title={new Date(suite.lastRun.startedAt).toLocaleString()}>
                        {relativeTime(suite.lastRun.startedAt)} · {formatDuration(suite.lastRun.durationMs)}
                      </span>
                    </div>
                  ) : (
                    <span className="muted">Not run yet</span>
                  )}
                </td>
                <td>{suite.live ? "Yes" : "No"}</td>
                <td className="right">
                  <button
                    type="button"
                    className="button"
                    disabled={busy || pending}
                    onClick={() => onRun(suite)}
                    aria-label={`Run ${suite.label}`}
                  >
                    {suite.running ? "Running…" : "Run"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {busy && <p className="muted small">Suites run one at a time. Other runs are disabled until this one finishes.</p>}
    </section>
  );
}
