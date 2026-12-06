import { useCallback, useState, type DragEvent } from 'react'

interface Props {
  disabled?: boolean
  onSelectFolder: () => void
  onSelectFiles: () => void
  onDropPaths: (paths: string[]) => void
}

export function EmptyState({ disabled, onSelectFolder, onSelectFiles, onDropPaths }: Props) {
  const [active, setActive] = useState(false)

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setActive(true)
  }, [])

  const onDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault()
    setActive(false)
  }, [])

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault()
      setActive(false)
      if (disabled) return
      const files = Array.from(e.dataTransfer.files)
      const paths = files
        .map((f) => {
          try {
            return window.convertor.getPathForFile(f)
          } catch {
            return ''
          }
        })
        .filter(Boolean)
      if (paths.length) onDropPaths(paths)
    },
    [disabled, onDropPaths]
  )

  return (
    <div className="panel">
      <div
        className={`dropzone${active ? ' active' : ''}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <p style={{ fontSize: '1.1rem', color: 'var(--text)' }}>
          Select a folder containing your images
        </p>
        <p>or drag & drop a folder / files here</p>
        <div className="actions">
          <button
            className="btn btn-primary btn-large"
            type="button"
            disabled={disabled}
            onClick={onSelectFolder}
          >
            Select Folder
          </button>
          <button className="btn btn-ghost" type="button" disabled={disabled} onClick={onSelectFiles}>
            Select Images
          </button>
        </div>
      </div>
    </div>
  )
}
