import assert from "node:assert/strict";
import test from "node:test";

import { buildNav, parseRoute, routeHash } from "./nav.js";

const ids = (areas) => areas.map((area) => area.id);

test("with no features the navigation has Release and Runs only", () => {
  const areas = buildNav([]);
  assert.deepEqual(ids(areas), ["release", "runs", "overview"]);
  assert.deepEqual(areas[1].views.map((view) => view.id), ["suites", "history"]);
});

test("Overview is always last, so Release stays the landing view", () => {
  const areas = buildNav(["api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"]);
  assert.equal(areas[0].id, "release");
  assert.equal(areas.at(-1).id, "overview");
  assert.deepEqual(areas.at(-1).views.map((view) => view.id), ["about", "how"]);
});

test("Changes and Coverage appear with their features, and each view only when its feature is on", () => {
  const all = buildNav(["api-catalog", "performance", "pr-analysis", "ask", "ticket-qa"]);
  assert.deepEqual(ids(all), ["release", "runs", "changes", "coverage", "overview"]);
  assert.deepEqual(all[2].views.map((view) => view.id), ["pull-requests", "tickets"]);
  assert.deepEqual(all[3].views.map((view) => view.id), ["catalog", "ask"]);
  const onlyTickets = buildNav(["ticket-qa"]);
  assert.deepEqual(onlyTickets[2].views.map((view) => view.id), ["tickets"]);
  assert.ok(!ids(buildNav(["ask"])).includes("changes"));
});

test("a route names an area and a view, and unknown parts fall back", () => {
  const areas = buildNav(["performance", "ticket-qa"]);
  assert.deepEqual(parseRoute("#runs/performance", areas), { area: "runs", view: "performance" });
  assert.deepEqual(parseRoute("#changes/tickets", areas), { area: "changes", view: "tickets" });
  assert.deepEqual(parseRoute("#coverage/catalog", areas), { area: "release", view: "summary" });
  assert.deepEqual(parseRoute("#runs/nope", areas), { area: "runs", view: "suites" });
  assert.deepEqual(parseRoute("", areas), { area: "release", view: "summary" });
  assert.equal(routeHash("runs", "history"), "#runs/history");
});
