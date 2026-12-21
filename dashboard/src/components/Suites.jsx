import { useEffect, useState } from "react";

import { formatDuration, relativeTime } from "../lib/format.js";
import { StatusBadge } from "./StatusBadge.jsx";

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

export function Suites({ suites, activeRun, onRun, onCancel, pending }) {
  const elapsed = useElapsed(activeRun?.startedAt);

  if (suites.length === 0) {
    return (
      <section className="panel empty-state">
        <h2>No suites yet</h2>
        <p>
          The active product pack has no suites. Add them in <code>products/&lt;id&gt;/suites.json</code>, then start the
          API with <code>PRODUCT_PACK=&lt;id&gt;</code>. The product guide explains the steps.
        </p>
      </section>
    );
  }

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
