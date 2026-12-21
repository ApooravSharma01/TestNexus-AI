import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

import { LIMITS } from "../products/validate-pack.js";

const EXTENSIONS = [".md", ".txt"];
const MAX_FILE_BYTES = 1024 * 1024;
const STOP = new Set(["the", "do", "and", "for", "are", "but", "not", "you", "all", "can", "with", "that", "this", "from", "was", "were", "has", "have", "how", "what", "when", "where", "which", "who", "why", "does", "is", "it", "to", "of", "in", "on", "a", "an", "be", "or", "as", "at", "by"]);

/** Lowercase words of two letters or more, without common stop words. */
export function tokenize(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !STOP.has(word));
}

/** Lists the markdown and text files of a folder, recursively, in a stable order. */
export function listDocs(dir, limit = LIMITS.maxDocs) {
  const files = [];
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (files.length >= limit) return;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (EXTENSIONS.some((ext) => entry.name.endsWith(ext)) && statSync(path).size <= MAX_FILE_BYTES) files.push(path);
    }
  };
  walk(dir);
  return files.sort();
}

/** Splits one document into sections at its headings. A document without headings is one section. */
export function sectionsOf(text, file) {
  const sections = [];
  let heading = basename(file);
  let lines = [];
  const flush = () => {
    const body = lines.join("\n").trim();
    if (body) sections.push({ heading, text: body });
    lines = [];
  };
  for (const line of String(text).split("\n")) {
    const match = line.match(/^#{1,6}\s+(.*)$/);
    if (match) {
      flush();
      heading = match[1].trim();
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

/** Builds a section index for a folder: every section with its file, heading, text and term counts. */
export function buildIndex(dir, { root = dir } = {}) {
  const chunks = [];
  for (const file of listDocs(dir)) {
    const text = readFileSync(file, "utf8");
    const name = relative(root, file);
    for (const section of sectionsOf(text, file)) {
      const terms = new Map();
      for (const term of tokenize(`${section.heading} ${section.heading} ${section.text}`)) terms.set(term, (terms.get(term) || 0) + 1);
      chunks.push({ file: name, heading: section.heading, text: section.text, terms, length: [...terms.values()].reduce((a, b) => a + b, 0) });
    }
  }
  const documentFrequency = new Map();
  for (const chunk of chunks) for (const term of chunk.terms.keys()) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
  const average = chunks.length ? chunks.reduce((sum, chunk) => sum + chunk.length, 0) / chunks.length : 1;
  return { chunks, documentFrequency, average, count: chunks.length };
}

/** Okapi BM25 ranking of the sections for a question. Returns the best `limit` sections with a short snippet. */
export function search(index, question, limit = 5) {
  const queryTerms = [...new Set(tokenize(question))];
  if (queryTerms.length === 0 || index.count === 0) return [];
  const k1 = 1.5;
  const b = 0.75;
  const scored = [];
  for (const chunk of index.chunks) {
    let score = 0;
    for (const term of queryTerms) {
      const tf = chunk.terms.get(term) || 0;
      if (tf === 0) continue;
      const df = index.documentFrequency.get(term) || 0;
      const idf = Math.log(1 + (index.count - df + 0.5) / (df + 0.5));
      score += (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * chunk.length) / index.average));
    }
    if (score > 0) scored.push({ chunk, score });
  }
  scored.sort((a, b2) => b2.score - a.score || a.chunk.file.localeCompare(b2.chunk.file));
  return scored.slice(0, limit).map(({ chunk, score }) => ({
    file: chunk.file,
    heading: chunk.heading,
    score: Number(score.toFixed(3)),
    snippet: snippetFor(chunk.text, queryTerms),
  }));
}

/** Removes the markdown marks that read badly in a snippet: bold and code marks, heading hashes and list bullets. */
function plainText(markdown) {
  return markdown.replace(/\*\*|`|\*/g, "").replace(/^#+\s*/gm, "").replace(/^\s*[-+]\s+/gm, "");
}

/** A short piece of text around the first query word that appears, or the start of the section. */
export function snippetFor(markdown, queryTerms, width = 260) {
  const text = plainText(markdown);
  const lower = text.toLowerCase();
  let at = -1;
  for (const term of queryTerms) {
    const found = lower.indexOf(term);
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  const start = Math.max(0, at < 0 ? 0 : at - Math.floor(width / 3));
  const piece = text.slice(start, start + width).replace(/\s+/g, " ").trim();
  return (start > 0 ? "…" : "") + piece + (start + width < text.length ? "…" : "");
}
