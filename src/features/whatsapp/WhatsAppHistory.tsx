import { useCallback, useState } from 'react';
import { Badge, Button, LoadingOverlay, Panel } from '../../components/ui/Primitives';
import { apiService } from '../../services/apiService';
import { useRemote } from '../live/useRemote';
import { statusLabel, statusTone, type Page, type WhatsAppLog } from './types';

export default function WhatsAppHistory({ schoolId }: { schoolId: string }) {
  const [after, setAfter] = useState('');
  const load = useCallback(
    (signal: AbortSignal) =>
      apiService.request<Page<WhatsAppLog>>(
        `/schools/${schoolId}/whatsapp/messages?after=${after}`,
        { signal },
      ),
    [schoolId, after],
  );
  const remote = useRemote(load);
  return (
    <Panel
      title="Delivery history"
      subtitle="Real WhatsApp delivery updates for this school. Refresh to see new receipts."
      action={
        <Button variant="secondary" onClick={remote.reload}>
          Refresh delivery
        </Button>
      }
    >
      <LoadingOverlay loading={remote.loading} label="Loading delivery history…">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Template</th>
                <th>Status</th>
                <th>Submitted</th>
              </tr>
            </thead>
            <tbody>
              {remote.data?.items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.name}</strong>
                    <small className="wa-cell-note">+{row.phone}</small>
                  </td>
                  <td>{row.template}</td>
                  <td>
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                    {row.failure && (
                      <small className="wa-cell-note wa-failure">{row.failure}</small>
                    )}
                  </td>
                  <td>
                    {new Intl.DateTimeFormat('en-GB', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(row.createdAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {remote.data?.items.length === 0 && (
            <p className="wa-pad">
              No messages yet. Your first batch will appear here as soon as it is queued.
            </p>
          )}
        </div>
      </LoadingOverlay>
      <div className="wa-pad wa-actions">
        {after && (
          <Button variant="secondary" onClick={() => setAfter('')}>
            Newest messages
          </Button>
        )}
        {remote.data?.nextCursor && (
          <Button variant="secondary" onClick={() => setAfter(remote.data!.nextCursor!)}>
            Older messages
          </Button>
        )}
      </div>
      {remote.error && (
        <p className="form-error" role="alert">
          {remote.error}
        </p>
      )}
    </Panel>
  );
}
