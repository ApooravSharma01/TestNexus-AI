// The active product pack (name and target label), loaded once from /api/pack before the first render.
let pack = {
  id: "none",
  displayName: "Product under test",
  targetLabel: "test environment",
};

export async function loadPack() {
  try {
    const res = await fetch("/api/pack");
    if (res.ok) pack = { ...pack, ...(await res.json()) };
  } catch {
    // Server not reachable: keep the neutral labels.
  }
  return pack;
}

export function getPack() {
  return pack;
}
