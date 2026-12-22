import { useEffect, useState } from "react";

import { formatDuration, relativeTime } from "../lib/format.js";
import { releaseVerdict } from "../lib/release.js";
import { StatusBadge } from "./StatusBadge.jsx";
import { Stat } from "./Stat.jsx";
import { ReleaseGates } from "./ReleaseGates.jsx";

export function ReleaseView({ suites, ticketsEnabled, onOpenSuites, onOpenTickets, gatesKey }) {
  const verdict = releaseVerdict(suites);
  const [tickets, setTickets] = useState(null);

  useEffect(() => {
    if (!ticketsEnabled) return;
    fetch("/api/tickets")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => body && setTickets(body.tickets));
  }, [ticketsEnabled]);

  const passing = suites.filter((suite) => suite.lastRun?.status === "passed").length;
  const lastRun = suites.map((suite) => suite.lastRun).filter(Boolean).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return (
    <div className="stack-lg">
      <div className="stats">
        <Stat label="Suites" value={suites.length} hint="in this pack" />
        <Stat label="Passing on last run" value={suites.length ? `${passing} / ${suites.length}` : "—"} tone={passing === suites.length && suites.length ? "ok" : "warn"} />
        <Stat label="Last run" value={lastRun ? relativeTime(lastRun.startedAt) : "never"} hint={lastRun ? lastRun.status : "run a suite to start"} tone={lastRun?.status === "passed" ? "ok" : lastRun ? "bad" : "warn"} />
        {ticketsEnabled && tickets && <Stat label="Tickets ready" value={`${tickets.filter((t) => t.signoff.state === "ready").length} / ${tickets.length}`} tone="accent" hint="signed off" />}
      </div>
      <ReleaseGates refreshKey={gatesKey} />
      <section className={`panel verdict verdict-${verdict.state}`} aria-labelledby="release-heading">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Suite results</p>
            <h2 id="release-heading">{verdict.title === "Ready" ? "All suites passed" : verdict.title === "Not ready" ? "Suites failing" : verdict.title}</h2>
            <p className="muted">{verdict.detail}</p>
            <p className="muted small">The release verdict above combines the suites with tickets, load tests and change coverage. This panel shows the suites only.</p>
          </div>
          {verdict.state !== "none" && (
            <button type="button" className="button ghost" onClick={onOpenSuites}>
              Open suites
            </button>
          )}
        </div>
        {suites.length > 0 && (
          <div className="table-scroll">
            <table className="table">
              <caption className="visually-hidden">Last result of every suite</caption>
              <thead>
                <tr>
                  <th scope="col">Suite</th>
                  <th scope="col">Last result</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {suites.map((suite) => (
                  <tr key={suite.id}>
                    <td>{suite.label}</td>
                    <td>{suite.lastRun ? <StatusBadge status={suite.lastRun.status} /> : <span className="muted">Not run</span>}</td>
                    <td className="muted small">
                      {suite.lastRun ? `${relativeTime(suite.lastRun.startedAt)} · ${formatDuration(suite.lastRun.durationMs)}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {ticketsEnabled && tickets && (
        <section className="panel" aria-labelledby="signoff-heading">
          <div className="panel-head">
            <h2 id="signoff-heading">Ticket sign-off</h2>
            <button type="button" className="button ghost" onClick={onOpenTickets}>
              Open Ticket to QA
            </button>
          </div>
          {tickets.length === 0 ? (
            <p className="muted">No tickets in the pack.</p>
          ) : (
            <ul className="plain-list">
              {tickets.map((item) => (
                <li key={item.key}>
                  <span className="mono small">{item.key}</span> {item.title}{" "}
                  <span className={`badge badge-${item.signoff.state === "ready" ? "passed" : item.signoff.state === "blocked" ? "failed" : "missing"}`}>
                    {item.signoff.state}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
