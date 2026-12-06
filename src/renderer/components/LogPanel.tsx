export function LogPanel({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  return (
    <div className="log-panel" aria-label="Conversion log">
      {lines.map((line, i) => (
        <div key={`${i}-${line.slice(0, 24)}`}>{line}</div>
      ))}
    </div>
  )
}
