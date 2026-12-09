import { useCallback, useState } from 'react';
import { Cloud, Download, HardDrive, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  LoadingOverlay,
  Modal,
  Panel,
} from '../../components/ui/Primitives';
import { displayTimestamp } from '../../lib/displayFormat';
import { platformError, platformService } from '../../services/platformService';
import { useRemote } from '../live/useRemote';

type BackupItem = Awaited<ReturnType<typeof platformService.backups>>['items'][number];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PlatformBackups() {
  const load = useCallback((signal: AbortSignal) => platformService.backups(signal), []);
  const state = useRemote(load);

  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<BackupItem | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [includeUploads, setIncludeUploads] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<BackupItem | null>(null);

  const handleRunBackup = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await platformService.runBackup();
      setNotice(`Backup created & verified on Cloudflare R2 (${formatBytes(res.snapshot.dbSizeBytes)}).`);
      state.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setRunning(false);
    }
  };

  const handleDownload = async (item: BackupItem, file: 'db' | 'uploads') => {
    setBusyId(`${item.id}:${file}`);
    setError('');
    try {
      const { url, filename } = await platformService.backupDownloadUrl(item.id, file);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setError(platformError(err));
    } finally {
      setBusyId('');
    }
  };

  const handleRestore = async () => {
    if (!restoreTarget || confirmText !== 'RESTORE') return;
    setBusyId(`restore:${restoreTarget.id}`);
    setError('');
    setNotice('');
    try {
      await platformService.restoreBackup(restoreTarget.id, confirmText, includeUploads);
      setNotice(`Database successfully restored from backup ${displayTimestamp(restoreTarget.createdAt)}.`);
      setRestoreTarget(null);
      setConfirmText('');
      state.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(`delete:${deleteTarget.id}`);
    setError('');
    try {
      await platformService.deleteBackup(deleteTarget.id);
      setDeleteTarget(null);
      state.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setBusyId('');
    }
  };

  const data = state.data;

  return (
    <LoadingOverlay
      loading={state.loading}
      size="xl"
      label="Loading Cloudflare R2 backups…"
      message="Reading backup snapshots from R2 storage…"
    >
      <div className="ledger-stack">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Cloud size={18} color={data?.configured ? '#15803d' : '#b45309'} />
              <strong style={{ fontSize: 14 }}>Cloudflare R2 Storage</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              {data?.configured ? (
                <>
                  Bucket: <strong>{data.bucket}</strong> ·{' '}
                  <Badge tone="green">Connected</Badge>
                </>
              ) : (
                <Badge tone="amber">Not configured</Badge>
              )}
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <HardDrive size={18} color="#0f172a" />
              <strong style={{ fontSize: 14 }}>7-Day Safe Rotation</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              Keeps latest <strong>{data?.retentionCount ?? 7}</strong> verified snapshots ({data?.schedule ?? 'Daily 2:00 AM IST'})
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <ShieldCheck size={18} color="#15803d" />
              <strong style={{ fontSize: 14 }}>Auto-Import Protection</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              Read-only daily dump. Restore runs <strong>only</strong> when triggered manually.
            </div>
          </div>
        </div>

        <Panel
          title="Cloudflare R2 Backups"
          subtitle="All verified database and branding asset snapshots stored in Cloudflare R2."
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={state.reload} disabled={state.loading || running}>
                <RefreshCw size={15} />
                Refresh
              </Button>
              <Button onClick={handleRunBackup} disabled={!data?.configured || running}>
                {running ? 'Creating & verifying…' : 'Take Backup Now'}
              </Button>
            </div>
          }
        >
          {notice && (
            <p className="panel-note" style={{ color: '#15803d', fontWeight: 600, marginBottom: 12 }}>
              {notice}
            </p>
          )}
          {(error || state.error) && (
            <p role="alert" className="form-error" style={{ marginBottom: 12 }}>
              {error || state.error}
            </p>
          )}

          {!data?.configured && !state.loading ? (
            <EmptyState
              title="Cloudflare R2 not configured"
              description="Add R2_BACKUP_ENDPOINT, R2_BACKUP_BUCKET, R2_BACKUP_ACCESS_KEY_ID, and R2_BACKUP_SECRET_ACCESS_KEY to the backend .env file."
            />
          ) : !data?.items.length && !state.loading ? (
            <EmptyState
              title="No R2 backups yet"
              description="Click 'Take Backup Now' to create and verify your first Cloudflare R2 snapshot."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date & Time (IST)</th>
                    <th>Type</th>
                    <th>DB Size</th>
                    <th>Uploads Size</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{displayTimestamp(item.createdAt)}</strong>
                        <small style={{ display: 'block', color: '#64748b' }}>
                          {item.databaseName} · {item.id}
                        </small>
                      </td>
                      <td>
                        <Badge tone={item.trigger === 'scheduled' ? 'blue' : 'neutral'}>
                          {item.trigger === 'scheduled' ? 'Auto Cron' : 'Manual'}
                        </Badge>
                      </td>
                      <td>{formatBytes(item.dbSizeBytes)}</td>
                      <td>{item.hasUploads ? formatBytes(item.uploadsSizeBytes) : '—'}</td>
                      <td>
                        <Badge tone="green">Verified ✓</Badge>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <Button
                            variant="secondary"
                            disabled={Boolean(busyId)}
                            onClick={() => handleDownload(item, 'db')}
                          >
                            <Download size={14} />
                            DB
                          </Button>
                          {item.hasUploads && (
                            <Button
                              variant="secondary"
                              disabled={Boolean(busyId)}
                              onClick={() => handleDownload(item, 'uploads')}
                            >
                              <Download size={14} />
                              Assets
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            disabled={Boolean(busyId)}
                            onClick={() => {
                              setRestoreTarget(item);
                              setConfirmText('');
                              setIncludeUploads(item.hasUploads);
                              setError('');
                            }}
                          >
                            <RotateCcw size={14} />
                            Restore
                          </Button>
                          <Button
                            variant="danger"
                            disabled={Boolean(busyId)}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {restoreTarget && (
          <Modal
            open
            title="Restore database from R2 backup"
            description={`Snapshot: ${displayTimestamp(restoreTarget.createdAt)} (${formatBytes(restoreTarget.dbSizeBytes)})`}
            onClose={() => {
              if (!busyId) setRestoreTarget(null);
            }}
          >
            <div className="live-content">
              <p className="panel-note" style={{ color: '#b42318', fontWeight: 600 }}>
                Warning: Restoring will overwrite the live MongoDB database ({restoreTarget.databaseName}) with data from this backup snapshot. Only proceed if live data was lost or corrupted.
              </p>
              {restoreTarget.hasUploads && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={includeUploads}
                    onChange={(e) => setIncludeUploads(e.target.checked)}
                  />
                  <span>Also restore branding upload files ({formatBytes(restoreTarget.uploadsSizeBytes)})</span>
                </label>
              )}
              <label className="field">
                <span>Type RESTORE to confirm</span>
                <input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="RESTORE"
                  autoComplete="off"
                />
              </label>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <div className="live-actions">
                <Button variant="secondary" disabled={Boolean(busyId)} onClick={() => setRestoreTarget(null)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  disabled={confirmText !== 'RESTORE' || Boolean(busyId)}
                  onClick={handleRestore}
                >
                  {busyId.startsWith('restore:') ? 'Restoring…' : 'Confirm Restore'}
                </Button>
              </div>
            </div>
          </Modal>
        )}

        {deleteTarget && (
          <Modal
            open
            title="Delete backup from R2"
            description={`Delete backup snapshot ${displayTimestamp(deleteTarget.createdAt)}?`}
            onClose={() => {
              if (!busyId) setDeleteTarget(null);
            }}
          >
            <div className="live-content">
              <div className="live-actions">
                <Button variant="secondary" disabled={Boolean(busyId)} onClick={() => setDeleteTarget(null)}>
                  Cancel
                </Button>
                <Button variant="danger" disabled={Boolean(busyId)} onClick={handleDelete}>
                  {busyId.startsWith('delete:') ? 'Deleting…' : 'Delete Backup'}
                </Button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </LoadingOverlay>
  );
}
