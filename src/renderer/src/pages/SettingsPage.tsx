import { useCallback, useEffect, useState } from 'react'
import { ArchiveRestore, DatabaseBackup, RefreshCw, ShieldCheck } from 'lucide-react'
import type { ApiResult, BackupResult, BackupStatus } from '../../../shared/api'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}
function formatBytes(bytes: number | null): string {
  if (bytes === null) return '—'
  if (bytes < 1024) return `${bytes} bytes`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function SettingsPage(): React.JSX.Element {
  const [status, setStatus] = useState<BackupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    try {
      setStatus(value(await window.restaurant.backup.status()))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backup status could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    const handle = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(handle)
  }, [load])
  async function create(): Promise<void> {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result: BackupResult = value(await window.restaurant.backup.create())
      if (!result.cancelled) {
        setNotice(`Backup created at ${result.path} · ${formatBytes(result.sizeBytes ?? null)}`)
        await load()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backup could not be created.')
    } finally {
      setBusy(false)
    }
  }
  async function restore(): Promise<void> {
    if (
      !window.confirm(
        'Restore replaces the current restaurant database with the selected backup. A pre-restore safety backup is created automatically, then the app restarts. Continue?'
      )
    )
      return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = value(await window.restaurant.backup.restore())
      if (!result.cancelled) setNotice(`Backup restored. Safety copy: ${result.path}. Restarting…`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restore could not be completed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="phase-page settings-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            ADMINISTRATION <span className="eyebrow-dot" /> PHASE 06
          </div>
          <h1>Settings</h1>
          <p>Manage local database safety and recovery.</p>
        </div>
        <span className="phase-status success">
          <i />
          Admin only
        </span>
      </div>
      {error && (
        <div className="phase-error" role="alert">
          {error}
          <button onClick={() => void load()}>Retry</button>
        </div>
      )}
      {notice && (
        <div className="pos-notice" role="status">
          {notice}
        </div>
      )}
      <section className="phase-panel backup-panel">
        <div className="phase-panel-head">
          <div>
            <h2>
              <DatabaseBackup size={16} /> Database backups
            </h2>
            <p>
              The SQLite backup API captures a consistent database snapshot while the app is open.
            </p>
          </div>
          <button className="quiet-button" disabled={loading || busy} onClick={() => void load()}>
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>
        <div className="backup-status-grid">
          <div>
            <span>LATEST LOCAL BACKUP</span>
            <strong>
              {loading
                ? 'Loading…'
                : status?.latestCreatedAt
                  ? new Date(status.latestCreatedAt).toLocaleString()
                  : 'No backup yet'}
            </strong>
            <small>
              {status?.latestPath ?? 'Automatic copies are stored in the app data folder.'}
            </small>
          </div>
          <div>
            <span>BACKUP SIZE</span>
            <strong>{formatBytes(status?.latestSizeBytes ?? null)}</strong>
            <small>
              Backup location remains on this computer unless you choose another folder.
            </small>
          </div>
          <div>
            <span>LAST DAILY BACKUP</span>
            <strong>{status?.automaticBackupDate ?? 'Pending first daily snapshot'}</strong>
            <small>Automatic daily copies · keep the latest seven</small>
          </div>
        </div>
        <div className="backup-actions">
          <button className="primary-button" disabled={busy} onClick={() => void create()}>
            <DatabaseBackup size={15} />
            {busy ? 'Working…' : 'Backup now'}
          </button>
          <button
            className="quiet-button danger-button"
            disabled={busy}
            onClick={() => void restore()}
          >
            <ArchiveRestore size={15} />
            Restore from backup
          </button>
        </div>
        <div className="backup-safety-note">
          <ShieldCheck size={15} />
          <span>
            Restore validates the backup, creates a pre-restore safety copy, applies any missing
            database migrations, and restarts the app. Store a manual backup on another drive for
            protection from device failure.
          </span>
        </div>
      </section>
    </div>
  )
}
