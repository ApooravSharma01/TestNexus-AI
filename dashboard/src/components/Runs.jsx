import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { formatDuration, relativeTime, STATUS_LABELS } from "../lib/format.js";
import { StatusBadge } from "./StatusBadge.jsx";

const STATUSES = Object.keys(STATUS_LABELS);

function RunDetail({ runId }) {
  const [run, setRun] = useState(null);
  const [copied, setCopied] = useState(false);
  const outputRef = useRef(null);

  useEffect(() => {
    let stale = false;
    setRun(null);
    fetch(`/api/runs/${encodeURIComponent(runId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!stale) setRun(body);
      })
      .catch(() => {
        if (!stale) setRun({ output: "Could not load the output." });
      });
    return () => {
      stale = true;
    };
  }, [runId]);

  useEffect(() => {
    // Failures are at the end of the log, so start there.
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [run]);

  if (!run) return <div className="run-detail muted">Loading output…</div>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(run.output || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="run-detail">
      <dl className="facts">
        <dt>Exit code</dt>
        <dd className="mono">{run.exitCode ?? "—"}</dd>
        <dt>Duration</dt>
        <dd>{formatDuration(run.durationMs)}</dd>
        <dt>Started</dt>
        <dd>{new Date(run.startedAt).toLocaleString()}</dd>
      </dl>
      <div className="output-head">
        <span className="muted small">Output (last 20,000 characters)</span>
        <button type="button" className="button ghost small" onClick={copy}>
          {copied ? "Copied" : "Copy output"}
        </button>
      </div>
      <pre className="output" ref={outputRef} tabIndex={0} aria-label="Run output">
        {run.output || "(no output)"}
      </pre>
    </div>
  );
}

export function Runs({ runs, suites }) {
  const [suiteFilter, setSuiteFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  const labels = useMemo(() => Object.fromEntries(suites.map((suite) => [suite.id, suite.label])), [suites]);
  const visible = useMemo(
    () =>
      runs.filter(
        (run) => (suiteFilter === "all" || run.suiteId === suiteFilter) && (statusFilter === "all" || run.status === statusFilter)
      ),
    [runs, suiteFilter, statusFilter]
  );

  if (runs.length === 0) {
    return (
      <section className="panel empty-state">
        <h2>No runs yet</h2>
        <p>Run a suite from the Suites tab. Its result appears here with its output.</p>
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="runs-heading">
      <div className="panel-head">
        <h2 id="runs-heading">Runs</h2>
        <div className="filters">
          <label>
            <span className="visually-hidden">Filter by suite</span>
            <select value={suiteFilter} onChange={(event) => setSuiteFilter(event.target.value)}>
              <option value="all">All suites</option>
              {suites.map((suite) => (
                <option key={suite.id} value={suite.id}>
                  {suite.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="visually-hidden">Filter by status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="muted">No runs match these filters.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Suite</th>
                <th scope="col">Status</th>
                <th scope="col">Started</th>
                <th scope="col">Duration</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((run) => {
                const expanded = openId === run.id;
                return (
                  <Fragment key={run.id}>
                    <tr>
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          aria-expanded={expanded}
                          aria-controls={`run-${run.id}`}
                          onClick={() => setOpenId(expanded ? null : run.id)}
                        >
                          {labels[run.suiteId] || run.suiteId}
                        </button>
                      </td>
                      <td>
                        <StatusBadge status={run.status} />
                      </td>
                      <td title={new Date(run.startedAt).toLocaleString()}>{relativeTime(run.startedAt)}</td>
                      <td>{formatDuration(run.durationMs)}</td>
                    </tr>
                    {expanded && (
                      <tr id={`run-${run.id}`}>
                        <td colSpan={4}>
                          <RunDetail runId={run.id} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
