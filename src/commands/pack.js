import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { FEATURES, FEATURE_SOURCES } from "../products/validate-pack.js";
import { loadPackProfile } from "../products/load-pack.js";
import { projectRoot } from "../utils/project-root.js";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const SMOKE_CHECK = `// Smoke check for this pack. Replace it with a real check of your product.
// With TARGET_BASE_URL set it calls the target's root; without it there is nothing to call, so it says so and passes.
const base = (process.env.TARGET_BASE_URL || "").replace(/\\/$/, "");
if (!base) {
  console.log("TARGET_BASE_URL is not set: nothing to check yet.");
  process.exit(0);
}
const response = await fetch(base, { signal: AbortSignal.timeout(5000) }).catch((error) => {
  console.error(\`No answer from \${base}: \${error.message}\`);
  process.exit(1);
});
if (!response.ok) {
  console.error(\`HTTP \${response.status} from \${base}\`);
  process.exit(1);
}
console.log(\`OK \${base} answered HTTP \${response.status}\`);
`;

const DOC_STARTER = `# Getting started

Replace this page with your product's own documents. Ask answers questions from the Markdown files in this folder,
and every answer shows the file and heading it came from.
`;

const OPENAPI_STARTER = {
  openapi: "3.0.3",
  info: { title: "Starter API", version: "0.1.0" },
  paths: {
    "/health": {
      get: { summary: "Health check", operationId: "getHealth", responses: { 200: { description: "Service is up" } } },
    },
  },
};

/** Creates products/<id>/ with the files its features need. Refuses to overwrite an existing folder. */
export function scaffoldPack(id, features = [], { productsDir = resolve(projectRoot, "products") } = {}) {
  if (!ID_PATTERN.test(id)) throw new Error(`Pack id "${id}" must be lowercase letters, digits and dashes.`);
  const unknown = features.filter((feature) => !FEATURES.includes(feature));
  if (unknown.length) throw new Error(`Unknown feature(s): ${unknown.join(", ")}. Available: ${FEATURES.join(", ")}.`);
  const folder = resolve(productsDir, id);
  if (existsSync(folder)) throw new Error(`products/${id} already exists. Choose another id or remove the folder yourself.`);

  const sources = {};
  const files = {};
  if (features.includes("api-catalog")) {
    sources.openapi = "openapi.json";
    files["openapi.json"] = OPENAPI_STARTER;
  }
  if (features.includes("ask")) {
    sources.docs = { provider: "markdown", dir: "docs" };
    files["docs/getting-started.md"] = DOC_STARTER;
  }
  if (features.includes("ticket-qa")) {
    sources.tracker = { provider: "file", file: "tickets.json" };
    files["tickets.json"] = [];
  }
  if (features.includes("pr-analysis")) {
    sources.git = { provider: "local-git", path: `${id.toUpperCase().replace(/-/g, "_")}_REPO_PATH`, baseBranch: "main" };
    sources.coverage = { file: "coverage.json" };
    files["coverage.json"] = [];
  }
  if (features.includes("performance")) {
    sources.performance = { endpoints: [{ name: "Health", method: "GET", path: "/" }] };
  }

  const profile = {
    id,
    displayName: id.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    targetLabel: "test environment",
    description: "Created with npm run pack -- new. Edit this description.",
    features,
    ...(Object.keys(sources).length ? { sources } : {}),
  };
  files["profile.json"] = profile;
  files["suites.json"] = [
    {
      id: `${id}-smoke`,
      label: "Smoke check",
      description: "Starter check. Replace it with a real check of your product.",
      live: true,
      command: ["node", `products/${id}/checks/smoke.js`],
    },
  ];
  files["checks/smoke.js"] = SMOKE_CHECK;

  for (const [path, content] of Object.entries(files)) {
    const target = resolve(folder, path);
    mkdirSync(resolve(target, ".."), { recursive: true });
    writeFileSync(target, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  }
  return { folder, files: Object.keys(files).sort(), sources: Object.keys(sources) };
}

/** Loads a pack through the same validator the API uses, and returns what it found. */
export function checkPack(id, { productsDir } = {}) {
  const pack = loadPackProfile(id, productsDir ? { productsDir } : undefined);
  return { id: pack.id, displayName: pack.displayName, features: pack.features, sources: Object.keys(pack.sources || {}), suites: pack.suites.length };
}

function usage() {
  console.log(`Usage:
  npm run pack -- new <id> [--features api-catalog,ask,ticket-qa,pr-analysis,performance]
  npm run pack -- check <id>
Features: ${FEATURES.join(", ")}`);
}

export function main(argv = process.argv.slice(2)) {
  const [command, id, ...rest] = argv;
  if (command === "new" && id) {
    const flagIndex = rest.indexOf("--features");
    const features = flagIndex >= 0 && rest[flagIndex + 1] ? rest[flagIndex + 1].split(",").filter(Boolean) : [];
    try {
      const result = scaffoldPack(id, features);
      console.log(`Created ${result.folder}\nFiles: ${result.files.join(", ")}\nNext: npm run pack -- check ${id}`);
      return 0;
    } catch (error) {
      console.error(error.message);
      return 1;
    }
  }
  if (command === "check" && id) {
    try {
      const pack = checkPack(id);
      console.log(`OK ${pack.id}: ${pack.displayName}. Features: ${pack.features.join(", ") || "none"}. Sources: ${pack.sources.join(", ") || "none"}.`);
      return 0;
    } catch (error) {
      console.error(error.message);
      return 1;
    }
  }
  usage();
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
