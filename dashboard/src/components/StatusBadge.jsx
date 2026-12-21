import { STATUS_LABELS } from "../lib/format.js";

/** A run status as a coloured label. The text is always shown, so colour is never the only signal. */
export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status] || status}</span>;
}
