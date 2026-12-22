// Checks that every document in the pack's docs folder starts with a top-level heading.
// Ask cites documents by their heading, so a document without one would be cited without a title.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve("products/handbook/docs");
const files = readdirSync(dir).filter((name) => name.endsWith(".md"));
if (files.length === 0) {
  console.error("No markdown documents found in products/handbook/docs");
  process.exit(1);
}
const missing = files.filter((name) => !/^# \S/m.test(readFileSync(resolve(dir, name), "utf8")));
if (missing.length) {
  console.error(`Documents without a top-level heading: ${missing.join(", ")}`);
  process.exit(1);
}
console.log(`OK ${files.length} documents have a top-level heading`);
