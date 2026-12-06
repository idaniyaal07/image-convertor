import type { FailedFile } from '../../shared/formats'

export function FailedList({ files }: { files: FailedFile[] }) {
  if (!files.length) return null
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Failed files</h3>
      <div className="failed-list">
        {files.map((f) => (
          <div className="failed-item" key={f.path}>
            <div>
              <strong>{f.filename}</strong>
            </div>
            <div className="muted" style={{ wordBreak: 'break-all' }}>
              {f.path}
            </div>
            <div className="reason">{f.reason}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
