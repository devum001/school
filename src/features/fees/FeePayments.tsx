import GeneratedDocumentPreview from '../../components/shared/GeneratedDocumentPreview';
import { useLiveSchool } from '../live/schoolContext';
import { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, EmptyState, Modal, Panel, LoadingOverlay, PickerInput } from '../../components/ui/Primitives';
import CalendarDateInput from '../../components/ui/CalendarDateInput';
import { feeApi, type FeePayment } from '../../services/feeService';
import { useRemote } from '../live/useRemote';
import { money } from '../../lib/config';
import { formatCalendarDate, titleCase } from '../../lib/displayFormat';
import { downloadCsv } from '../../lib/download';

export type OpeningReceiptRecord = {
  id: string;
  accountId: string;
  yearName: string;
  amount: number;
  date: string;
  studentName: string;
  guardianName?: string;
  className?: string;
  sectionName?: string;
  outstanding?: number;
  admissionNumber: string;
};

export default function FeePayments({
  schoolId,
  schoolName,
  studentId = '',
  yearId = '',
  canReverse,
  canEdit = false,
  maxDate,
  changed,
  period,
  month,
  onPeriodChange,
  onMonthChange,
  openingRecords = [],
}: {
  schoolId: string;
  schoolName: string;
  studentId?: string;
  yearId?: string;
  canReverse: boolean;
  canEdit?: boolean;
  maxDate?: string;
  changed?: () => void;
  period?: 'year' | 'cycle';
  month?: string;
  onPeriodChange?: (period: 'year' | 'cycle') => void;
  onMonthChange?: (month: string) => void;
  openingRecords?: OpeningReceiptRecord[];
}) {
  const { profile } = useLiveSchool();
  const [after, setAfter] = useState(''),
    [history, setHistory] = useState<string[]>([]),
    [receipt, setReceipt] = useState<FeePayment | null>(null),
    [editing, setEditing] = useState<FeePayment | null>(null),
    [editAmount, setEditAmount] = useState(''),
    [editDate, setEditDate] = useState(''),
    [editMethod, setEditMethod] = useState('Cash'),
    [editReference, setEditReference] = useState(''),
    [reverse, setReverse] = useState<FeePayment | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const load = useCallback(
    (signal: AbortSignal) => feeApi.payments(schoolId, studentId, after, signal, yearId),
    [schoolId, studentId, after, yearId],
  );
  const state = useRemote(load);
  return (
    <>
      <Panel
        title={studentId ? 'Payments & receipts' : 'Fee transactions'}
        subtitle={
          studentId && openingRecords.length > 0
            ? 'Fee receipts for recorded collections and pre-paid opening setup amounts.'
            : 'Actual payments only. Opening paid balances are recorded in the student ledger.'
        }
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {onPeriodChange && (
              <label className="field" style={{ margin: 0 }}>
                <select
                  aria-label="Finance period"
                  value={period}
                  onChange={(e) => onPeriodChange(e.target.value as 'year' | 'cycle')}
                  style={{ height: '36px', padding: '4px 10px', fontSize: '13px' }}
                >
                  <option value="year">Academic Year</option>
                  <option value="cycle">Monthly Cycle</option>
                </select>
              </label>
            )}
            {period === 'cycle' && onMonthChange && (
              <label className="field" style={{ margin: 0 }}>
                <PickerInput
                  aria-label="Finance cycle month"
                  type="month"
                  value={month}
                  onChange={(e) => onMonthChange(e.target.value)}
                  style={{ height: '36px' }}
                />
              </label>
            )}
            <Button
              variant="secondary"
              disabled={!state.data?.items.length}
              onClick={() =>
                downloadCsv(
                  'fee-transactions-page.csv',
                  [
                    'Receipt',
                    'Student',
                    'Admission number',
                    'Date',
                    'Amount INR',
                    'Method',
                    'Reference',
                    'Status',
                  ],
                  (state.data?.items ?? []).map((p) => [
                    p.receipt,
                    p.studentName,
                    p.admissionNumber,
                    formatCalendarDate(p.date),
                    p.amount / 100,
                    p.method,
                    p.reference,
                    p.reversedAt ? 'Reversed' : 'Received',
                  ]),
                )
              }
            >
              <Download size={16} />
              Export this page
            </Button>
          </div>
        }
      >
        <LoadingOverlay loading={state.loading} label="Loading payments…">
          <div />
        </LoadingOverlay>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student / receipt</th>
                <th>Date</th>
                <th className="currency-cell">Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {state.data?.items.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {titleCase(p.studentName)}
                    <small>{p.receipt}</small>
                  </th>
                  <td>{formatCalendarDate(p.date)}</td>
                  <td className="currency-cell">{money(p.amount)}</td>
                  <td>{p.method}</td>
                  <td>
                    <span className={`fee-status ${p.reversedAt ? 'overdue' : 'paid'}`}>
                      {p.reversedAt ? 'Reversed' : 'Received'}
                    </span>
                  </td>
                  <td>
                    <div className="fee-inline">
                      <Button variant="secondary" onClick={() => setReceipt(p)}>
                        Receipt
                      </Button>
                      {canEdit && !p.reversedAt && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditing(p);
                            setEditAmount(String(p.amount / 100));
                            setEditDate(p.date);
                            setEditMethod(p.method);
                            setEditReference(p.reference || '');
                            setError('');
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {canReverse && !p.reversedAt && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setReverse(p);
                            setReason('');
                            setError('');
                          }}
                        >
                          Reverse
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {openingRecords.map((o) => (
                <tr key={`opening-${o.id}`}>
                  <th scope="row">
                    {titleCase(o.studentName)}
                    <small>OPENING-{o.yearName}</small>
                  </th>
                  <td>{o.date ? formatCalendarDate(o.date) : '—'}</td>
                  <td className="currency-cell">{money(o.amount)}</td>
                  <td>Pre-recorded / Paid</td>
                  <td>
                    <span className="fee-status paid">Recorded</span>
                  </td>
                  <td>
                    <div className="fee-inline">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setReceipt({
                            id: `opening-${o.id}`,
                            schoolId,
                            studentId,
                            studentName: o.studentName,
                            guardianName: o.guardianName,
                            className: o.className,
                            sectionName: o.sectionName,
                            outstanding: o.outstanding,
                            admissionNumber: o.admissionNumber,
                            receipt: `OPENING-${o.yearName}`,
                            amount: o.amount,
                            date: o.date,
                            method: 'Recorded at fee setup',
                            reference: 'Opening / Pre-paid amount',
                            reversalReason: '',
                            createdAt: `${o.date}T00:00:00.000Z`,
                            allocations: [
                              {
                                accountId: o.accountId,
                                installmentId: 'opening',
                                yearName: o.yearName,
                                amount: o.amount,
                              },
                            ],
                          })
                        }
                      >
                        Receipt
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!state.loading && !state.error && !state.data?.items.length && !openingRecords.length && (
          <EmptyState
            title="No payments yet"
            description="Collect a payment from Student Fees to issue a receipt."
          />
        )}
        <div className="pagination">
          <Button
            variant="secondary"
            disabled={!history.length}
            onClick={() => {
              setAfter(history.at(-1)!);
              setHistory((h) => h.slice(0, -1));
            }}
          >
            Previous
          </Button>
          <span>Page {history.length + 1}</span>
          <Button
            variant="secondary"
            disabled={!state.data?.nextCursor}
            onClick={() => {
              setHistory((h) => [...h, after]);
              setAfter(state.data!.nextCursor!);
            }}
          >
            Next
          </Button>
        </div>
        {state.error && (
          <p role="alert" className="form-error">
            {state.error}
          </p>
        )}
      </Panel>
      {receipt && (
        <Modal
          open
          title="Fee receipt"
          description={receipt.receipt}
          onClose={() => setReceipt(null)}
        >
          <GeneratedDocumentPreview
            data={{
              kind: 'Fee Receipt',
              number: receipt.receipt,
              schoolName,
              schoolLogo: profile?.school.logoDataUrl || undefined,
              recipientName: titleCase(receipt.studentName),
              date: receipt.date,
              createdAt: receipt.createdAt,
              template:
                profile?.school.documentTemplates?.feeReceipt ?? {
                  templateId: 'classic',
                  accent: profile?.school.accentColor || '#245e63',
                },
              amount: receipt.amount,
              amountLabel: receipt.reversedAt ? 'Reversed payment' : 'Amount received',
              fields: [
                { label: 'Student', value: titleCase(receipt.studentName) },
                ...(receipt.guardianName?.trim()
                  ? [{ label: 'Father name', value: titleCase(receipt.guardianName.trim()) }]
                  : []),
                ...(receipt.className?.trim()
                  ? [
                      receipt.sectionName?.trim()
                        ? {
                            label: 'Class / Section',
                            value: `${receipt.className.trim()} · ${receipt.sectionName.trim()}`,
                          }
                        : { label: 'Class', value: receipt.className.trim() },
                    ]
                  : []),
                { label: 'Admission number', value: receipt.admissionNumber },
                { label: 'Payment date', value: formatCalendarDate(receipt.date) },
                { label: 'Payment method', value: receipt.method },
                { label: 'Reference', value: receipt.reference || '—' },
                {
                  label: 'Allocated to',
                  value: receipt.allocations
                    .map((a) => `${a.yearName}: ${money(a.amount)}`)
                    .join('; '),
                },
                ...((receipt.outstanding ?? 0) > 0
                  ? [{ label: 'Outstanding amount', value: money(receipt.outstanding!) }]
                  : []),
                {
                  label: 'Status',
                  value: receipt.reversedAt ? `REVERSED: ${receipt.reversalReason}` : 'Received',
                },
              ],
            }}
          />
        </Modal>
      )}
      {editing && (
        <Modal
          open
          title="Edit fee receipt"
          description={`${editing.receipt} · ${titleCase(editing.studentName)}`}
          onClose={() => {
            if (!busy) setEditing(null);
          }}
        >
          <form
            className="fee-dialog"
            onSubmit={async (e) => {
              e.preventDefault();
              const paise = Math.round(Number(editAmount) * 100);
              if (!Number.isFinite(paise) || paise <= 0) {
                setError('Enter a valid amount greater than ₹0.');
                return;
              }
              setBusy(true);
              setError('');
              try {
                await feeApi.editPayment(schoolId, editing.id, {
                  amount: paise,
                  date: editDate,
                  method: editMethod,
                  reference: editReference.trim(),
                });
                setEditing(null);
                state.reload();
                changed?.();
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'Receipt changes could not be saved.',
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && (
              <LoadingOverlay loading={busy} local label="Saving receipt…">
                <div />
              </LoadingOverlay>
            )}
            <div className="fee-form-grid">
              <label className="field">
                Amount received (₹)
                <input
                  type="number"
                  min="1"
                  max="10000000"
                  step="0.01"
                  required
                  value={editAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setEditAmount(e.target.value)}
                />
              </label>
              <label className="field">
                Payment date
                <CalendarDateInput
                  required
                  max={maxDate}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </label>
              <label className="field">
                Payment method
                <select value={editMethod} onChange={(e) => setEditMethod(e.target.value)}>
                  {['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque'].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Reference
                <input
                  maxLength={120}
                  placeholder="e.g. UPI / Cheque / Txn ID"
                  value={editReference}
                  onChange={(e) => setEditReference(e.target.value)}
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <footer className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button disabled={busy}>{busy ? 'Saving…' : 'Save receipt'}</Button>
            </footer>
          </form>
        </Modal>
      )}
      {reverse && (
        <Modal
          open
          title="Reverse this payment?"
          description="The original receipt remains visible. Its allocations return to outstanding balances."
          onClose={() => {
            if (!busy) setReverse(null);
          }}
        >
          <form
            className="fee-dialog"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                await feeApi.reverse(schoolId, reverse.id, reason.trim());
                setReverse(null);
                state.reload();
                changed?.();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Reversal could not be confirmed.');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && (
              <LoadingOverlay loading={busy} local label="Reversing payment…">
                <div />
              </LoadingOverlay>
            )}
            <p>
              {titleCase(reverse.studentName)} · {money(reverse.amount)}
            </p>
            <label className="field">
              Note (optional)
              <textarea
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <Button disabled={busy}>{busy ? 'Reversing…' : 'Confirm reversal'}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
