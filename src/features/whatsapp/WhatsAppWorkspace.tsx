import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import SectionNavigation from '../../components/shared/SectionNavigation';
import {
  Badge,
  Button,
  LoadingOverlay,
  Modal,
  PageHeading,
  Panel,
  StatCard,
} from '../../components/ui/Primitives';
import { apiService } from '../../services/apiService';
import { useLiveSchool } from '../live/schoolContext';
import { useRemote } from '../live/useRemote';
import WhatsAppConnect from './WhatsAppConnect';
import WhatsAppCompose from './WhatsAppCompose';
import WhatsAppHistory from './WhatsAppHistory';
import { META_MANAGER, statusLabel, statusTone, type WhatsAppDashboard } from './types';
import './whatsapp.css';

export default function WhatsAppWorkspace({ settingsMode = false }: { settingsMode?: boolean }) {
  const { schoolId, access } = useLiveSchool();
  const canView = access.permissions.includes('whatsapp.view');
  return canView ? (
    <WhatsAppContent
      key={schoolId}
      schoolId={schoolId}
      permissions={access.permissions}
      settingsMode={settingsMode}
    />
  ) : (
    <Panel title="WhatsApp">
      <p className="wa-pad">Ask your school administrator for WhatsApp access.</p>
    </Panel>
  );
}
function WhatsAppContent({
  schoolId,
  permissions,
  settingsMode,
}: {
  schoolId: string;
  permissions: readonly string[];
  settingsMode: boolean;
}) {
  const load = useCallback(
    (signal: AbortSignal) =>
      apiService.request<WhatsAppDashboard>(`/schools/${schoolId}/whatsapp`, { signal }),
    [schoolId],
  );
  const remote = useRemote(load);
  const [tab, setTab] = useState('account'),
    [connecting, setConnecting] = useState(false),
    [disconnecting, setDisconnecting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const canManage = permissions.includes('whatsapp.manage'),
    canSend = permissions.includes('whatsapp.send');
  const data = remote.data;
  const disconnect = async () => {
    setBusy(true);
    setError('');
    try {
      await apiService.request(`/schools/${schoolId}/whatsapp/connection`, { method: 'DELETE' });
      setDisconnecting(false);
      remote.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to disconnect.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wa-workspace">
      {!settingsMode && (
        <PageHeading
          title="School WhatsApp"
          description="Your school’s number. Your messages. Clear delivery tracking."
          actions={
            <Link className="button secondary" to="/notifications">
              All notifications
            </Link>
          }
        />
      )}
      <SectionNavigation
        label="WhatsApp"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'account', label: 'Account & billing', icon: 'settings' },
          ...(canSend ? [{ id: 'send', label: 'Send messages', icon: 'send' as const }] : []),
          { id: 'history', label: 'Delivery history', icon: 'inbox' },
        ]}
      />
      <LoadingOverlay loading={remote.loading} label="Loading WhatsApp…">
        {data && (
          <>
            {tab === 'account' && (
              <>
                <Panel
                  className="wa-account"
                  title="School connection"
                  subtitle="Keep school communication separate from your personal WhatsApp."
                  action={
                    <Button variant="secondary" onClick={remote.reload}>
                      <RefreshCw size={15} />
                      Refresh
                    </Button>
                  }
                >
                  <div className="wa-account-body">
                    <span className="wa-brand">
                      <MessageCircle size={30} />
                    </span>
                    <div>
                      <h3>{data.connection?.name || 'Connect your school number'}</h3>
                      <p>
                        {data.connection?.phone ||
                          'Parents will receive messages from this number.'}
                      </p>
                      <Badge tone={statusTone(data.connection?.status || '')}>
                        {data.connection ? statusLabel(data.connection.status) : 'Not connected'}
                      </Badge>
                    </div>
                    {canManage && (
                      <div className="wa-actions">
                        <Button disabled={!data.config.enabled} onClick={() => setConnecting(true)}>
                          {data.connection ? 'Reconnect with Meta' : 'Connect WhatsApp'}
                        </Button>
                        {data.connection?.status === 'connected' && (
                          <Button variant="ghost" onClick={() => setDisconnecting(true)}>
                            Disconnect
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  {!data.config.enabled && (
                    <div className="wa-notice">
                      <ShieldCheck size={19} />
                      <p>
                        WhatsApp is awaiting platform setup. Your administrator needs to configure
                        the Meta integration before schools can connect. No messages will be sent
                        yet.
                      </p>
                    </div>
                  )}
                </Panel>
                <div className="wa-stats">
                  <StatCard
                    label="Submitted this month"
                    value={Object.values(data.usage.counts).reduce((a, b) => a + b, 0)}
                    detail="Messages queued through this portal · UTC month"
                  />
                  <StatCard
                    label="Delivered"
                    value={(data.usage.counts.delivered || 0) + (data.usage.counts.read || 0)}
                    detail="Confirmed by WhatsApp, including read messages"
                  />
                  <StatCard
                    label="Needs attention"
                    value={(data.usage.counts.failed || 0) + (data.usage.counts.unknown || 0)}
                    detail="Failed or delivery uncertain"
                  />
                </div>
                <Panel
                  title="Payments & balance"
                  subtitle="Each school pays Meta directly for its own usage."
                >
                  <div className="wa-billing">
                    <div>
                      <span className="wa-eyebrow">Billing provider</span>
                      <h3>Meta · Pay for usage</h3>
                      <p>
                        Add a payment method, top up if prepaid is available, and view the school’s
                        balance and invoices in Meta.
                      </p>
                      <p className="muted">
                        A live wallet balance is not available in this portal. Message counts are
                        activity, not your bill; rates depend on message category and recipient
                        country.
                      </p>
                    </div>
                    <a
                      href={META_MANAGER}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button secondary"
                    >
                      Manage payments & balance
                      <ExternalLink size={16} />
                    </a>
                  </div>
                </Panel>
                <Panel title="Ready to send?">
                  <div className="wa-pad">
                    <ol className="wa-steps">
                      <li>Connect the school’s number and complete payment setup in Meta.</li>
                      <li>Create message templates in WhatsApp Manager and wait for approval.</li>
                      <li>
                        Choose a template, select parents or staff who agreed to WhatsApp messages,
                        then review and send.
                      </li>
                    </ol>
                    <div className="wa-actions">
                      <a
                        className="button secondary"
                        href={META_MANAGER}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Manage templates
                        <ExternalLink size={15} />
                      </a>
                      {canSend && (
                        <Button
                          disabled={data.connection?.status !== 'connected'}
                          onClick={() => setTab('send')}
                        >
                          Compose a message
                        </Button>
                      )}
                    </div>
                  </div>
                </Panel>
              </>
            )}
            {tab === 'send' && (
              <WhatsAppCompose
                schoolId={schoolId}
                dashboard={data}
                permissions={permissions}
                onSent={() => {
                  setTab('history');
                  remote.reload();
                }}
              />
            )}
            {tab === 'history' && <WhatsAppHistory schoolId={schoolId} />}
          </>
        )}
      </LoadingOverlay>
      {remote.error && (
        <div className="form-error" role="alert">
          {remote.error}
          <Button variant="ghost" onClick={remote.reload}>
            Retry
          </Button>
        </div>
      )}
      {connecting && data && (
        <WhatsAppConnect
          schoolId={schoolId}
          config={data.config}
          onClose={() => setConnecting(false)}
          onConnected={() => {
            setConnecting(false);
            remote.reload();
          }}
        />
      )}
      {disconnecting && (
        <Modal
          open
          title="Disconnect school WhatsApp?"
          description="Queued messages will be cancelled. Messages already being sent may still arrive. Delivery history will be kept. Remove the app’s access in Meta too if you want to revoke its authorization."
          onClose={() => {
            if (!busy) setDisconnecting(false);
          }}
        >
          <div className="modal-actions">
            <Button variant="secondary" disabled={busy} onClick={() => setDisconnecting(false)}>
              Keep connected
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void disconnect()}>
              {busy ? 'Disconnecting…' : 'Disconnect'}
            </Button>
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
