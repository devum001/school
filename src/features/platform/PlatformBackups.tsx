import { useCallback, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Cloud,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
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

type SchoolSummary = Awaited<ReturnType<typeof platformService.schoolBackups>>['schools'][number];
type SchoolSnapshot = Awaited<ReturnType<typeof platformService.schoolBackupDetail>>['items'][number];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PlatformBackups() {
  const [selectedSchool, setSelectedSchool] = useState<SchoolSummary | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [runningSchoolId, setRunningSchoolId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSchools = useCallback((signal: AbortSignal) => platformService.schoolBackups(signal), []);
  const schoolsState = useRemote(loadSchools);

  const handleRunAll = async () => {
    setRunningAll(true);
    setError('');
    setNotice('');
    try {
      const res = await platformService.runAllSchoolBackups();
      setNotice(`Verified backups created for ${res.schoolsCount} school(s) and full cluster.`);
      schoolsState.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunSchool = async (school: SchoolSummary) => {
    setRunningSchoolId(school.schoolId);
    setError('');
    setNotice('');
    try {
      const res = await platformService.runSchoolBackup(school.schoolId);
      setNotice(`Verified backup saved for ${school.schoolName} (${formatBytes(res.snapshot.dbSizeBytes)}).`);
      schoolsState.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setRunningSchoolId('');
    }
  };

  if (selectedSchool) {
    return (
      <SchoolBackupDetailView
        school={selectedSchool}
        onBack={() => {
          setSelectedSchool(null);
          schoolsState.reload();
        }}
      />
    );
  }

  const data = schoolsState.data;

  return (
    <LoadingOverlay
      loading={schoolsState.loading}
      size="xl"
      label="Loading Cloudflare R2 backups…"
      message="Reading school backup summaries from Cloudflare R2…"
    >
      <div className="ledger-stack">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Cloud size={18} color={data?.configured ? '#15803d' : '#b45309'} />
              <strong style={{ fontSize: 14 }}>Cloudflare R2 Storage</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              {data?.configured ? (
                <>
                  Bucket: <strong>{data.bucket}</strong> · <Badge tone="green">Connected</Badge>
                </>
              ) : (
                <Badge tone="amber">Not configured</Badge>
              )}
            </div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <HardDrive size={18} color="#0f172a" />
              <strong style={{ fontSize: 14 }}>7-Day School Rotation</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              Keeps latest <strong>{data?.retentionCount ?? 7}</strong> snapshots per school ({data?.schedule ?? 'Daily 2:00 AM IST'})
            </div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <ShieldCheck size={18} color="#15803d" />
              <strong style={{ fontSize: 14 }}>Isolated School Restore</strong>
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              Read-only daily backup. Restore affects <strong>only</strong> the chosen school.
            </div>
          </div>
        </div>

        <Panel
          title="Schools · Cloudflare R2 Backups"
          subtitle="Click any school name to view its 7-day backups, download snapshots, or restore."
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={schoolsState.reload} disabled={schoolsState.loading || runningAll}>
                <RefreshCw size={15} />
                Refresh
              </Button>
              <Button onClick={handleRunAll} disabled={!data?.configured || runningAll}>
                {runningAll ? 'Backing up all schools…' : 'Backup All Schools Now'}
              </Button>
            </div>
          }
        >
          {notice && (
            <p className="panel-note" style={{ color: '#15803d', fontWeight: 600, marginBottom: 12 }}>
              {notice}
            </p>
          )}
          {(error || schoolsState.error) && (
            <p role="alert" className="form-error" style={{ marginBottom: 12 }}>
              {error || schoolsState.error}
            </p>
          )}

          {!data?.schools.length && !schoolsState.loading ? (
            <EmptyState title="No schools found" description="Create a school to enable backups." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Status</th>
                    <th>Latest Backup (IST)</th>
                    <th>Saved Days</th>
                    <th>Latest Size</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.schools ?? []).map((school) => (
                    <tr key={school.schoolId}>
                      <td>
                        <button
                          type="button"
                          onClick={() => setSelectedSchool(school)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            textAlign: 'left',
                            cursor: 'pointer',
                            color: '#173b42',
                            fontWeight: 700,
                            fontSize: 14,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span>{school.schoolName}</span>
                          <ChevronRight size={15} />
                        </button>
                        <small style={{ display: 'block', color: '#64748b' }}>
                          {school.schoolCode ? `${school.schoolCode} · ` : ''}{school.slug}
                        </small>
                      </td>
                      <td>
                        <Badge tone={school.status === 'active' ? 'green' : 'amber'}>
                          {school.status}
                        </Badge>
                      </td>
                      <td>{school.latestBackupAt ? displayTimestamp(school.latestBackupAt) : 'Not backed up yet'}</td>
                      <td>
                        <Badge tone={school.backupsCount > 0 ? 'blue' : 'neutral'}>
                          {school.backupsCount} / {data?.retentionCount ?? 7}
                        </Badge>
                      </td>
                      <td>
                        {school.latestBackupAt
                          ? `${formatBytes(school.latestDbSizeBytes)}${school.latestUploadsSizeBytes ? ` + ${formatBytes(school.latestUploadsSizeBytes)}` : ''}`
                          : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Button variant="secondary" onClick={() => setSelectedSchool(school)}>
                            View 7-Day Backups
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={!data?.configured || Boolean(runningSchoolId) || runningAll}
                            onClick={() => handleRunSchool(school)}
                          >
                            {runningSchoolId === school.schoolId ? 'Backing up…' : 'Backup Now'}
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
      </div>
    </LoadingOverlay>
  );
}

function SchoolBackupDetailView({
  school,
  onBack,
}: {
  school: SchoolSummary;
  onBack: () => void;
}) {
  const load = useCallback(
    (signal: AbortSignal) => platformService.schoolBackupDetail(school.schoolId, signal),
    [school.schoolId],
  );
  const state = useRemote(load);

  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<SchoolSnapshot | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [includeUploads, setIncludeUploads] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<SchoolSnapshot | null>(null);

  const handleRunBackup = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await platformService.runSchoolBackup(school.schoolId);
      setNotice(`Backup created & verified on R2 (${formatBytes(res.snapshot.dbSizeBytes)}).`);
      state.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setRunning(false);
    }
  };

  const handleDownload = async (item: SchoolSnapshot, file: 'db' | 'uploads') => {
    setBusyId(`${item.id}:${file}`);
    setError('');
    try {
      const { url, filename } = await platformService.schoolBackupDownloadUrl(
        school.schoolId,
        item.id,
        file,
      );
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
      await platformService.restoreSchoolBackup(
        school.schoolId,
        restoreTarget.id,
        confirmText,
        includeUploads,
      );
      setNotice(`${school.schoolName} successfully restored from ${displayTimestamp(restoreTarget.createdAt)}.`);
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
      await platformService.deleteSchoolBackup(school.schoolId, deleteTarget.id);
      setDeleteTarget(null);
      state.reload();
    } catch (err) {
      setError(platformError(err));
    } finally {
      setBusyId('');
    }
  };

  const items = state.data?.items ?? [];

  return (
    <LoadingOverlay
      loading={state.loading}
      size="xl"
      label={`Loading backups for ${school.schoolName}…`}
      message="Fetching 7-day backup history from Cloudflare R2…"
    >
      <div className="ledger-stack">
        <Panel
          title={`${school.schoolName} · 7-Day Backups`}
          subtitle={`${items.length} verified snapshot(s) in Cloudflare R2 · Restoring affects only this school.`}
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={onBack}>
                <ArrowLeft size={15} />
                All Schools
              </Button>
              <Button variant="secondary" onClick={state.reload} disabled={state.loading || running}>
                <RefreshCw size={15} />
                Refresh
              </Button>
              <Button onClick={handleRunBackup} disabled={running}>
                {running ? 'Creating & verifying…' : 'Backup This School Now'}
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

          {!items.length && !state.loading ? (
            <EmptyState
              title="No backups yet for this school"
              description="Click 'Backup This School Now' to save and verify today's snapshot on Cloudflare R2."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date & Time (IST)</th>
                    <th>Type</th>
                    <th>School Data</th>
                    <th>Branding Assets</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{displayTimestamp(item.createdAt)}</strong>
                        <small style={{ display: 'block', color: '#64748b' }}>
                          {item.documentsCount.toLocaleString('en-IN')} records · {item.collectionsCount} collections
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
                            Data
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
            title={`Restore ${school.schoolName}`}
            description={`Snapshot: ${displayTimestamp(restoreTarget.createdAt)} (${restoreTarget.documentsCount} records)`}
            onClose={() => {
              if (!busyId) setRestoreTarget(null);
            }}
          >
            <div className="live-content">
              <p className="panel-note" style={{ color: '#b42318', fontWeight: 600 }}>
                Warning: This will overwrite all live data for <strong>{school.schoolName}</strong> with this snapshot. Other schools will not be affected.
              </p>
              {restoreTarget.hasUploads && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={includeUploads}
                    onChange={(e) => setIncludeUploads(e.target.checked)}
                  />
                  <span>Also restore branding assets ({formatBytes(restoreTarget.uploadsSizeBytes)})</span>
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
            title="Delete school backup"
            description={`Delete snapshot ${displayTimestamp(deleteTarget.createdAt)} for ${school.schoolName}?`}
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
