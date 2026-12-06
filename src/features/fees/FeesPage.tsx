import SectionNavigation from '../../components/shared/SectionNavigation';
import { feeProgress } from '../../lib/feeProgress';
import InstallmentSchedule from './InstallmentSchedule';
import FeeProgressSummary from './FeeProgressSummary';
import './fee-progress.css';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSchool } from '../../app/useSchool';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  PageHeading,
  Panel,
  Modal,
  SearchInput,
  StatCard,
  AppIcon,
} from '../../components/ui/Primitives';
import { ClassFilters } from '../../components/shared/ClassFilters';
import { loadClassFilter, saveClassFilter } from '../../lib/filterPersistence';
import { feeSummary, roster } from '../../lib/selectors';
import { displayDate, money, shortMoney } from '../../lib/config';
import { downloadCsv } from '../../lib/download';
import PaymentDialog from './PaymentDialog';
import StudentReceiptsDialog from './StudentReceiptsDialog';
export default function FeesPage({ embedded = false }: { embedded?: boolean }) {
  const state = useSchool();
  const [urlParams, setUrlParams] = useSearchParams();
  const persisted = loadClassFilter('demo-fees', state.school.id, state.academicYear.id);
  const initialClass = urlParams.has('class')
    ? (urlParams.get('class') ?? '')
    : (persisted?.classId ?? '');
  const validClass = state.classes.some((c) => c.id === initialClass) ? initialClass : '';
  const [query, setQuery] = useState('');
  const [classId, setClass] = useState(validClass);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState('');
  const [viewingPlan, setViewingPlan] = useState('');
  const [viewingReceipts, setViewingReceipts] = useState('');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState(urlParams.get('feesView') === 'history' ? 'history' : 'balances');
  const currentFeesReturn = (() => {
    const rp = new URLSearchParams(urlParams);
    if (classId) rp.set('class', classId);
    else rp.delete('class');
    return rp.toString() ? `/fees?${rp.toString()}` : '/fees';
  })();
  const total = feeSummary(state);
  const rows = roster(state, true)
    .map((r) => ({ ...r, fees: feeProgress(state, r.enrollment.id) }))
    .filter(
      (r) =>
        (!classId || r.enrollment.classId === classId) &&
        `${r.student.name} ${r.student.admissionNumber}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (!status || (status === 'paid' ? r.fees.outstanding === 0 : r.fees.outstanding > 0)),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 10));
  const current = Math.min(page, pages);
  const payments = state.payments
    .filter((p) => rows.some((r) => r.enrollment.id === p.enrollmentId))
    .slice()
    .reverse();
  const exportBalances = () =>
    downloadCsv(
      'school-fee-balances.csv',
      ['Student', 'Admission', 'Obligation INR', 'Paid INR', 'Outstanding INR'],
      rows.map((row) => [
        row.student.name,
        row.student.admissionNumber,
        row.fees.total / 100,
        row.fees.paid / 100,
        row.fees.outstanding / 100,
      ]),
    );
  return (
    <>
      {!embedded && (
        <PageHeading
          title="Student Fees"
          actions={
            <Button variant="secondary" onClick={exportBalances}>
              <AppIcon name="download" size={16} />
              Export balances
            </Button>
          }
        />
      )}
      <div className="stats-grid three finance-summary">
        <StatCard
          label="Annual fee obligations"
          detail={null}
          value={shortMoney(total.total)}
          icon={<AppIcon name="receipt" size={48} />}
        />
        <StatCard
          label="Total collected"
          value={shortMoney(total.paid)}
          detail={`${total.payments.length} payment records`}
          icon={<AppIcon name="wallet" size={48} />}
          tone="green"
        />
        <StatCard
          label="Outstanding balance"
          value={shortMoney(total.outstanding)}
          detail="Includes future installments"
          icon={<AppIcon name="finance-balance" size={48} />}
          tone="amber"
        />
      </div>
      <SectionNavigation
        label="Student fee views"
        items={[
          { id: 'balances', label: 'Student balances' },
          { id: 'history', label: 'Payment history' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Panel>
        <div className="toolbar student-fees-toolbar">
          {embedded && (
            <Button variant="secondary" onClick={exportBalances}>
              <AppIcon name="download" size={16} />
              Export balances
            </Button>
          )}
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
            placeholder="Search student or admission number…"
          />
          <ClassFilters
            classId={classId}
            onClassChange={(v) => {
              setClass(v);
              saveClassFilter('demo-fees', state.school.id, state.academicYear.id, {
                classId: v,
                sectionId: '',
              });
              setUrlParams(
                (previous) => {
                  const next = new URLSearchParams(previous);
                  if (v) next.set('class', v);
                  else next.delete('class');
                  return next;
                },
                { replace: true },
              );
              setPage(1);
            }}
          />
          <select
            aria-label="Payment status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All payment statuses</option>
            <option value="outstanding">Has outstanding balance</option>
            <option value="paid">Fully paid</option>
          </select>
        </div>
        {tab === 'balances' ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th className="currency-cell">Total fee</th>
                    <th>Installments</th>
                    <th className="currency-cell">Paid</th>
                    <th className="currency-cell">Remaining amount</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((current - 1) * 10, current * 10).map((r) => (
                    <tr key={r.enrollment.id}>
                      <td>
                        <Link
                          className="person"
                          to={`/students/${r.student.id}?${new URLSearchParams({ tab: 'fees', returnTo: currentFeesReturn })}`}
                        >
                          <Avatar name={r.student.name} />
                          <span>
                            <strong>{r.student.name}</strong>
                            <small>{r.student.admissionNumber}</small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        {r.className} · {r.sectionName}
                      </td>
                      <td className="currency-cell">{money(r.fees.total)}</td>
                      <td className="fee-progress-cell">
                        <strong>
                          {!r.fees.count
                            ? 'Not configured'
                            : r.fees.kind === 'One Time'
                              ? 'One Time'
                              : `${r.fees.count} total`}
                        </strong>
                        {r.fees.count > 0 && r.fees.kind !== 'One Time' && (
                          <span>
                            {r.fees.completed} paid · {r.fees.remaining} remaining
                            {r.fees.partial ? ` (${r.fees.partial} part paid)` : ''}
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          aria-label={`View installments for ${r.student.name}`}
                          onClick={() => setViewingPlan(r.enrollment.id)}
                        >
                          View details
                        </Button>
                      </td>
                      <td className="currency-cell">{money(r.fees.paid)}</td>
                      <td className="currency-cell">
                        <strong>{money(r.fees.outstanding)}</strong>
                      </td>
                      <td>
                        <Badge tone={r.fees.outstanding ? 'amber' : 'green'}>
                          {!r.fees.count
                            ? 'Not configured'
                            : !r.fees.outstanding
                              ? 'Fully paid'
                              : r.fees.paid
                                ? 'Part paid'
                                : 'Pending'}
                        </Badge>
                      </td>
                      <td>
                        <div className="fee-row-actions">
                          <Button
                            variant="ghost"
                            disabled={!r.fees.outstanding}
                            onClick={() => setSelected(r.enrollment.id)}
                          >
                            Record payment <ArrowUpRight size={14} />
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={!r.fees.payments.length}
                            aria-label={`View receipts for ${r.student.name}`}
                            onClick={() => setViewingReceipts(r.enrollment.id)}
                          >
                            View receipts
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && <EmptyState />}
            <div className="pagination">
              <span>{rows.length} matching students</span>
              <div>
                <Button
                  variant="secondary"
                  aria-label="Previous fee page"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft size={15} />
                </Button>
                <span>
                  Page {current} of {pages}
                </span>
                <Button
                  variant="secondary"
                  aria-label="Next fee page"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight size={15} />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="table-wrap history-table">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Student</th>
                    <th>Date</th>
                    <th>Method</th>
                    <th className="currency-cell">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const row = rows.find((r) => r.enrollment.id === p.enrollmentId);
                    return (
                      <tr key={p.id}>
                        <td className="mono">{p.reference}</td>
                        <td>
                          <Link to={`/students/${row?.student.id}?tab=fees`}>
                            {row?.student.name}
                          </Link>
                        </td>
                        <td>{displayDate(p.date)}</td>
                        <td>{p.method}</td>
                        <td className="currency-cell">{money(p.amount)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!payments.length && <EmptyState title="No matching payments" />}
          </>
        )}
      </Panel>
      {viewingPlan && (
        <Modal
          open
          wide
          title="Fee installments"
          description={rows.find((r) => r.enrollment.id === viewingPlan)?.student.name ?? ''}
          onClose={() => setViewingPlan('')}
        >
          <FeeProgressSummary enrollmentId={viewingPlan} />
          <InstallmentSchedule
            enrollmentId={viewingPlan}
            onRecordPayment={() => {
              setSelected(viewingPlan);
              setViewingPlan('');
            }}
          />
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setViewingPlan('')}>
              Close
            </Button>
          </div>
        </Modal>
      )}
      {viewingReceipts && (
        <StudentReceiptsDialog
          enrollmentId={viewingReceipts}
          onClose={() => setViewingReceipts('')}
        />
      )}
      {selected && <PaymentDialog enrollmentId={selected} onClose={() => setSelected('')} />}
    </>
  );
}
