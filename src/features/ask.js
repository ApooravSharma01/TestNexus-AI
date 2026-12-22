// Ask: answers a question from the pack's documents. The answer is the best-matching document sections, with their
// file and heading. This module uses no model. An optional local model, written separately, may add a short answer
// from these sections; the sections are always returned so every answer can be checked against its source.
import { statSync } from "node:fs";

import { buildIndex, listDocs, search } from "../sources/docs-index.js";

const cache = new Map();

function folderStamp(dir) {
  const files = listDocs(dir);
  const newest = files.reduce((max, file) => Math.max(max, statSync(file).mtimeMs), 0);
  return `${files.length}:${newest}`;
}

/** The index for a folder, rebuilt when a file in it is added, removed or changed. */
export function indexFor(dir) {
  const stamp = folderStamp(dir);
  const cached = cache.get(dir);
  if (cached && cached.stamp === stamp) return cached.index;
  const index = buildIndex(dir);
  cache.set(dir, { stamp, index });
  return index;
}

/** Answers a question. Returns the question, the matching sections, and how many sections were searched. */
export function askDocs(dir, question, { limit = 5 } = {}) {
  const trimmed = String(question || "").trim();
  if (trimmed.length < 3 || trimmed.length > 500) {
    return { error: "A question must be between 3 and 500 characters.", results: [] };
  }
  const index = indexFor(dir);
  return { question: trimmed, searchedSections: index.count, results: search(index, trimmed, limit) };
}
