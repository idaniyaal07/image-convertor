import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ConversionSettings,
  DEFAULT_SETTINGS,
  ProgressSnapshot,
  emptyProgress
} from '../shared/formats'
import { EmptyState } from './components/EmptyState'
import { SettingsPanel } from './components/SettingsPanel'
import { ProgressView } from './components/ProgressView'
import { CompleteView } from './components/CompleteView'
import { FailedList } from './components/FailedList'
import { LogPanel } from './components/LogPanel'
import { formatBytes, formatDuration } from './utils'

type UiPhase =
  | 'empty'
  | 'scanning'
  | 'ready'
  | 'noImages'
  | 'converting'
  | 'paused'
  | 'complete'
  | 'cancelled'
  | 'error'

export default function App() {
  const [settings, setSettings] = useState<ConversionSettings>(DEFAULT_SETTINGS)
  const [snap, setSnap] = useState<ProgressSnapshot>(emptyProgress())
  const [scanFound, setScanFound] = useState(0)
  const [showFailed, setShowFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.convertor.getDefaults().then(setSettings)
    const off = window.convertor.onProgress(setSnap)
    const offScan = window.convertor.onScanProgress(({ found }) => setScanFound(found))
    return () => {
      off()
      offScan()
    }
  }, [])

  const phase: UiPhase = useMemo(() => {
    if (snap.phase === 'scanning') return 'scanning'
    if (snap.phase === 'ready') return 'ready'
    if (snap.phase === 'converting') return 'converting'
    if (snap.phase === 'paused') return 'paused'
    if (snap.phase === 'complete') return 'complete'
    if (snap.phase === 'cancelled') return 'cancelled'
    if (snap.phase === 'error') return 'error'
    return 'empty'
  }, [snap.phase])

  const runScanFolder = useCallback(
    async (folder: string) => {
      setBusy(true)
      setScanFound(0)
      setShowFailed(false)
      setSnap({ ...emptyProgress(), phase: 'scanning', sourceRoot: folder })
      try {
        const result = await window.convertor.scanFolder(folder, settings)
        if (result.empty) {
          setSnap({ ...result.snapshot, phase: 'idle' })
          setBusy(false)
          // use local flag via snap.total === 0 after scan
          setSnap((s) => ({ ...s, errorMessage: 'NO_IMAGES' }))
          return
        }
        setSnap(result.snapshot)
      } catch (err) {
        setSnap({
          ...emptyProgress(),
          phase: 'error',
          errorMessage: err instanceof Error ? err.message : String(err)
        })
      } finally {
        setBusy(false)
      }
    },
    [settings]
  )

  const runScanPaths = useCallback(
    async (paths: string[]) => {
      setBusy(true)
      setScanFound(0)
      setShowFailed(false)
      setSnap({ ...emptyProgress(), phase: 'scanning' })
      try {
        const result = await window.convertor.scanPaths(paths, settings)
        if (result.empty) {
          setSnap({ ...result.snapshot, phase: 'idle', errorMessage: 'NO_IMAGES' })
          return
        }
        setSnap(result.snapshot)
      } catch (err) {
        setSnap({
          ...emptyProgress(),
          phase: 'error',
          errorMessage: err instanceof Error ? err.message : String(err)
        })
      } finally {
        setBusy(false)
      }
    },
    [settings]
  )

  const onSelectFolder = async () => {
    const folder = await window.convertor.selectFolder()
    if (folder) await runScanFolder(folder)
  }

  const onSelectFiles = async () => {
    const files = await window.convertor.selectFiles()
    if (files?.length) await runScanPaths(files)
  }

  const onDropPaths = async (paths: string[]) => {
    if (!paths.length) return
    await runScanPaths(paths)
  }

  const onStart = async () => {
    setBusy(true)
    try {
      const result = await window.convertor.start(settings)
      setSnap(result)
    } finally {
      setBusy(false)
    }
  }

  const onReset = () => {
    setShowFailed(false)
    setSnap(emptyProgress())
  }

  const noImages = snap.errorMessage === 'NO_IMAGES'

  return (
    <div className="app">
      <h1 className="brand">Image Convertor</h1>
      <p className="subtitle">
        Local batch converter — any format to any format. Originals stay untouched.
      </p>

      {(phase === 'empty' || noImages) && phase !== 'scanning' && (
        <>
          {noImages && (
            <div className="panel" style={{ marginBottom: 16 }}>
              <p style={{ margin: 0 }}>
                No matching images found. Try a different folder or widen the input filter.
              </p>
              <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
                <button className="btn" type="button" onClick={onReset}>
                  Try again
                </button>
              </div>
            </div>
          )}
          <EmptyState
            disabled={busy}
            onSelectFolder={onSelectFolder}
            onSelectFiles={onSelectFiles}
            onDropPaths={onDropPaths}
          />
          <div className="panel" style={{ marginTop: 16 }}>
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              disabled={busy}
            />
            <p className="meta-note">
              Orientation is corrected from EXIF. ICC color profiles are kept when present.
              Camera EXIF tags are not preserved. Files never leave this computer.
            </p>
          </div>
        </>
      )}

      {phase === 'scanning' && (
        <div className="panel">
          <span className="status-pill converting">Scanning</span>
          <p className="big-number">{scanFound.toLocaleString()}</p>
          <p className="muted">images found so far…</p>
          {snap.sourceRoot && <p className="path-line">{snap.sourceRoot}</p>}
        </div>
      )}

      {phase === 'ready' && (
        <div className="panel">
          <span className="status-pill">Ready</span>
          <p className="big-number">{snap.total.toLocaleString()}</p>
          <p className="muted">images ready to convert</p>
          {snap.alreadyConverted > 0 && (
            <p className="muted" style={{ marginTop: 8 }}>
              Already converted: {snap.alreadyConverted.toLocaleString()} · Remaining with skip:{' '}
              {(snap.total - snap.alreadyConverted).toLocaleString()}
            </p>
          )}
          <div className="stat-row" style={{ marginTop: 16 }}>
            <span className="label">Output</span>
            <span className="value" style={{ fontWeight: 500, fontSize: '0.85rem' }}>
              {snap.outputRoot}
            </span>
          </div>
          <SettingsPanel
            settings={settings}
            onChange={setSettings}
            disabled={busy}
            compact
          />
          <p className="muted" style={{ fontSize: '0.85rem' }}>
            Quality and output options apply when you start. To change the input
            filter, choose the folder again.
          </p>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <button
              className="btn btn-primary btn-large"
              type="button"
              disabled={busy}
              onClick={onStart}
            >
              {snap.alreadyConverted > 0 && settings.existingPolicy === 'skip'
                ? 'Continue Conversion'
                : 'Start Conversion'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={onReset}>
              Choose different source
            </button>
          </div>
          <LogPanel lines={snap.logs} />
        </div>
      )}

      {(phase === 'converting' || phase === 'paused') && (
        <ProgressView
          snap={snap}
          paused={phase === 'paused'}
          onPause={() => void window.convertor.pause()}
          onResume={() => void window.convertor.resume()}
          onCancel={() => void window.convertor.cancel()}
        />
      )}

      {(phase === 'complete' || phase === 'cancelled') && (
        <>
          <CompleteView
            snap={snap}
            cancelled={phase === 'cancelled'}
            onOpenOutput={() =>
              snap.outputRoot && void window.convertor.openPath(snap.outputRoot)
            }
            onViewFailed={() => setShowFailed((v) => !v)}
            onRetryFailed={async () => {
              setBusy(true)
              try {
                setSnap(await window.convertor.retryFailed(settings))
              } finally {
                setBusy(false)
              }
            }}
            onAnother={onReset}
            formatBytes={formatBytes}
            formatDuration={formatDuration}
            showFailed={showFailed}
          />
          {showFailed && <FailedList files={snap.failedFiles} />}
        </>
      )}

      {phase === 'error' && snap.errorMessage && snap.errorMessage !== 'NO_IMAGES' && (
        <div className="panel">
          <span className="status-pill error">Error</span>
          <p style={{ marginTop: 12 }}>{snap.errorMessage}</p>
          <div className="actions" style={{ justifyContent: 'flex-start' }}>
            <button className="btn btn-primary" type="button" onClick={onReset}>
              Start over
            </button>
          </div>
          <LogPanel lines={snap.logs} />
        </div>
      )}
    </div>
  )
}
