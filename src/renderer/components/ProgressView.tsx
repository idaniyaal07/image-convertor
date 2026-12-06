import type { ProgressSnapshot } from '../../shared/formats'
import { formatBytes } from '../utils'
import { LogPanel } from './LogPanel'

interface Props {
  snap: ProgressSnapshot
  paused: boolean
  onPause: () => void
  onResume: () => void
  onCancel: () => void
}

export function ProgressView({ snap, paused, onPause, onResume, onCancel }: Props) {
  return (
    <div className="panel">
      <span className={`status-pill ${paused ? '' : 'converting'}`}>
        {paused ? 'Paused' : 'Converting'}
      </span>
      <p className="big-number">
        {snap.processed.toLocaleString()} / {snap.total.toLocaleString()}
      </p>
      <p className="muted">{snap.percent.toFixed(1)}%</p>
      <div className="progress-bar" aria-valuenow={snap.percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${Math.min(100, snap.percent)}%` }} />
      </div>
      <div className="stat-row">
        <span className="label">Successful</span>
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
        <span className="label">Speed</span>
        <span className="value">{snap.imagesPerSecond.toFixed(1)} img/s</span>
      </div>
      <div className="stat-row">
        <span className="label">Written</span>
        <span className="value">{formatBytes(snap.convertedBytes)}</span>
      </div>
      <p className="current-file">Current: {snap.currentFile || '—'}</p>
      <div className="actions" style={{ justifyContent: 'flex-start' }}>
        {paused ? (
          <button className="btn btn-primary" type="button" onClick={onResume}>
            Resume
          </button>
        ) : (
          <button className="btn" type="button" onClick={onPause}>
            Pause
          </button>
        )}
        <button className="btn btn-danger" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <LogPanel lines={snap.logs} />
    </div>
  )
}
