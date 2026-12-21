const HINTS = {
  TARGET_BASE_URL: "Address of the environment your suites test. Example: https://staging.example.com",
  TARGET_USER: "Login used by suites that sign in to the target.",
  TARGET_PASSWORD: "Password for that login. Keep it in .env or your CI secrets, never in a pack.",
  TARGET_OAUTH_CLIENT_ID: "Client id, only if the target uses OAuth.",
};

export function EnvStatus({ env, pack }) {
  if (!env) {
    return (
      <section className="panel empty-state">
        <h2>Environment</h2>
        <p>The API is not reachable. Start it with <code>npm run dev:all</code>.</p>
      </section>
    );
  }
  const missing = Object.entries(env.targetVariables).filter(([, set]) => !set).length;
  return (
    <section className="panel" aria-labelledby="env-heading">
      <h2 id="env-heading">Environment</h2>
      <dl className="facts">
        <dt>Product pack</dt>
        <dd>{env.packId || "none (no suites)"}</dd>
        <dt>Target label</dt>
        <dd>{pack.targetLabel}</dd>
        <dt>Node</dt>
        <dd className="mono">{env.nodeVersion}</dd>
      </dl>
      <h3>Target settings</h3>
      <p className="muted small">Only whether each setting is present is shown. Values are never sent to the browser.</p>
      <ul className="setting-list">
        {Object.entries(env.targetVariables).map(([name, set]) => (
          <li key={name} className={set ? "setting set" : "setting unset"}>
            <div>
              <span className="mono">{name}</span>
              <span className={set ? "badge badge-passed" : "badge badge-missing"}>{set ? "Set" : "Not set"}</span>
            </div>
            {!set && HINTS[name] && <p className="muted small">{HINTS[name]}</p>}
          </li>
        ))}
      </ul>
      {missing > 0 ? (
        <p className="muted small">
          Suites that don't call a live target work without these. Set them in <code>.env</code> (see <code>.env.example</code>).
        </p>
      ) : (
        <p className="muted small">All target settings are present.</p>
      )}
    </section>
  );
}
