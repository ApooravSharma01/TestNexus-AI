import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getPack } from "./pack.js";
import { relativeTime } from "./lib/format.js";
import { buildNav, parseRoute, routeHash } from "./nav.js";
import { Header } from "./components/Header.jsx";
import { Notice } from "./components/Notice.jsx";
import { ReleaseView } from "./components/ReleaseView.jsx";
import { Suites } from "./components/Suites.jsx";
import { Runs } from "./components/Runs.jsx";
import { Performance } from "./components/Performance.jsx";
import { Catalog } from "./components/Catalog.jsx";
import { PrAnalysis } from "./components/PrAnalysis.jsx";
import { TicketQa } from "./components/TicketQa.jsx";
import { Ask } from "./components/Ask.jsx";
import { EnvStatus } from "./components/EnvStatus.jsx";
import { Overview } from "./components/Overview.jsx";
import { HowItWorks } from "./components/HowItWorks.jsx";

const FEATURE_LABELS = [
  { id: "api-catalog", label: "API catalog" },
  { id: "performance", label: "performance" },
  { id: "pr-analysis", label: "pull requests" },
  { id: "ask", label: "Ask" },
  { id: "ticket-qa", label: "Ticket to QA" },
];

const POLL_IDLE_MS = 5000;
const POLL_BUSY_MS = 1500;

async function api(path, options) {
  const res = await fetch(path, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Request failed (${res.status})`);
  return body;
}

export function App() {
  const pack = getPack();
  const areas = useMemo(() => buildNav(pack.features || []), [pack]);

  const [hash, setHash] = useState(() => window.location.hash);
  const [suites, setSuites] = useState([]);
  const [runs, setRuns] = useState([]);
  const [env, setEnv] = useState(null);
  const [apiOk, setApiOk] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [, setTick] = useState(0);
  const areaRefs = useRef({});

  const onEnvironment = hash === "#environment";
  const route = parseRoute(hash, areas);
  const currentArea = areas.find((area) => area.id === route.area);

  const activeRun = useMemo(() => runs.find((run) => run.status === "running") || null, [runs]);

  const refresh = useCallback(async () => {
    try {
      const [suiteBody, runBody] = await Promise.all([api("/api/suites"), api("/api/runs?limit=100")]);
      setSuites(suiteBody.suites);
      setRuns(runBody.runs);
      setApiOk(true);
      setUpdatedAt(Date.now());
    } catch {
      setApiOk(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    api("/api/env").then(setEnv).catch(() => setEnv(null));
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(refresh, activeRun ? POLL_BUSY_MS : POLL_IDLE_MS);
    return () => clearInterval(timer);
  }, [activeRun, refresh]);

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function go(area, view) {
    window.location.hash = routeHash(area, view);
  }

  function onAreaKey(event, index) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = areas[(index + step + areas.length) % areas.length];
    go(next.id, next.views[0].id);
    areaRefs.current[next.id]?.focus();
  }

  async function runSuite(suite) {
    setPending(true);
    try {
      await api(`/api/suites/${encodeURIComponent(suite.id)}/run`, { method: "POST" });
      setNotice({ kind: "info", text: `Started ${suite.label}.` });
      await refresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    } finally {
      setPending(false);
    }
  }

  async function cancelRun(runId) {
    setPending(true);
    try {
      await api(`/api/runs/${encodeURIComponent(runId)}/cancel`, { method: "POST" });
      setNotice({ kind: "info", text: "Cancelling the run…" });
      await refresh();
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    } finally {
      setPending(false);
    }
  }

  const dismiss = useCallback(() => setNotice(null), []);
  const lastUpdated = updatedAt ? relativeTime(new Date(updatedAt).toISOString()) : null;

  let content = null;
  if (onEnvironment) {
    content = <EnvStatus env={env} pack={pack} />;
  } else if (route.area === "release") {
    content = (
      <ReleaseView
        suites={suites}
        ticketsEnabled={(pack.features || []).includes("ticket-qa")}
        onOpenSuites={() => go("runs", "suites")}
        onOpenTickets={() => go("changes", "tickets")}
        gatesKey={updatedAt}
      />
    );
  } else if (route.area === "runs" && route.view === "suites") {
    content = <Suites suites={suites} activeRun={activeRun} onRun={runSuite} onCancel={cancelRun} pending={pending} />;
  } else if (route.area === "runs" && route.view === "history") {
    content = <Runs runs={runs} suites={suites} />;
  } else if (route.area === "runs" && route.view === "performance") {
    content = <Performance />;
  } else if (route.area === "changes" && route.view === "pull-requests") {
    content = <PrAnalysis />;
  } else if (route.area === "changes" && route.view === "tickets") {
    content = <TicketQa />;
  } else if (route.area === "coverage" && route.view === "catalog") {
    content = <Catalog />;
  } else if (route.area === "coverage" && route.view === "ask") {
    content = <Ask />;
  } else if (route.area === "overview" && route.view === "how") {
    content = <HowItWorks />;
  } else if (route.area === "overview") {
    content = <Overview />;
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header pack={pack} lastUpdated={lastUpdated} apiOk={apiOk} featureCount={(pack.features || []).length} />

      <div className="nav-row">
        <nav aria-label="Areas">
          <div role="tablist" aria-label="Areas" className="tabs">
            {areas.map((area, index) => {
              const selected = !onEnvironment && area.id === route.area;
              return (
                <button
                  key={area.id}
                  ref={(node) => {
                    areaRefs.current[area.id] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className={selected ? "tab active" : "tab"}
                  onClick={() => go(area.id, area.views[0].id)}
                  onKeyDown={(event) => onAreaKey(event, index)}
                >
                  <span className="tab-label">
                    {area.label}
                    {area.id === "runs" && activeRun && <span className="dot" aria-label="A run is in progress" />}
                  </span>
                  {area.hint && <span className="tab-hint">{area.hint}</span>}
                </button>
              );
            })}
          </div>
        </nav>
        <a className={onEnvironment ? "setup-link active" : "setup-link"} href="#environment" aria-current={onEnvironment ? "page" : undefined}>
          Environment
        </a>
      </div>

      {!onEnvironment && currentArea && currentArea.views.length > 1 && (
        <div className="subtabs" role="tablist" aria-label={`${currentArea.label} views`}>
          {currentArea.views.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={route.view === view.id}
              className={route.view === view.id ? "subtab active" : "subtab"}
              onClick={() => go(currentArea.id, view.id)}
            >
              {view.label}
            </button>
          ))}
        </div>
      )}

      <Notice notice={notice} onDismiss={dismiss} />

      {!apiOk && (
        <div className="notice notice-error" role="alert">
          The API is not reachable. Start it with <code>npm run dev:all</code>. This page retries automatically.
        </div>
      )}

      <main id="main">{content}</main>
      <footer className="app-footer">
        <span>TestNexus AI · product-independent QA engine</span>
        <span>{FEATURE_LABELS.filter((item) => (pack.features || []).includes(item.id)).map((item) => item.label).join(", ") || "Suites and the release verdict"}</span>
        <span className="made-by">Made with <span aria-label="love" role="img">❤️</span> by Apoorav Sharma</span>
      </footer>
    </div>
  );
}
