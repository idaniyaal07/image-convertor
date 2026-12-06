import {
  ConversionSettings,
  INPUT_FILTERS,
  OUTPUT_FORMATS,
  formatSupportsLossless,
  formatSupportsQuality
} from '../../shared/formats'

interface Props {
  settings: ConversionSettings
  onChange: (s: ConversionSettings) => void
  disabled?: boolean
  compact?: boolean
}

const QUALITY_PRESETS = [100, 90, 85, 80, 75, 70]

export function SettingsPanel({ settings, onChange, disabled, compact }: Props) {
  const supportsQ = formatSupportsQuality(settings.outputFormat)
  const supportsL = formatSupportsLossless(settings.outputFormat)

  const patch = (partial: Partial<ConversionSettings>) =>
    onChange({ ...settings, ...partial })

  return (
    <div className="settings-grid" style={compact ? { marginTop: 20 } : undefined}>
      <div className="field">
        <label>Input filter</label>
        <select
          disabled={disabled}
          value={settings.inputFilter}
          onChange={(e) =>
            patch({ inputFilter: e.target.value as ConversionSettings['inputFilter'] })
          }
        >
          {INPUT_FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>Output format</label>
        <select
          disabled={disabled}
          value={settings.outputFormat}
          onChange={(e) =>
            patch({ outputFormat: e.target.value as ConversionSettings['outputFormat'] })
          }
        >
          {OUTPUT_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {supportsQ && (
        <div className="field">
          <label>Quality</label>
          <select
            disabled={disabled || settings.lossless}
            value={
              QUALITY_PRESETS.includes(settings.quality) ? String(settings.quality) : 'custom'
            }
            onChange={(e) => {
              if (e.target.value === 'custom') {
                patch({ quality: settings.quality })
              } else {
                patch({ quality: Number(e.target.value) })
              }
            }}
          >
            {QUALITY_PRESETS.map((q) => (
              <option key={q} value={q}>
                {q}%
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
          {!QUALITY_PRESETS.includes(settings.quality) && (
            <input
              type="number"
              min={1}
              max={100}
              disabled={disabled || settings.lossless}
              value={settings.quality}
              onChange={(e) => patch({ quality: Number(e.target.value) || 85 })}
              style={{ marginTop: 8 }}
            />
          )}
          {QUALITY_PRESETS.includes(settings.quality) && (
            <div className="hint">
              Or set custom:{' '}
              <input
                type="number"
                min={1}
                max={100}
                disabled={disabled || settings.lossless}
                value={settings.quality}
                onChange={(e) => patch({ quality: Number(e.target.value) || 85 })}
                style={{ width: 72, marginLeft: 6 }}
              />
            </div>
          )}
        </div>
      )}

      {supportsL && (
        <div className="field">
          <label>Lossless</label>
          <div className="checkbox-row">
            <input
              id="lossless"
              type="checkbox"
              disabled={disabled}
              checked={settings.lossless}
              onChange={(e) => patch({ lossless: e.target.checked })}
            />
            <label htmlFor="lossless" style={{ textTransform: 'none', letterSpacing: 0 }}>
              Lossless {settings.outputFormat.toUpperCase()}
            </label>
          </div>
        </div>
      )}

      <div className="field">
        <label>Output location</label>
        <select
          disabled={disabled}
          value={settings.outputMode}
          onChange={(e) =>
            patch({ outputMode: e.target.value as ConversionSettings['outputMode'] })
          }
        >
          <option value="sibling">New sibling folder (safe default)</option>
          <option value="alongside">Alongside originals</option>
          <option value="custom">Custom folder</option>
        </select>
        {settings.outputMode === 'custom' && (
          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
            <input
              type="text"
              readOnly
              value={settings.customOutputDir || ''}
              placeholder="Choose a folder…"
            />
            <button
              className="btn"
              type="button"
              disabled={disabled}
              onClick={async () => {
                const dir = await window.convertor.selectOutputFolder()
                if (dir) patch({ customOutputDir: dir })
              }}
            >
              Browse
            </button>
          </div>
        )}
        <p className="hint">Originals are never deleted or overwritten.</p>
      </div>

      <div className="field">
        <label>If output exists</label>
        <select
          disabled={disabled}
          value={settings.existingPolicy}
          onChange={(e) =>
            patch({
              existingPolicy: e.target.value as ConversionSettings['existingPolicy']
            })
          }
        >
          <option value="skip">Skip (default — safe resume)</option>
          <option value="replace">Replace</option>
          <option value="rename">Rename automatically</option>
        </select>
      </div>

      <div className="field">
        <label>Concurrency</label>
        <input
          type="number"
          min={1}
          max={8}
          disabled={disabled}
          value={settings.concurrency}
          onChange={(e) =>
            patch({ concurrency: Math.min(8, Math.max(1, Number(e.target.value) || 3)) })
          }
        />
        <p className="hint">2–4 recommended for large batches</p>
      </div>
    </div>
  )
}
