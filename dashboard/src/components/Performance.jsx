import { useEffect, useState } from "react";

import { formatDuration, relativeTime } from "../lib/format.js";
import { StatusBadge } from "./StatusBadge.jsx";

const LIMITS = { users: 20, seconds: 60 };

function percent(rate) {
  return `${(rate * 100).toFixed(rate === 0 ? 0 : 1)}%`;
}

function ResultTable({ result }) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Endpoint</th>
            <th scope="col">Requests</th>
            <th scope="col">Errors</th>
            <th scope="col">p50</th>
            <th scope="col">p95</th>
            <th scope="col">p99</th>
            <th scope="col">Max</th>
          </tr>
        </thead>
        <tbody>
          {[...result.perEndpoint, { name: "All endpoints", ...result.overall, isTotal: true }].map((row) => (
            <tr key={row.name} className={row.isTotal ? "total-row" : undefined}>
              <td>
                <div className={row.isTotal ? "suite-name" : undefined}>{row.name}</div>
                {row.path && <div className="mono small muted">{row.method} {row.path}</div>}
              </td>
              <td>{row.requests}</td>
              <td className={row.errors > 0 ? "bad-text" : undefined}>
                {row.errors} <span className="muted small">({percent(row.errorRate)})</span>
              </td>
              <td>{row.p50Ms == null ? "—" : `${row.p50Ms} ms`}</td>
              <td>{row.p95Ms == null ? "—" : `${row.p95Ms} ms`}</td>
              <td>{row.p99Ms == null ? "—" : `${row.p99Ms} ms`}</td>
              <td>{row.maxMs == null ? "—" : `${row.maxMs} ms`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Performance() {
  const [users, setUsers] = useState(5);
  const [seconds, setSeconds] = useState(10);
  const [runs, setRuns] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedRun, setSelectedRun] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch("/api/performance/runs");
    if (!res.ok) return;
    const body = await res.json();
    setRuns(body.runs);
    setActiveId(body.activeRunId);
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, activeId ? 1000 : 5000);
    return () => clearInterval(timer);
  }, [activeId]);

  // Load the selected run, and reload it when the history changes so a running test shows its latest state.
  useEffect(() => {
    if (!selectedId) return undefined;
    let stale = false;
    fetch(`/api/performance/runs/${encodeURIComponent(selectedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!stale && body) setSelectedRun(body);
      });
    return () => {
      stale = true;
    };
  }, [selectedId, runs]);

  async function start(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/performance/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ users: Number(users), seconds: Number(seconds) }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message || "The load test could not start.");
      setSelectedId(body.runId);
      setMessage(`Load test started: ${users} users for ${seconds} s.`);
      load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(runId) {
    setBusy(true);
    try {
      const res = await fetch(`/api/performance/runs/${encodeURIComponent(runId)}/cancel`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json())?.error?.message || "Could not cancel.");
      setMessage("Cancelling the load test…");
      load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <section className="panel" aria-labelledby="perf-heading">
        <div className="panel-head">
          <h2 id="perf-heading">Performance</h2>
          <p className="muted small">Sends concurrent requests to the endpoints the product pack lists. Read-only endpoints by default.</p>
        </div>
        <p className="notice notice-warn" role="note">
          A load test sends many requests. Run it only against an environment you are allowed to load.
        </p>
        <div className="panel-head">
        </div>
        <form className="perf-form" onSubmit={start}>
          <label>
            <span>Users (1–{LIMITS.users})</span>
            <input type="number" min="1" max={LIMITS.users} value={users} onChange={(e) => setUsers(e.target.value)} />
          </label>
          <label>
            <span>Seconds (1–{LIMITS.seconds})</span>
            <input type="number" min="1" max={LIMITS.seconds} value={seconds} onChange={(e) => setSeconds(e.target.value)} />
          </label>
          <button type="submit" className="button" disabled={busy || Boolean(activeId)}>
            {activeId ? "Running…" : "Start load test"}
          </button>
          {activeId && (
            <button type="button" className="button ghost" onClick={() => cancel(activeId)} disabled={busy}>
              Cancel
            </button>
          )}
        </form>
        {message && <p className="notice" role="status">{message}</p>}
      </section>

      {selectedRun && selectedRun.result && (
        <section className="panel" aria-label="Load test result">
          <div className="panel-head">
            <div>
              <h3>
                {selectedRun.users} users for {selectedRun.seconds} s <StatusBadge status={selectedRun.status} />
              </h3>
              <p className="muted small">
                Ran for {formatDuration(selectedRun.result.durationMs)} · {selectedRun.result.overall.requests} requests ·
                p95 {selectedRun.result.overall.p95Ms ?? "—"} ms
              </p>
            </div>
          </div>
          <ResultTable result={selectedRun.result} />
        </section>
      )}
      {selectedRun && selectedRun.status === "error" && (
        <section className="panel" role="alert">
          <h3>Load test failed</h3>
          <p>{selectedRun.error}</p>
        </section>
      )}

      <section className="panel" aria-labelledby="perf-history">
        <h2 id="perf-history">History</h2>
        {runs.length === 0 ? (
          <p className="muted">No load tests yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Started</th>
                  <th scope="col">Users</th>
                  <th scope="col">Seconds</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td>
                      <button type="button" className="link-button" onClick={() => setSelectedId(run.id)} aria-label={`Show load test from ${new Date(run.startedAt).toLocaleString()}`}>
                        {relativeTime(run.startedAt)}
                      </button>
                    </td>
                    <td>{run.users}</td>
                    <td>{run.seconds}</td>
                    <td>
                      <StatusBadge status={run.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
