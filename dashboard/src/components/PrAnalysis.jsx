import { useEffect, useState } from "react";

import { relativeTime } from "../lib/format.js";

const VERDICTS = {
  covered: { label: "Covered", hint: "Every changed file has a suite." },
  partly: { label: "Partly covered", hint: "Some changed files have no suite." },
  uncovered: { label: "Not covered", hint: "No changed file has a suite." },
  "no-changes": { label: "No changes", hint: "The two refs have no differences." },
};

export function PrAnalysis() {
  const [base, setBase] = useState("main");
  const [head, setHead] = useState("");
  const [review, setReview] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadHistory() {
    const res = await fetch("/api/pr/reviews");
    if (res.ok) setHistory((await res.json()).reviews);
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function analyse(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/pr/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base: base.trim(), head: head.trim() }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message || "The analysis failed.");
      setReview(body);
      loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function open(id) {
    const res = await fetch(`/api/pr/reviews/${encodeURIComponent(id)}`);
    if (res.ok) setReview(await res.json());
  }

  const verdict = review ? VERDICTS[review.verdict] : null;

  return (
    <div className="stack-lg">
      <section className="panel" aria-labelledby="pr-heading">
        <div className="panel-head">
          <div>
            <h2 id="pr-heading">Pull request analysis</h2>
            <p className="muted small">Compares two refs in the product&rsquo;s repository (read-only) and shows which suites cover the change.</p>
          </div>
        </div>
        <form className="perf-form" onSubmit={analyse}>
          <label>
            <span>Base</span>
            <input value={base} onChange={(e) => setBase(e.target.value)} aria-describedby="pr-help" />
          </label>
          <label>
            <span>Head (branch or commit)</span>
            <input value={head} onChange={(e) => setHead(e.target.value)} placeholder="branch or tag name" required />
          </label>
          <button type="submit" className="button" disabled={busy || !head.trim()}>
            {busy ? "Analysing…" : "Analyse"}
          </button>
        </form>
        <p id="pr-help" className="muted small">Only branch and tag names are accepted. The repository is never changed.</p>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
      </section>

      {review && verdict && (
        <section className={`panel verdict verdict-${review.verdict === "covered" ? "ready" : review.verdict === "no-changes" ? "none" : review.verdict === "partly" ? "incomplete" : "blocked"}`} aria-label="Analysis result">
          <p className="eyebrow">{review.base} → {review.head}</p>
          <h2>{verdict.label}</h2>
          <p className="muted">
            {verdict.hint} {review.summary.files} file(s), +{review.summary.added} −{review.summary.removed}.
          </p>
          {review.suggestedSuites.length > 0 && (
            <p>
              <strong>Run:</strong> {review.suggestedSuites.map((id) => <code key={id} className="chip-code">{id}</code>)}
            </p>
          )}
          <section className="not-covered" aria-labelledby="not-covered-title">
            <h3 id="not-covered-title">Not covered by any suite</h3>
            {review.unmapped?.length > 0 ? (
              <>
                <p className="small">{review.unmapped.length} changed file(s) have no suite. A passing run of the suites above does not prove them.</p>
                <ul className="not-covered-list">
                  {review.unmapped.map((path) => <li key={path} className="mono small">{path}</li>)}
                </ul>
              </>
            ) : (
              <p className="small muted">Every changed file maps to at least one suite.</p>
            )}
          </section>
          {review.unknownSuites?.length > 0 && (
            <p className="notice notice-warn" role="note">
              The coverage file names suites this pack does not define: {review.unknownSuites.join(", ")}.
            </p>
          )}
          {review.files.length > 0 && (
            <div className="table-scroll">
              <table className="table">
                <caption className="visually-hidden">Changed files and the suites that cover them</caption>
                <thead>
                  <tr>
                    <th scope="col">File</th>
                    <th scope="col">Lines</th>
                    <th scope="col">Suites</th>
                  </tr>
                </thead>
                <tbody>
                  {review.files.map((file) => (
                    <tr key={file.path}>
                      <td className="mono small">{file.path}</td>
                      <td className="small">+{file.added} −{file.removed}</td>
                      <td>{file.suites.length ? file.suites.join(", ") : <span className="bad-text">none</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="panel" aria-labelledby="pr-history">
        <h2 id="pr-history">Past analyses</h2>
        {history.length === 0 ? (
          <p className="muted">No analyses yet.</p>
        ) : (
          <ul className="plain-list">
            {history.map((item) => (
              <li key={item.id}>
                <button type="button" className="link-button" onClick={() => open(item.id)}>
                  {item.base} → {item.head}
                </button>{" "}
                <span className="muted small">
                  {VERDICTS[item.verdict]?.label} · {relativeTime(item.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
