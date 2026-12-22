import { getPack } from "../pack.js";
import "../styles/overview.css";

// Each core feature, the pack input it reads, the API route it uses, where its result is stored, and the screen that shows it.
const FLOW = [
  {
    id: null,
    title: "Suites",
    needs: "suites.json (an npm script or a command)",
    route: "POST /api/suites/:id/run",
    stored: "runs",
    screen: "Runs · Suites, History",
    link: "#runs/suites",
  },
  {
    id: "performance",
    title: "Performance",
    needs: "sources.performance, TARGET_BASE_URL",
    route: "POST /api/performance/runs",
    stored: "perf_runs",
    screen: "Runs · Performance",
    link: "#runs/performance",
  },
  {
    id: "api-catalog",
    title: "API catalog",
    needs: "openapi.json (OpenAPI 3.x)",
    route: "GET /api/catalog",
    stored: "memory, rebuilt when the file changes",
    screen: "Coverage · API catalog",
    link: "#coverage/catalog",
  },
  {
    id: "pr-analysis",
    title: "Pull request analysis",
    needs: "sources.git (local clone), coverage.json",
    route: "POST /api/pr/reviews",
    stored: "pr_reviews",
    screen: "Changes · Pull requests",
    link: "#changes/pull-requests",
  },
  {
    id: "ticket-qa",
    title: "Ticket to QA",
    needs: "tickets.json",
    route: "POST /api/tickets/:key/cases/:position",
    stored: "ticket_cases",
    screen: "Changes · Ticket to QA",
    link: "#changes/tickets",
  },
  {
    id: "ask",
    title: "Ask the docs",
    needs: "docs/ (markdown)",
    route: "POST /api/ask",
    stored: "ask_feedback (answers are computed on request)",
    screen: "Coverage · Ask the docs",
    link: "#coverage/ask",
  },
  {
    id: null,
    title: "Release gates",
    needs: "the results of the features above",
    route: "GET /api/release",
    stored: "nothing: read from the tables above",
    screen: "Release · Summary",
    link: "#release/summary",
  },
];

const PATH = [
  ["You click Run", "the dashboard sends the request"],
  ["POST /api/suites/:id/run", "the API checks the suite exists and no other run is active"],
  ["the runner starts the command", "in its own process group, with a timeout"],
  ["the result is saved", "one row in runs, with status, exit code and output"],
  ["the dashboard polls", "every 1.5 seconds while a run is active"],
  ["the Release gates recalculate", "GET /api/release reads the saved results"],
];

export function HowItWorks() {
  const pack = getPack();
  const enabled = pack.features || [];
  const packName = pack.id && pack.id !== "none" ? pack.displayName : "no pack";

  return (
    <section className="ov" aria-labelledby="how-title">
      <header className="ov-hero">
        <p className="ov-eyebrow">How it is built</p>
        <h2 id="how-title" className="ov-title">From a click to a stored result</h2>
        <p className="ov-lead">
          Every feature follows the same path: the pack supplies the input, the engine runs the feature behind its API route, and
          one table stores the result. The screen only reads the API. The table below is live: it shows which features the active
          pack ({packName}) turns on.
        </p>
      </header>

      <section className="ov-block" aria-labelledby="how-table-title">
        <h2 id="how-table-title">Features, their inputs and their stores</h2>
        <div className="table-scroll">
          <table className="table how-table">
            <caption className="visually-hidden">Each feature, the pack input it needs, its API route, where its result is stored, and where it shows</caption>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Pack input</th>
                <th scope="col">API route</th>
                <th scope="col">Stored in</th>
                <th scope="col">Screen</th>
                <th scope="col">Pack</th>
              </tr>
            </thead>
            <tbody>
              {FLOW.map((row) => {
                const on = row.id === null || enabled.includes(row.id);
                return (
                  <tr key={row.title} className={on ? "" : "how-off"}>
                    <th scope="row">{row.title}</th>
                    <td className="small">{row.needs}</td>
                    <td><code className="small">{row.route}</code></td>
                    <td className="small">{row.stored}</td>
                    <td className="small">{on ? <a href={row.link}>{row.screen}</a> : row.screen}</td>
                    <td className="small">{on ? <span className="ov-badge ov-badge-ok">On</span> : <span className="ov-badge ov-badge-muted">Off</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ov-block" aria-labelledby="how-path-title">
        <h2 id="how-path-title">One run, step by step</h2>
        <ol className="how-path">
          {PATH.map(([step, detail]) => (
            <li key={step}>
              <strong>{step}</strong>
              <span className="muted"> — {detail}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="ov-block" aria-labelledby="how-code-title">
        <h2 id="how-code-title">Where the code is</h2>
        <ul className="ov-list">
          <li><code>src/server/routes/</code>: one module per API area. Feature routes check that their feature is on before they run.</li>
          <li><code>src/features/</code>: the feature logic (release gates, PR analysis, ticket sign-off, Ask, and the optional local model).</li>
          <li><code>src/suites/</code>, <code>src/perf/</code>, <code>src/catalog/</code>, <code>src/sources/</code>: the runner, the load tester, the API catalog, and the readers for git, documents and tickets.</li>
          <li><code>src/store/</code>: the SQLite tables and their schema version.</li>
          <li><code>src/products/</code>: the pack loader and validator. Nothing in <code>src/</code> names a product.</li>
        </ul>
      </section>
    </section>
  );
}
