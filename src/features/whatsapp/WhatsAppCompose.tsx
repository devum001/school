import { useCallback, useState } from 'react';
import { Check, ChevronRight, MessageCircle } from 'lucide-react';
import { Badge, Button, LoadingOverlay, Panel } from '../../components/ui/Primitives';
import { apiService } from '../../services/apiService';
import { orderedClasses, orderedSections, sectionLabel } from '../../lib/schoolLabels';
import { useRemote } from '../live/useRemote';
import {
  META_MANAGER,
  previewTemplate,
  templateVariables,
  type Page,
  type WhatsAppDashboard,
  type WhatsAppRecipient,
  type WhatsAppTemplate,
} from './types';

interface Preview {
  count: number;
  skipped: number;
  previewHash: string;
  samples: { name: string; phone: string }[];
}
export default function WhatsAppCompose({
  schoolId,
  dashboard,
  permissions,
  onSent,
}: {
  schoolId: string;
  dashboard: WhatsAppDashboard;
  permissions: readonly string[];
  onSent: () => void;
}) {
  const connected = dashboard.connection?.status === 'connected';
  return connected ? (
    <ComposeForm
      schoolId={schoolId}
      dashboard={dashboard}
      permissions={permissions}
      onSent={onSent}
    />
  ) : (
    <Panel title="Connect WhatsApp first">
      <p className="wa-pad">
        Open Account & billing to connect the school’s number and complete payment setup.
      </p>
    </Panel>
  );
}
function ComposeForm({
  schoolId,
  dashboard,
  permissions,
  onSent,
}: {
  schoolId: string;
  dashboard: WhatsAppDashboard;
  permissions: readonly string[];
  onSent: () => void;
}) {
  const root = `/schools/${schoolId}/whatsapp`;
  const [step, setStep] = useState(1),
    [audience, setAudience] = useState(
      permissions.includes('students.view') ? 'parents' : 'teachers',
    );
  const [classId, setClassId] = useState(''),
    [sectionId, setSectionId] = useState(''),
    [after, setAfter] = useState('');
  const [selected, setSelected] = useState<string[]>([]),
    [allMatching, setAllMatching] = useState(false);
  const [templateId, setTemplateId] = useState(''),
    [values, setValues] = useState<string[]>([]),
    [consent, setConsent] = useState(false);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<Preview>();
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const loadTemplates = useCallback(
    (signal: AbortSignal) =>
      apiService.request<WhatsAppTemplate[]>(`${root}/templates`, { signal }),
    [root],
  );
  const templates = useRemote(loadTemplates);
  const loadRecipients = useCallback(
    (signal: AbortSignal) =>
      apiService.request<Page<WhatsAppRecipient>>(
        `${root}/recipients?${new URLSearchParams({ audience, classId, sectionId, after })}`,
        { signal },
      ),
    [root, audience, classId, sectionId, after],
  );
  const recipients = useRemote(loadRecipients);
  const chosen = templates.data?.find((template) => template.id === templateId);
  const clearScope = () => {
    setSelected([]);
    setAllMatching(false);
    setAfter('');
    setPreview(undefined);
  };
  const input = () => ({
    requestKey,
    templateId,
    audience,
    classId,
    sectionId,
    recipientIds: selected,
    allMatching,
    consent,
    values,
    previewHash: preview?.previewHash,
  });
  const review = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await apiService.request<Preview>(`${root}/preview`, {
        method: 'POST',
        body: input(),
      });
      setPreview(result);
      setStep(3);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to prepare preview.');
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await apiService.request(`${root}/messages`, { method: 'POST', body: input() });
      onSent();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to queue messages.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="wa-compose">
      <ol className="wa-stepper" aria-label="Message steps">
        {['Recipients', 'Message', 'Review & send'].map((label, index) => (
          <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>
            <span>{step > index + 1 ? <Check size={15} /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <LoadingOverlay
        loading={busy}
        label={step === 3 ? 'Queueing messages…' : 'Preparing preview…'}
      >
        {step === 1 && (
          <Panel
            title="Who should receive this message?"
            subtitle="Select a class or specific people. Only contacts with valid phone numbers can be sent messages."
          >
            <div className="wa-form">
              <div className="wa-filters">
                <label className="field">
                  Send to
                  <select
                    value={audience}
                    onChange={(e) => {
                      setAudience(e.target.value);
                      setClassId('');
                      setSectionId('');
                      clearScope();
                    }}
                  >
                    {permissions.includes('students.view') && (
                      <option value="parents">Parents / guardians</option>
                    )}
                    {permissions.includes('staff.view') && (
                      <>
                        <option value="teachers">Teachers</option>
                        <option value="staff">All staff</option>
                      </>
                    )}
                  </select>
                </label>
                {audience === 'parents' && (
                  <>
                    <label className="field">
                      Class
                      <select
                        value={classId}
                        onChange={(e) => {
                          setClassId(e.target.value);
                          setSectionId('');
                          clearScope();
                        }}
                      >
                        <option value="">All classes</option>
                        {orderedClasses(dashboard.classes).map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Section
                      <select
                        value={sectionId}
                        disabled={!classId}
                        onChange={(e) => {
                          setSectionId(e.target.value);
                          clearScope();
                        }}
                      >
                        <option value="">Whole class</option>
                        {orderedSections(
                          dashboard.sections.filter((row) => row.classId === classId),
                        ).map((row) => (
                          <option key={row.id} value={row.id}>
                            {sectionLabel(row.name)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </div>
              <label className="wa-checkbox">
                <input
                  type="checkbox"
                  checked={allMatching}
                  onChange={(e) => {
                    setAllMatching(e.target.checked);
                    setSelected([]);
                  }}
                />
                Select all matching recipients, including other pages (up to 1,000 per batch)
              </label>
              <LoadingOverlay loading={recipients.loading} label="Loading recipients…">
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Select</th>
                        <th>{audience === 'parents' ? 'Student' : 'Staff member'}</th>
                        <th>WhatsApp contact</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recipients.data?.items.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.name}`}
                              disabled={!row.phone || allMatching}
                              checked={!!row.phone && (allMatching || selected.includes(row.id))}
                              onChange={(e) =>
                                setSelected(
                                  e.target.checked
                                    ? [...selected, row.id]
                                    : selected.filter((id) => id !== row.id),
                                )
                              }
                            />
                          </td>
                          <td>
                            <strong>{row.name}</strong>
                            <small className="wa-cell-note">
                              {audience === 'parents' ? row.personName : ''}
                            </small>
                          </td>
                          <td>
                            {row.phone ? (
                              `+${row.phone}`
                            ) : (
                              <Badge tone="amber">Missing / invalid phone</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {recipients.data?.items.length === 0 && (
                    <p className="wa-pad">No recipients match these filters.</p>
                  )}
                </div>
              </LoadingOverlay>
              <div className="wa-actions">
                {after && (
                  <Button variant="secondary" onClick={() => setAfter('')}>
                    First page
                  </Button>
                )}
                {recipients.data?.nextCursor && (
                  <Button
                    variant="secondary"
                    onClick={() => setAfter(recipients.data!.nextCursor!)}
                  >
                    Next page
                  </Button>
                )}
                <span>
                  {allMatching ? 'All matching contacts selected' : `${selected.length} selected`}
                </span>
              </div>
              <div className="wa-footer">
                <Button
                  disabled={
                    (!allMatching && !selected.length) || recipients.loading || !!recipients.error
                  }
                  onClick={() => {
                    setError('');
                    setStep(2);
                  }}
                >
                  Choose message
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          </Panel>
        )}
        {step === 2 && (
          <Panel
            title="Choose an approved template"
            subtitle="Meta-approved templates let your school start a conversation with parents."
          >
            <div className="wa-compose-grid">
              <div className="wa-form">
                <label className="field">
                  Message template
                  <select
                    value={templateId}
                    onChange={(e) => {
                      setTemplateId(e.target.value);
                      setValues(
                        templateVariables(templates.data?.find((t) => t.id === e.target.value)).map(
                          () => '',
                        ),
                      );
                    }}
                  >
                    <option value="">Select a template</option>
                    {templates.data?.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name} · {template.language} · {template.category}
                      </option>
                    ))}
                  </select>
                </label>
                {!templates.loading && !templates.error && !templates.data?.length && (
                  <p>
                    No supported approved templates yet.{' '}
                    <a href={META_MANAGER} target="_blank" rel="noopener noreferrer">
                      Manage templates in Meta
                    </a>
                    . Text templates with numbered body fields are supported; media, buttons and
                    named fields need additional support.
                  </p>
                )}
                {templateVariables(chosen).map((variable, index) => (
                  <label className="field" key={variable}>
                    Message field {variable}
                    <input
                      maxLength={500}
                      value={values[index] || ''}
                      onChange={(e) =>
                        setValues((previous) =>
                          previous.map((value, i) => (i === index ? e.target.value : value)),
                        )
                      }
                    />
                    <small>
                      Use {'{name}'} for the recipient’s name, or enter the message detail.
                    </small>
                  </label>
                ))}
                <label className="wa-checkbox">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  I confirm these recipients agreed to receive this type of WhatsApp message from
                  our school.
                </label>
                <div className="wa-actions">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button
                    disabled={!chosen || !consent || values.some((value) => !value.trim()) || busy}
                    onClick={() => void review()}
                  >
                    Review recipients & message
                  </Button>
                </div>
              </div>
              <div className="wa-preview">
                <div className="wa-preview-heading">
                  <MessageCircle size={20} />
                  {dashboard.connection?.name || 'Your school'}
                </div>
                {chosen?.components
                  .filter((part) => part.type === 'HEADER')
                  .map((part, index) => (
                    <strong key={index}>{part.text}</strong>
                  ))}
                <p>
                  {previewTemplate(chosen, values) || 'Choose a template to preview your message.'}
                </p>
                {chosen?.components
                  .filter((part) => part.type === 'FOOTER')
                  .map((part, index) => (
                    <small key={index}>{part.text}</small>
                  ))}
                <small>Preview · actual names are filled for each recipient</small>
              </div>
            </div>
          </Panel>
        )}
        {step === 3 && preview && (
          <Panel
            title="Review before sending"
            subtitle="This sends real WhatsApp messages and may incur charges from Meta."
          >
            <div className="wa-form">
              <div className="wa-review-count">
                <strong>{preview.count}</strong>
                <span>messages ready to queue</span>
              </div>
              <p>
                {chosen?.name} · {chosen?.language} · {chosen?.category}
              </p>
              {preview.skipped > 0 && (
                <p>{preview.skipped} missing or invalid contacts will be skipped.</p>
              )}
              <div className="wa-preview">
                <p>{previewTemplate(chosen, values, preview.samples[0]?.name)}</p>
              </div>
              <p>
                Recipients include {preview.samples.map((row) => row.name).join(', ')}
                {preview.count > preview.samples.length ? '…' : ''}.
              </p>
              <p>
                Meta bills this school directly. Sending starts in the background; track accepted,
                delivered and read updates in Delivery history. Read confirmations may not be
                available for every recipient.
              </p>
              <div className="wa-actions">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setStep(2);
                    setRequestKey(crypto.randomUUID());
                  }}
                >
                  Back to message
                </Button>
                <Button disabled={busy} onClick={() => void send()}>
                  Send {preview.count} messages
                </Button>
              </div>
            </div>
          </Panel>
        )}
      </LoadingOverlay>
      {(error || recipients.error || templates.error) && (
        <div role="alert" className="form-error">
          {error || recipients.error || templates.error}
          <p>
            If a send timed out, retry this same submission or check Delivery history before
            starting another batch.
          </p>
        </div>
      )}
    </div>
  );
}
