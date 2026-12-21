/** A number with a label, used in the overview strip. `tone` colours the number: ok, bad, warn or accent. */
export function Stat({ label, value, hint, tone = "accent" }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}
