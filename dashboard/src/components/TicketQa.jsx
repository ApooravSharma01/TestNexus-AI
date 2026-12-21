import { useEffect, useState } from "react";

import { relativeTime } from "../lib/format.js";

const SIGNOFF = {
  ready: { label: "Ready for sign-off", tone: "passed" },
  incomplete: { label: "Incomplete", tone: "missing" },
  blocked: { label: "Blocked", tone: "failed" },
};

const CASE_LABEL = { "not-run": "Not run", pass: "Pass", fail: "Fail", blocked: "Blocked" };

export function TicketQa() {
  const [tickets, setTickets] = useState([]);
  const [key, setKey] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [message, setMessage] = useState("");

  async function loadList() {
    const res = await fetch("/api/tickets");
    if (res.ok) setTickets((await res.json()).tickets);
  }

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (!key) return;
    fetch(`/api/tickets/${encodeURIComponent(key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        setTicket(body);
        setDrafts({});
      });
  }, [key]);

  async function record(position, status) {
    const note = drafts[position]?.note ?? ticket.cases[position].note ?? "";
    setMessage("");
    const res = await fetch(`/api/tickets/${encodeURIComponent(key)}/cases/${position}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note }),
    });
    const body = await res.json();
    if (!res.ok) {
      setMessage(body?.error?.message || "The result could not be saved.");
      return;
    }
    setTicket(body);
    setDrafts({});
    loadList();
  }

  return (
    <div className="split">
      <section className="panel side" aria-labelledby="tickets-heading">
        <h2 id="tickets-heading">Tickets</h2>
        {tickets.length === 0 ? (
          <p className="muted">No tickets in the pack&rsquo;s tracker file.</p>
        ) : (
          <ul className="plain-list">
            {tickets.map((item) => (
              <li key={item.key}>
                <button type="button" className={item.key === key ? "ticket-button active" : "ticket-button"} onClick={() => setKey(item.key)} aria-current={item.key === key ? "true" : undefined}>
                  <span className="ticket-row">
                    <span className="mono small">{item.key}</span>
                    <span className={`badge badge-${SIGNOFF[item.signoff.state].tone}`}>{SIGNOFF[item.signoff.state].label}</span>
                  </span>
                  <span className="ticket-title">{item.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel main-col" aria-live="polite">
        {!ticket ? (
          <div className="select-hint">
            <p className="muted">Choose a ticket to record the result of each acceptance criterion.</p>
          </div>
        ) : (
          <>
            <div className="panel-head">
              <div>
                <p className="eyebrow mono">{ticket.key}</p>
                <h2>{ticket.title}</h2>
              </div>
              <span className={`badge badge-${SIGNOFF[ticket.signoff.state].tone} big`}>{SIGNOFF[ticket.signoff.state].label}</span>
            </div>
            <p className="muted small">{ticket.signoff.detail}</p>
            {message && <p className="notice notice-error" role="alert">{message}</p>}
            <ol className="cases">
              {ticket.cases.map((item) => (
                <li key={item.position} className={`case case-${item.status}`}>
                  <div className="case-head">
                    <span className="case-text">{item.criterion}</span>
                    <span className="badge badge-case">{CASE_LABEL[item.status]}</span>
                  </div>
                  <label className="note-field">
                    <span className="visually-hidden">Note for this criterion</span>
                    <input
                      placeholder="Note (optional)"
                      value={drafts[item.position]?.note ?? item.note}
                      onChange={(e) => setDrafts({ ...drafts, [item.position]: { note: e.target.value } })}
                    />
                  </label>
                  <div className="case-actions">
                    <button type="button" className="button small" onClick={() => record(item.position, "pass")}>Pass</button>
                    <button type="button" className="button ghost small" onClick={() => record(item.position, "fail")}>Fail</button>
                    <button type="button" className="button ghost small" onClick={() => record(item.position, "blocked")}>Blocked</button>
                    {item.updatedAt && <span className="muted small">Recorded {relativeTime(item.updatedAt)}</span>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
