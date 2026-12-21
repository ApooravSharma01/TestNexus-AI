import { useEffect, useMemo, useState } from "react";

const METHOD_CLASS = {
  GET: "method-get",
  POST: "method-post",
  PUT: "method-put",
  PATCH: "method-put",
  DELETE: "method-delete",
};

export function Catalog() {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let stale = false;
    fetch("/api/catalog")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message || "The catalog could not be loaded.");
        return body;
      })
      .then((body) => {
        if (!stale) setCatalog(body);
      })
      .catch((err) => {
        if (!stale) setError(err.message);
      });
    return () => {
      stale = true;
    };
  }, []);

  const operations = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    if (!q) return catalog.operations;
    return catalog.operations.filter((op) => `${op.method} ${op.path} ${op.summary} ${op.tags.join(" ")}`.toLowerCase().includes(q));
  }, [catalog, query]);

  if (error) {
    return (
      <section className="panel empty-state" role="alert">
        <h2>API catalog</h2>
        <p>{error}</p>
      </section>
    );
  }
  if (!catalog) return <section className="panel"><p className="muted">Loading the API catalog…</p></section>;

  return (
    <section className="panel" aria-labelledby="catalog-heading">
      <div className="panel-head">
        <div>
          <h2 id="catalog-heading">API catalog</h2>
          <p className="muted small">
            {catalog.title} {catalog.version && `· v${catalog.version}`} · {catalog.operationCount} operations
          </p>
        </div>
        <label className="search">
          <span className="visually-hidden">Search operations</span>
          <input type="search" placeholder="Search path, method or tag" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {operations.length === 0 ? (
        <p className="muted">No operations match “{query}”.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Path</th>
                <th scope="col">Summary</th>
                <th scope="col">Tags</th>
              </tr>
            </thead>
            <tbody>
              {operations.map((op) => (
                <tr key={op.id}>
                  <td>
                    <span className={`method ${METHOD_CLASS[op.method] || ""}`}>{op.method}</span>
                  </td>
                  <td className="mono">
                    {op.path}
                    {op.deprecated && <span className="badge badge-warn">deprecated</span>}
                  </td>
                  <td>{op.summary || <span className="muted">—</span>}</td>
                  <td className="small muted">{op.tags.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
