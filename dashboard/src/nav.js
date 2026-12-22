// The dashboard's areas and views. Each area answers one question. An area or view appears only when the
// pack enables the feature behind it, so the navigation never points at something that cannot work.

export function buildNav(features = []) {
  const has = (feature) => features.includes(feature);
  const areas = [
    {
      id: "release",
      label: "Release",
      hint: "Can we ship?",
      views: [{ id: "summary", label: "Summary" }],
    },
    {
      id: "runs",
      label: "Runs",
      hint: "What ran, and what broke",
      views: [
        { id: "suites", label: "Suites" },
        { id: "history", label: "History" },
        ...(has("performance") ? [{ id: "performance", label: "Performance" }] : []),
      ],
    },
  ];
  if (has("pr-analysis") || has("ticket-qa")) {
    areas.push({
      id: "changes",
      label: "Changes",
      hint: "What changed, and is it tested?",
      views: [
        ...(has("pr-analysis") ? [{ id: "pull-requests", label: "Pull requests" }] : []),
        ...(has("ticket-qa") ? [{ id: "tickets", label: "Ticket to QA" }] : []),
      ],
    });
  }
  if (has("api-catalog") || has("ask")) {
    areas.push({
      id: "coverage",
      label: "Coverage",
      hint: "Where are the gaps?",
      views: [
        ...(has("api-catalog") ? [{ id: "catalog", label: "API catalog" }] : []),
        ...(has("ask") ? [{ id: "ask", label: "Ask the docs" }] : []),
      ],
    });
  }
  // Always last, so Release stays the landing view.
  areas.push({
    id: "overview",
    label: "Overview",
    hint: "About, and how it is built",
    views: [
      { id: "about", label: "About" },
      { id: "how", label: "How it's built" },
    ],
  });
  return areas;
}

/** "#changes/tickets" -> { area: "changes", view: "tickets" }. Unknown parts fall back to the first area and view. */
export function parseRoute(hash, areas) {
  const [areaId, viewId] = (hash || "").replace(/^#/, "").split("/");
  const area = areas.find((item) => item.id === areaId) || areas[0];
  const view = area.views.find((item) => item.id === viewId) || area.views[0];
  return { area: area.id, view: view.id };
}

export function routeHash(area, view) {
  return `#${area}/${view}`;
}
