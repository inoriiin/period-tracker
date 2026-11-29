export default function ServerError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="server-error" role="alert">
      <p>Can&apos;t reach server</p>
      <button type="button" className="btn" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
