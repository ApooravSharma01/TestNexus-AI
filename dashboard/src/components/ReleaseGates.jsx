import { useEffect, useState } from "react";

import "../styles/gates.css";

const LABEL = { pass: "Pass", check: "Not proven", fail: "Fail" };
const STATE = { ready: "Ready", conditional: "Conditional", "not-ready": "Not ready" };

/**
 * The release gates from GET /api/release: the same verdict CI reads. It refreshes when `refreshKey` changes,
 * which the parent sets from the suites' last results.
 */
export function ReleaseGates({ refreshKey }) {
  const [release, setRelease] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/release")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message || "The release verdict could not be read.");
        return body;
      })
      .then((body) => {
        if (!cancelled) {
          setRelease(body);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (error) return <p className="muted small" role="alert">{error}</p>;
  if (!release) return null;
  return (
    <section className="panel gates" aria-labelledby="gates-heading">
      <div className="panel-head">
        <h2 id="gates-heading">Release gates</h2>
        <span className={`gate-state gate-state-${release.state}`}>{STATE[release.state]}</span>
      </div>
      <p className="muted small">{release.summary} Read by CI from the same endpoint: GET /api/release.</p>
      <ul className="gate-grid">
        {release.gates.map((gate) => (
          <li key={gate.id} className={`gate gate-${gate.status}`}>
            <div className="gate-head">
              <span className="gate-label">{gate.label}</span>
              <span className={`gate-pill gate-pill-${gate.status}`}>{LABEL[gate.status]}</span>
            </div>
            <p className="muted small">{gate.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
