import { getPack } from "../pack.js";
import "../styles/overview.css";

// One card per core feature. `feature` is the pack flag that turns it on; null means the engine always has it.
const FEATURES = [
  {
    title: "Release verdict",
    feature: null,
    what: "Release gates from stored results: suite runs, ticket sign-off, load tests and change coverage. The same verdict is available as JSON for CI.",
    how: "Ready when every gate passes. Conditional when a gate is not proven yet. Not ready when one fails.",
    link: { label: "Open the release summary", href: "#release/summary" },
    proof: { route: "GET /api/release", tests: "tests/unit/release-verdict.test.js, tests/integration/packs.test.js" },
  },
  {
    title: "Suite runs",
    feature: null,
    what: "Run any test command from the dashboard or the terminal. Runs go one at a time, can be cancelled, and keep their output.",
    how: "Each suite is an npm script or a command listed in the pack's suites.json.",
    link: { label: "Open the suites", href: "#runs/suites" },
    proof: { route: "POST /api/suites/:id/run", tests: "tests/unit/suite-runner.test.js, tests/unit/runs-store.test.js" },
  },
  {
    title: "Pull request analysis",
    feature: "pr-analysis",
    what: "Compare two branches of the product's repository, read-only, and see which suites cover the files that changed.",
    how: "Changed files are matched to suites by glob rules in the pack. Verdicts: covered, partly covered, uncovered.",
    link: { label: "Open pull requests", href: "#changes/pull-requests" },
    proof: { route: "POST /api/pr/reviews", tests: "tests/unit/pr-analysis.test.js, tests/unit/git-local.test.js, tests/unit/features-api.test.js" },
  },
  {
    title: "Ticket to QA",
    feature: "ticket-qa",
    what: "Turn each acceptance criterion of a ticket into a test case, record pass, fail or blocked, and sign the ticket off.",
    how: "A ticket is ready for sign-off only when every one of its cases passed.",
    link: { label: "Open Ticket to QA", href: "#changes/tickets" },
    proof: { route: "POST /api/tickets/:key/cases/:position", tests: "tests/unit/ticket-qa.test.js, tests/integration/packs.test.js" },
  },
  {
    title: "Ask the docs",
    feature: "ask",
    what: "Ask a question and get the document sections that answer it, ranked, with their source. This is the retrieval half of retrieval-augmented generation.",
    how: "Ranks the pack's docs with BM25. Optionally, a local model on this machine (no API key) writes a short answer from the cited sections.",
    link: { label: "Ask the docs", href: "#coverage/ask" },
    proof: { route: "POST /api/ask", tests: "tests/unit/docs-ask.test.js, tests/unit/local-model.test.js" },
  },
  {
    title: "Performance testing",
    feature: "performance",
    what: "Send concurrent requests to the endpoints the pack lists, and report p50, p95 and p99 latency with the error rate.",
    how: "1 to 20 users for 1 to 60 seconds. Read-only endpoints unless the pack allows writes. Shares the run lock with suites.",
    link: { label: "Open performance", href: "#runs/performance" },
    proof: { route: "POST /api/performance/runs", tests: "tests/unit/perf-load.test.js, tests/unit/api-features.test.js" },
  },
  {
    title: "API catalog",
    feature: "api-catalog",
    what: "Read the pack's OpenAPI 3.x file and search its operations by path, method or summary.",
    how: "Parsed once and cached. The catalog is read-only.",
    link: { label: "Open the API catalog", href: "#coverage/catalog" },
    proof: { route: "GET /api/catalog", tests: "tests/unit/openapi.test.js, tests/unit/api-features.test.js" },
  },
  {
    title: "API chaining, in suites",
    feature: null,
    what: "A suite is a script, so a multi-step API test can call one endpoint, use its answer in the next call, and check each step. For example: fetch a list, then check each item's detail.",
    how: "There is no visual chaining builder yet. Chains are written as code in the pack's checks.",
    link: { label: "See the suites", href: "#runs/suites" },
    proof: { route: "a suite command, such as a multi-step check", tests: "tests/unit/suite-definitions.test.js, and the checks of each bundled pack" },
  },
];

const WALKTHROUGH = [
  { feature: null, text: "See the release gates, and why the release is or is not ready.", href: "#release/summary" },
  { feature: null, text: "Run a suite from the Suites tab and watch the result arrive.", href: "#runs/suites" },
  { feature: null, text: "Open a failing run in the History tab to read its real output.", href: "#runs/history" },
  { feature: "pr-analysis", text: "Check a change and read what no suite covers.", href: "#changes/pull-requests" },
  { feature: "ticket-qa", text: "Record a case result and watch the ticket's sign-off change.", href: "#changes/tickets" },
  { feature: "ask", text: "Ask the docs and read the answer with its source.", href: "#coverage/ask" },
  { feature: "performance", text: "Start a load test and read the percentiles per endpoint.", href: "#runs/performance" },
  { feature: null, text: "See how each feature is built, from pack input to stored result.", href: "#overview/how" },
];

