import type { ProgressSnapshot } from '../../shared/formats'
import { LogPanel } from './LogPanel'

interface Props {
  snap: ProgressSnapshot
  cancelled: boolean
  showFailed: boolean
  onOpenOutput: () => void
  onViewFailed: () => void
  onRetryFailed: () => void
  onAnother: () => void
  formatBytes: (n: number) => string
  formatDuration: (ms: number) => string
}

export function CompleteView({
  snap,
  cancelled,
  showFailed,
  onOpenOutput,
  onViewFailed,
  onRetryFailed,
  onAnother,
  formatBytes,
  formatDuration
}: Props) {
  return (
    <div className="panel">
      <span className={`status-pill ${cancelled ? 'error' : 'complete'}`}>
        {cancelled ? 'Cancelled' : 'Complete'}
      </span>
      <h2 style={{ margin: '12px 0 4px', fontSize: '1.35rem' }}>
        {cancelled ? 'Conversion stopped' : 'Conversion complete'}
      </h2>

      <div className="stat-row">
        <span className="label">Total</span>
        <span className="value">{snap.total.toLocaleString()}</span>
      </div>
      <div className="stat-row">
        <span className="label">Converted</span>
        <span className="value">{snap.successful.toLocaleString()}</span>
      </div>
      <div className="stat-row">
        <span className="label">Skipped</span>
        <span className="value">{snap.skipped.toLocaleString()}</span>
      </div>
      <div className="stat-row">
        <span className="label">Failed</span>
        <span className="value">{snap.failed.toLocaleString()}</span>
      </div>
      <div className="stat-row">
        <span className="label">Original size</span>
        <span className="value">{formatBytes(snap.originalBytes)}</span>
      </div>
      <div className="stat-row">
        <span className="label">Output size</span>
        <span className="value">{formatBytes(snap.convertedBytes)}</span>
      </div>
      <div className="stat-row">
        <span className="label">Saved</span>
        <span className="value">
          {formatBytes(snap.savedBytes)} ({snap.percentSaved.toFixed(1)}%)
        </span>
      </div>
      <div className="stat-row">
        <span className="label">Duration</span>
        <span className="value">{formatDuration(snap.durationMs)}</span>
      </div>
      <div className="stat-row">
        <span className="label">Avg / image</span>
        <span className="value">{snap.avgMsPerImage.toFixed(0)} ms</span>
      </div>
      <div className="stat-row">
        <span className="label">Speed</span>
        <span className="value">{snap.imagesPerSecond.toFixed(1)} img/s</span>
      </div>

      {snap.outputRoot && <p className="path-line">Output: {snap.outputRoot}</p>}

      <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 20 }}>
        <button className="btn btn-primary" type="button" onClick={onOpenOutput}>
          Open Output Folder
        </button>
        {snap.failed > 0 && (
          <>
            <button className="btn" type="button" onClick={onViewFailed}>
              {showFailed ? 'Hide Failed' : 'View Failed Files'}
            </button>
            <button className="btn" type="button" onClick={onRetryFailed}>
              Retry Failed
            </button>
          </>
        )}
        <button className="btn btn-ghost" type="button" onClick={onAnother}>
          Convert Another Folder
        </button>
      </div>
      <LogPanel lines={snap.logs} />
    </div>
  )
}
