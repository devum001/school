import {
  Button,
  Panel,
} from '../../components/ui/Primitives';
import { Link } from 'react-router-dom';
import {
  payrollStatus,
  rupees,
  type HrPayroll,
  type HrWorkspace as Workspace,
} from '../../services/hrService';

interface TeacherSalaryViewProps {
  data: Workspace;
  month: string;
  onMonthChange: (month: string) => void;
  onViewPayslip: (item: HrPayroll) => void;
  can: (perm: string) => boolean;
  onSalarySetup?: () => void;
}

function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const cleanDate = isoDate.slice(0, 10);
  const parts = cleanDate.split('-');
  if (parts.length < 3) return isoDate;
  const [year, m, d] = parts;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(m) - 1;
  const monthName = monthNames[monthIdx] || m;
  return `${d.padStart(2, '0')} ${monthName} ${year}`;
}

export default function TeacherSalaryView({
  data,
  month,
  onMonthChange,
  onViewPayslip,
  can,
  onSalarySetup,
}: TeacherSalaryViewProps) {
  const person = data.staff[0];
  const emp = data.employment?.find((e) => e.staffId === person?.id) ?? data.employment?.[0];
  const sal = emp?.salaries?.filter((s) => s.effectiveMonth <= month)?.at(-1) ?? emp?.salaries?.slice(-1)[0];
  const basic = sal?.basic ?? 0;
  const allowance = sal?.allowance ?? 0;
  const bonus = sal?.bonus ?? 0;
  const deduction = sal?.deduction ?? 0;
  const totalGross = basic + allowance + bonus;

  const policy = emp?.policies?.filter((p) => p.effectiveMonth <= month)?.at(-1) ?? emp?.policies?.slice(-1)[0];
  const attendanceMode = policy?.attendanceMode ?? emp?.attendanceMode ?? (person?.teaching ? 'punch' : 'manual');
  const attendanceModeLabel =
    attendanceMode === 'punch'
      ? 'Teacher Punch (GPS)'
      : attendanceMode === 'manual'
      ? 'Admin Attendance'
      : 'No Attendance Required';

  const payrollItems = data.payroll.filter((p) => !person || p.staffId === person.id);

  return (
    <div className="ledger-stack teacher-salary-view" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Staff Salary Structure Panel */}
      <Panel
        title="Staff Salary Structure"
        subtitle={`Configured monthly salary and salary components for ${person?.name ?? 'Teacher'}`}
        action={
          can('payroll.manage') && onSalarySetup ? (
            <Button variant="secondary" onClick={onSalarySetup}>
              Edit salary setup
            </Button>
          ) : null
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '14px',
            marginBottom: '16px',
          }}
        >
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Monthly Salary
            </div>
            <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '6px' }}>
              {rupees(totalGross)}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              ₹{(totalGross / 100).toLocaleString('en-IN')} / month
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Basic Salary
            </div>
            <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '6px' }}>
              {rupees(basic)}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              Base compensation
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Allowances
            </div>
            <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '6px' }}>
              {rupees(allowance)}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              Monthly allowances
            </div>
          </div>

          {bonus > 0 && (
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Bonus
              </div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '6px' }}>
                {rupees(bonus)}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                Monthly bonus
              </div>
            </div>
          )}

          {deduction > 0 && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Standard Deduction
              </div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#b91c1c', marginTop: '6px' }}>
                -{rupees(deduction)}
              </div>
              <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '4px' }}>
                Monthly deduction
              </div>
            </div>
          )}

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Attendance Policy
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginTop: '8px' }}>
              {attendanceModeLabel}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              {sal?.effectiveMonth ? `Effective: ${sal.effectiveMonth}` : 'Current session'}
            </div>
          </div>

          {Boolean(emp?.openingPaidLeaves) && (
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Opening Paid Leaves
              </div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#15803d', marginTop: '6px' }}>
                {emp?.openingPaidLeaves} {(emp?.openingPaidLeaves ?? 0) === 1 ? 'day' : 'days'}
              </div>
              <div style={{ fontSize: '12px', color: '#166534', marginTop: '4px' }}>
                Brought forward from previous
              </div>
            </div>
          )}
        </div>

        {totalGross === 0 && (
          <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', padding: '12px 16px', color: '#b45309', fontSize: '13px' }}>
            ⚠️ Salary has not been configured for this staff member yet. Click &quot;Edit salary setup&quot; to enter basic salary and allowances.
          </div>
        )}
      </Panel>

      {/* 2. Monthly Payroll & Disbursals Panel */}
      <Panel
        title="Salary & payments (Monthly Payroll Breakdown)"
        action={
          <div className="teacher-salary-actions">
            <label className="teacher-salary-month">
              <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted, #64748b)', whiteSpace: 'nowrap' }}>
                Salary month
              </span>
              <input
                type="month"
                value={month}
                style={{
                  height: '34px',
                  padding: '4px 10px',
                  fontSize: '13px',
                  fontWeight: 600,
                  borderRadius: '6px',
                  border: '1px solid var(--border, #d3ddda)',
                  background: 'var(--surface-panel, #fff)',
                  color: '#1e293b',
                  cursor: 'pointer',
                }}
                onChange={(e) => {
                  if (e.target.value) onMonthChange(e.target.value);
                }}
              />
            </label>
            {can('payroll.manage') && onSalarySetup && (
              <Button onClick={onSalarySetup}>Salary setup</Button>
            )}
          </div>
        }
      >
        <div style={{ marginBottom: '16px' }}>
          <div className="table-wrap teacher-salary-records">
            <table role="table" aria-label="Salary payment statements">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Date</th>
                  <th role="columnheader" scope="col">Net salary</th>
                  <th role="columnheader" scope="col">Payment status</th>
                  <th role="columnheader" scope="col">Statement</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {payrollItems.map((p) => {
                  const matchingPayments = (data.payments || []).filter(
                    (pmt) =>
                      pmt.payrollId === p.id ||
                      (pmt.staffId === p.staffId && pmt.date.startsWith(p.month)),
                  );
                  const status = payrollStatus(p, data);
                  let dateDisplay: string;
                  if (matchingPayments.length > 0) {
                    const sorted = [...matchingPayments].sort((a, b) => a.date.localeCompare(b.date));
                    const dates = Array.from(new Set(sorted.map((pmt) => formatDisplayDate(pmt.date))));
                    dateDisplay = dates.join(', ');
                  } else if (status === 'Paid' && p.dueDate) {
                    dateDisplay = formatDisplayDate(p.dueDate);
                  } else if (p.net === 0) {
                    dateDisplay = '—';
                  } else if (p.dueDate) {
                    dateDisplay = `Due ${formatDisplayDate(p.dueDate)}`;
                  } else {
                    dateDisplay = p.month;
                  }

                  return (
                    <tr key={p.id} role="row">
                      <td role="cell" className="teacher-salary-date">
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{dateDisplay}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>Salary month: {p.month}</div>
                      </td>
                      <td role="cell">
                        <span className="teacher-salary-mobile-label" aria-hidden="true">Net salary</span>
                        {rupees(p.net)}
                      </td>
                      <td role="cell">
                        <span className="teacher-salary-mobile-label" aria-hidden="true">Payment status</span>
                        {status}
                      </td>
                      <td role="cell" className="teacher-salary-statement">
                        <Button variant="ghost" onClick={() => onViewPayslip(p)}>
                          View statement
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!payrollItems.length && (
              <div style={{ padding: '16px 0' }}>
                <p className="panel-note" style={{ margin: 0 }}>
                  Payroll has not been prepared for {month} yet.
                </p>
              </div>
            )}
          </div>
        </div>
        {can('payroll.view') && (
          <Link
            className="button secondary"
            to={`/fees?tab=Salary+Expenses&staff=${person?.id}&month=${month}`}
          >
            Open salary processing
          </Link>
        )}
      </Panel>
    </div>
  );
}
