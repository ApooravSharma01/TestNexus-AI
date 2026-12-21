import { useEffect } from "react";

/**
 * A one-line message. Information fades after a few seconds; errors stay until dismissed.
 * It is a live region, so screen readers announce it.
 */
export function Notice({ notice, onDismiss }) {
  useEffect(() => {
    if (!notice || notice.kind === "error") return undefined;
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  if (!notice) return <div className="notice-slot" role="status" aria-live="polite" />;
  return (
    <div className={`notice notice-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} aria-live="polite">
      <span>{notice.text}</span>
      <button type="button" className="icon-button" aria-label="Dismiss message" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
