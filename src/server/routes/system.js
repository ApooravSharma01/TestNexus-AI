import { sendJson } from "../http.js";
import { listPacks } from "../../products/load-pack.js";

const TARGET_VARIABLES = ["TARGET_BASE_URL", "TARGET_USER", "TARGET_PASSWORD", "TARGET_OAUTH_CLIENT_ID"];

/** Health, the active pack's public fields, and which target settings are present (never their values). */
export async function handleSystem(ctx, request, response, url) {
  const { pack } = ctx;
  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, { ok: true });
    return true;
  }
  if (request.method === "GET" && url.pathname === "/api/pack") {
    sendJson(response, 200, { id: pack.id, displayName: pack.displayName, targetLabel: pack.targetLabel, features: [...ctx.features] });
    return true;
  }
  if (request.method === "GET" && url.pathname === "/api/packs") {
    // The packs this engine can load. The dashboard offers them when the active pack has nothing to show yet.
    sendJson(response, 200, { active: pack.id === "none" ? null : pack.id, packs: listPacks() });
    return true;
  }
  if (request.method === "GET" && url.pathname === "/api/env") {
    const variables = Object.fromEntries(TARGET_VARIABLES.map((name) => [name, Boolean(process.env[name])]));
    // The local model's name is shown; its host is not, and no key is involved.
    const localModel = ctx.localModel ? { enabled: true, model: ctx.localModel.model } : { enabled: false, model: null };
    sendJson(response, 200, { packId: pack.id === "none" ? null : pack.id, targetVariables: variables, localModel, nodeVersion: process.version });
    return true;
  }
  return false;
}