const PRINCIPLES = [
  "Target settings: the browser sees only whether each setting is set. Values never reach it.",
  "The API listens on loopback. A network address needs API_TOKEN, and the server refuses to start without it.",
  "Git is read-only. Only branch and tag names are accepted, and the repository is never changed.",
  "Packs are validated at startup. An unknown key or a missing file stops the start with a clear message.",
  "Run history stays on this machine, in a local SQLite database.",
  "The engine has no product names. A product is a folder of files, not code.",
];

const LIMITS = [
  "Ask writes an answer only when a local model is set (LOCAL_MODEL). Otherwise it shows the matching sections.",
  "No visual editor for API chains. Multi-step tests are written as code in suites.",
  "Hosted git providers and REST ticket trackers are not built. Today: a local repository and a JSON file.",
  "Load tests send only read requests unless the pack explicitly allows writes.",
];

function badgeFor(feature, enabled) {
  if (feature === null) return { text: "Always on", tone: "ok" };
  return enabled ? { text: "On in this pack", tone: "ok" } : { text: "Off in this pack", tone: "muted" };
}

export function Overview() {
  const pack = getPack();
  const enabled = pack.features || [];
  const packName = pack.id && pack.id !== "none" ? pack.displayName : null;

  return (
    <section className="ov" aria-labelledby="ov-title">
      <header className="ov-hero">
        <p className="ov-eyebrow">Product-independent QA engine</p>
        <h2 id="ov-title" className="ov-title">TestNexus AI</h2>
        <p className="ov-lead">
          TestNexus AI runs the test suites of any product, records every run, and shows release readiness in one place. The engine
          has no product knowledge. A product is a <strong>pack</strong>: a folder that describes it.
        </p>
        <div className="ov-actions">
          <a className="button" href="#release/summary">Release summary</a>
          <a className="button ghost" href="#runs/suites">Run a suite</a>
        </div>
        <p className="ov-pack">
          {packName ? (
            <>
              Active pack <strong>{packName}</strong> with {enabled.length} feature{enabled.length === 1 ? "" : "s"} on.
            </>
          ) : (
            "No pack is loaded. Set PRODUCT_PACK to see a product's suites, features and reports."
          )}
        </p>
      </header>

      <section className="ov-block" aria-labelledby="ov-flow-title">
        <h2 id="ov-flow-title">How it works</h2>
        <ol className="ov-flow">
          <li className="ov-step">
            <span className="ov-step-num">1</span>
            <h3>Pack</h3>
            <p>A folder under <code>products/&lt;id&gt;</code>: profile, suites, docs, an OpenAPI file, tickets and a coverage map.</p>
          </li>
          <li className="ov-step">
            <span className="ov-step-num">2</span>
            <h3>Engine</h3>
            <p>Loads the pack, runs suites, records every run and serves the API. It knows nothing about the product.</p>
          </li>
          <li className="ov-step">
            <span className="ov-step-num">3</span>
            <h3>Dashboard</h3>
            <p>Release, Runs, Changes, Coverage. It shows only the features the pack turns on.</p>
          </li>
        </ol>
      </section>

      <section className="ov-block" aria-labelledby="ov-walk-title">
        <h2 id="ov-walk-title">Two-minute walkthrough</h2>
        <ol className="ov-walk">
          {WALKTHROUGH.filter((step) => step.feature === null || enabled.includes(step.feature)).map((step, index) => (
            <li key={step.href}>
              <span className="ov-step-num">{index + 1}</span>
              <a href={step.href}>{step.text}</a>
            </li>
          ))}
        </ol>
      </section>

      <section className="ov-block" aria-labelledby="ov-features-title">
        <h2 id="ov-features-title">Core features</h2>
        <ul className="ov-grid">
          {FEATURES.map((item) => {
            const badge = badgeFor(item.feature, enabled.includes(item.feature));
            return (
              <li key={item.title} className="ov-card">
                <div className="ov-card-head">
                  <h3>{item.title}</h3>
                  <span className={`ov-badge ov-badge-${badge.tone}`}>{badge.text}</span>
                </div>
                <p>{item.what}</p>
                <p className="ov-how">{item.how}</p>
                {item.proof && <p className="ov-proof"><strong>Works through</strong> <code>{item.proof.route}</code>. <span className="muted">Tested in {item.proof.tests}.</span></p>}
                <a className="ov-link" href={item.link.href}>{item.link.label} →</a>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="ov-two">
        <section className="ov-block" aria-labelledby="ov-safe-title">
          <h2 id="ov-safe-title">Built to be safe</h2>
          <ul className="ov-list">
            {PRINCIPLES.map((text) => <li key={text}>{text}</li>)}
          </ul>
        </section>
        <section className="ov-block" aria-labelledby="ov-limits-title">
          <h2 id="ov-limits-title">Not built yet</h2>
          <ul className="ov-list ov-list-limits">
            {LIMITS.map((text) => <li key={text}>{text}</li>)}
          </ul>
        </section>
      </div>
    </section>
  );
}
