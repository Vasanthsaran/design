// A failed public load says what happened and offers another attempt, rather than an empty section.
export default function RetryNotice({ message, onRetry }) {
  return (
    <div className="retry-notice" role="status">
      <p>{message}</p>
      {onRetry && <button type="button" className="chip-btn" onClick={onRetry}>Try again</button>}
    </div>
  )
}
