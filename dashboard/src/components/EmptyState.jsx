/** A calm, specific empty state: an icon, a title, what to do next, and an optional action. */
export function EmptyState({ title, children, action, onAction }) {
  return (
    <section className="panel empty-state" aria-labelledby="empty-title">
      <svg className="empty-icon" width="44" height="44" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" opacity="0.35" />
        <path d="M8 12.5l2.6 2.5L16 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h2 id="empty-title">{title}</h2>
      <div className="muted">{children}</div>
      {action && (
        <button type="button" className="button" onClick={onAction}>
          {action}
        </button>
      )}
    </section>
  );
}
