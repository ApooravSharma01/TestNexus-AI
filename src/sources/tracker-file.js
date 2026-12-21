import { readFileSync } from "node:fs";

import { AppError } from "../utils/app-error.js";

/**
 * Reads tickets from a JSON file in the pack: [{ "key": "PROJ-12", "title": "...", "criteria": ["...", "..."] }].
 * The file is the tracker for this provider; the engine never writes to it.
 */
export function loadTickets(file) {
  let list;
  try {
    list = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new AppError(`The ticket file could not be read: ${error.message}`, 500, "TRACKER_INVALID");
  }
  if (!Array.isArray(list)) throw new AppError("The ticket file must be a list of tickets", 500, "TRACKER_INVALID");
  const keys = new Set();
  return list.map((ticket) => {
    if (!ticket || typeof ticket.key !== "string" || !ticket.key) throw new AppError('Every ticket needs a "key"', 500, "TRACKER_INVALID");
    if (keys.has(ticket.key)) throw new AppError(`Duplicate ticket key "${ticket.key}"`, 500, "TRACKER_INVALID");
    keys.add(ticket.key);
    if (typeof ticket.title !== "string" || !ticket.title) throw new AppError(`Ticket ${ticket.key} needs a "title"`, 500, "TRACKER_INVALID");
    if (!Array.isArray(ticket.criteria) || ticket.criteria.length === 0 || !ticket.criteria.every((c) => typeof c === "string" && c.trim())) {
      throw new AppError(`Ticket ${ticket.key} needs a non-empty list of acceptance criteria`, 500, "TRACKER_INVALID");
    }
    return { key: ticket.key, title: ticket.title, criteria: ticket.criteria.map((c) => c.trim()) };
  });
}
