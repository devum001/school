import { useEffect, useState } from 'react';
import { Button, LoadingOverlay, Modal } from '../../components/ui/Primitives';
import { apiService } from '../../services/apiService';
import { launchMetaSignup, loadMetaSdk } from './metaSignup';
import type { WhatsAppDashboard } from './types';

export default function WhatsAppConnect({
  schoolId,
  config,
  onClose,
  onConnected,
}: {
  schoolId: string;
  config: WhatsAppDashboard['config'];
  onClose: () => void;
  onConnected: () => void;
}) {
  const [attempt, setAttempt] = useState<{ attemptId: string; nonce: string }>();
  const [pin, setPin] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([
      loadMetaSdk(config),
      apiService.request<{ attemptId: string; nonce: string }>(
        `/schools/${schoolId}/whatsapp/signup`,
        { method: 'POST' },
      ),
    ])
      .then(([, result]) => {
        if (active) setAttempt(result);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Unable to prepare connection.');
      });
    return () => {
      active = false;
    };
  }, [schoolId, config, retry]);
  const connect = async () => {
    if (!attempt || !config.configId) return;
    setBusy(true);
    setError('');
    try {
      const result = await launchMetaSignup(config.configId);
      await apiService.request(`/schools/${schoolId}/whatsapp/connect`, {
        method: 'POST',
        body: { ...attempt, ...result, pin },
      });
      setPin('');
      onConnected();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Connection failed.');
      setAttempt(undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title="Connect your school’s WhatsApp"
      description="The number and account belong to your school."
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <LoadingOverlay loading={busy} label="Connecting with Meta…">
        <div className="wa-form">
          <ol className="wa-steps">
            <li>Sign in to Meta as an administrator of your school’s business.</li>
            <li>Select or create the school account and verify its phone number.</li>
            <li>Add a payment method in Meta, then return here to send messages.</li>
          </ol>
          <p>
            This connects a Cloud API number. Moving a number already used in the WhatsApp Business
            app needs a separate migration or coexistence setup; contact your platform administrator
            first.
          </p>
          <label className="field">
            Six-digit registration PIN
            <input
              type="password"
              autoComplete="new-password"
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]{6}"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <small>
            Choose and keep this PIN for the school’s WhatsApp two-step verification. It is not your
            phone verification code.
          </small>
          <div className="modal-actions">
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!attempt || busy || pin.length !== 6} onClick={() => void connect()}>
              Continue with Meta
            </Button>
          </div>
          {!attempt && !error && <p role="status">Preparing secure connection…</p>}
          {error && (
            <div role="alert" className="form-error">
              {error}
              <Button
                variant="ghost"
                onClick={() => {
                  setError('');
                  setRetry((value) => value + 1);
                }}
              >
                Prepare again
              </Button>
            </div>
          )}
        </div>
      </LoadingOverlay>
    </Modal>
  );
}
