import { AppError } from "../../utils/app-error.js";
import { readJsonBody, sendJson } from "../http.js";
import { loadTickets } from "../../sources/tracker-file.js";
import { casesFor, signoffFor, validateCaseUpdate } from "../../features/ticket-qa.js";
import { casesOf, setCase } from "../../store/features.js";

/** Ticket to QA (feature "ticket-qa"): tickets from the pack's tracker file, recorded case results, and sign-off. */
export async function handleTickets(ctx, request, response, url) {
  const path = url.pathname;
  const method = request.method;
  const tracker = () => loadTickets(ctx.pack.sourceFiles.tracker);

  if (method === "GET" && path === "/api/tickets") {
    ctx.requireFeature("ticket-qa");
    sendJson(response, 200, {
      tickets: tracker().map((ticket) => {
        const cases = casesFor(ticket, casesOf(ctx.db, ticket.key));
        return { key: ticket.key, title: ticket.title, criteria: ticket.criteria.length, signoff: signoffFor(cases) };
      }),
    });
    return true;
  }

  const ticketMatch = path.match(/^\/api\/tickets\/([^/]+)$/);
  if (method === "GET" && ticketMatch) {
    ctx.requireFeature("ticket-qa");
    const key = decodeURIComponent(ticketMatch[1]);
    const ticket = tracker().find((item) => item.key === key);
    if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
    const cases = casesFor(ticket, casesOf(ctx.db, key));
    sendJson(response, 200, { ...ticket, cases, signoff: signoffFor(cases) });
    return true;
  }

  const caseMatch = path.match(/^\/api\/tickets\/([^/]+)\/cases\/(\d+)$/);
  if (method === "POST" && caseMatch) {
    ctx.requireFeature("ticket-qa");
    const key = decodeURIComponent(caseMatch[1]);
    const ticket = tracker().find((item) => item.key === key);
    if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
    const position = Number(caseMatch[2]);
    if (position >= ticket.criteria.length) throw new AppError("No such case", 404, "CASE_NOT_FOUND");
    const update = validateCaseUpdate(await readJsonBody(request));
    if (update.error) throw new AppError(update.error, 400, "CASE_INVALID");
    setCase(ctx.db, key, position, update);
    const cases = casesFor(ticket, casesOf(ctx.db, key));
    sendJson(response, 200, { ...ticket, cases, signoff: signoffFor(cases) });
    return true;
  }
  return false;
}
