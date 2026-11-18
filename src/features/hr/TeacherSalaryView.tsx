import { useMemo } from 'react';
import {
  Badge,
  Button,
} from '../../components/ui/Primitives';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  CheckCircle2,
  Clock,
  History,
} from 'lucide-react';
import {
  payrollPaid,
  rupees,
  type HrPayroll,
  type HrWorkspace as Workspace,
} from '../../services/hrService';
import { getStaffAttendanceSummary } from './PaySalaryDialog';
import { formatCalendarDate } from '../../lib/displayFormat';

interface TeacherSalaryViewProps {
  data: Workspace;
  month: string;
  onMonthChange: (month: string) => void;
  onViewPayslip: (item: HrPayroll) => void;
}

function formatDueDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length < 3) return isoDate;
  const [year, m, d] = parts;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(m) - 1;
  const monthName = monthNames[monthIdx] || m;
  return `${d} ${monthName} ${year}`;
}

export default function TeacherSalaryView({
  data,
  month,
  onMonthChange,
  onViewPayslip,
}: TeacherSalaryViewProps) {
  const myStaff = data.staff[0];
  const emp = data.employment.find((e) => e.staffId === myStaff?.id) || data.employment[0];
  const sal =
    emp?.salaries?.filter((s) => s.effectiveMonth <= month)?.at(-1) ||
    emp?.salaries?.slice(-1)[0];

  const basic = sal?.basic ?? 0;
  const allowance = sal?.allowance ?? 0;
  const bonus = sal?.bonus ?? 0;
  const standardDeduction = sal?.deduction ?? 0;
  const configuredGross = basic + allowance + bonus;

  // Payroll item for selected month
  const item =
    data.payroll.find((p) => p.staffId === myStaff?.id && p.month === month) ||
    data.payroll.find((p) => p.staffId === myStaff?.id);

  // Attendance summary
  const attSummary = useMemo(() => {
    if (!myStaff) return null;
    return getStaffAttendanceSummary(myStaff.id, month, data.today, data, item);
  }, [myStaff, month, data, item]);

  // Calendar info
  const [yearNum, monthNum] = month.split('-').map(Number);
  const totalDaysInMonth = !isNaN(yearNum) && !isNaN(monthNum)
    ? new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate()
    : 30;

  // Attendance counts
  const presentDays = attSummary?.present ?? 0;
  const halfDays = attSummary?.halfDay ?? 0;
  const absentDays = attSummary?.absent ?? 0;
  const paidLeavesUsed = attSummary?.leave ?? 0;
  const holidaysCount = attSummary?.holiday ?? 0;
  const weeklyOffsCount = attSummary?.weeklyOff ?? 0;
  const totalWorkingDays = Math.max(0, totalDaysInMonth - (weeklyOffsCount + holidaysCount));

  // Divisor for daily rate (handle 'calendar' | 'working' | '30')
  const divisorSetting = data.settings.divisor;
  const divisorCount = divisorSetting === 'working'
    ? Math.max(1, totalWorkingDays)
    : divisorSetting === 'calendar'
    ? totalDaysInMonth
    : 30;

  const dailyRate = configuredGross > 0 ? Math.round(configuredGross / divisorCount) : 0;

  // Unpaid units (Absent + Half-day * 0.5)
  const unpaidDays = absentDays + halfDays * 0.5;

  // Leave / LWP deduction
  const lwpDeduction = item?.leaveDeduction ?? Math.min(configuredGross, Math.round(unpaidDays * dailyRate));

  // Advance recovery
  const advanceRecovery = item?.advanceRecovery ?? 0;

  // Total deductions & Net
  const totalDeductions = standardDeduction + lwpDeduction + advanceRecovery;
  const netSalary = item ? item.net : Math.max(0, configuredGross - totalDeductions);

  // Payments
  const paidAmount = item ? payrollPaid(item, data) : 0;
  const pendingAmount = Math.max(0, netSalary - paidAmount);

  // Status computation
  const hasSalarySetup = configuredGross > 0;
  const isZeroSalary = hasSalarySetup && netSalary === 0;
  const isPaid = hasSalarySetup && !isZeroSalary && pendingAmount === 0 && paidAmount > 0;
  const isPartiallyPaid = hasSalarySetup && paidAmount > 0 && pendingAmount > 0;
  const isOverdue =
    hasSalarySetup && !isZeroSalary && Boolean((item?.dueDate || `${month}-05`) < data.today && pendingAmount > 0);
  const isDraft = !item || item.status === 'draft';

  const statusTone: 'gray' | 'green' | 'amber' | 'red' | 'blue' = !hasSalarySetup
    ? 'gray'
    : isZeroSalary
    ? 'gray'
    : isPaid
    ? 'green'
    : isPartiallyPaid
    ? 'amber'
    : isOverdue
    ? 'red'
    : isDraft
    ? 'blue'
    : 'amber';

  const statusLabel = !hasSalarySetup
    ? 'Setup pending'
    : isZeroSalary
    ? 'No payment due'
    : isPaid
    ? 'Paid in Full'
    : isPartiallyPaid
    ? 'Partially Paid'
    : isOverdue
    ? 'Payment Overdue'
    : isDraft
    ? 'In Progress'
    : 'Payment Pending';

  // Construct effectiveItem for payslip preview
  const effectiveItem: HrPayroll = item ?? {
    id: `draft-${myStaff?.id ?? 'me'}-${month}`,
    schoolId: data.settings.schoolId,
    revision: 0,
    staffId: myStaff?.id ?? '',
    month,
    name: myStaff?.name ?? 'Staff',
    code: myStaff?.code ?? '',
    department: myStaff?.department ?? '',
    dueDate: `${month}-${String(data.settings.paymentDay || 5).padStart(2, '0')}`,
    status: 'draft',
    basic,
    allowance,
    bonus,
    gross: configuredGross,
    unpaidUnits: unpaidDays,
    leaveDeduction: lwpDeduction,
    manualDeduction: standardDeduction,
    adjustment: 0,
    advanceRecovery,
    note: '',
    net: netSalary,
    unresolved: attSummary?.issueDates?.map((i) => `${i.date}: ${i.reason}`) ?? [],
  };

  const staffPayments = data.payments.filter(
    (p) => (item && p.payrollId === item.id) || p.staffId === myStaff?.id,
  );
  const latestPayment = staffPayments[0];

  const prevMonth = () => {
    const d = new Date(Date.UTC(yearNum, monthNum - 2, 1));
    onMonthChange(d.toISOString().slice(0, 7));
  };

  const nextMonth = () => {
    const d = new Date(Date.UTC(yearNum, monthNum, 1));
    onMonthChange(d.toISOString().slice(0, 7));
  };

  const pastPayrolls = data.payroll.filter((p) => p.staffId === myStaff?.id);

  return (
    <div className="teacher-salary-system" style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '960px', margin: '0 auto' }}>
      {/* Top Header: Simple Month Navigation + Action */}
      <div
        className="teacher-salary-header-bar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '10px 16px',
        }}
      >
        {/* Month Selector without duplicate text */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={prevMonth}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              cursor: 'pointer',
              color: '#334155',
            }}
            title="Previous month"
          >
            <ChevronLeft size={16} />
          </button>

          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) onMonthChange(e.target.value);
            }}
            style={{
              height: '32px',
              padding: '2px 10px',
              fontSize: '13.5px',
              fontWeight: 600,
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              cursor: 'pointer',
            }}
          />

          <button
            type="button"
            onClick={nextMonth}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              cursor: 'pointer',
              color: '#334155',
            }}
            title="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Status Badge + Payslip Download Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Badge tone={statusTone}>{statusLabel}</Badge>
          <Button
            style={{
              background: '#15803d',
              color: '#ffffff',
              borderColor: '#15803d',
              fontWeight: 600,
              borderRadius: '6px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              fontSize: '13px',
            }}
            onClick={() => onViewPayslip(effectiveItem)}
          >
            <FileText size={15} />
            <span>Official Payslip</span>
          </Button>
        </div>
      </div>

      {/* Main Single Salary Statement Card */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        {/* Net Take-Home Highlight Banner */}
        <div
          style={{
            background: 'linear-gradient(to right, #f0fdf4, #f8fafc)',
            borderBottom: '1px solid #e2e8f0',
            padding: '20px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Net Take-Home Salary
            </div>
            <div style={{ fontSize: '30px', fontWeight: 800, color: '#15803d', marginTop: '4px' }}>
              {rupees(netSalary)}
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            {isPaid ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#16a34a', fontWeight: 600, fontSize: '13px' }}>
                <CheckCircle2 size={16} />
                <span>
                  Paid {latestPayment?.method ? `via ${latestPayment.method}` : ''} on {latestPayment?.date ? formatCalendarDate(latestPayment.date) : 'time'}
                </span>
              </div>
            ) : isPartiallyPaid ? (
              <div style={{ color: '#d97706', fontWeight: 600, fontSize: '13px' }}>
                ₹{(paidAmount / 100).toLocaleString('en-IN')} paid · ₹{(pendingAmount / 100).toLocaleString('en-IN')} pending
              </div>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '13px' }}>
                <Clock size={15} />
                <span>Expected by: {item?.dueDate ? formatDueDate(item.dueDate) : formatDueDate(`${month}-05`)}</span>
              </div>
            )}
            {myStaff && (
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                {myStaff.name} · {myStaff.designation || myStaff.department}
              </div>
            )}
          </div>
        </div>

        {/* Clean 2-Column Earnings & Deductions Table */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            padding: '20px 24px',
            gap: '24px',
          }}
        >
          {/* Earnings Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px', paddingBottom: '6px', borderBottom: '1px solid #e2e8f0' }}>
              Earnings (कमाई)
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
              <span>Basic Salary</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>{rupees(basic)}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
              <span>Allowances (DA, HRA, Travel, Medical)</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>{rupees(allowance)}</span>
            </div>

            {bonus > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
                <span>Bonus / Incentives</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>{rupees(bonus)}</span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '14px',
                fontWeight: 700,
                color: '#0f172a',
                background: '#f8fafc',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #e2e8f0',
                marginTop: 'auto',
              }}
            >
              <span>Total Gross Salary</span>
              <span style={{ color: '#0369a1' }}>{rupees(configuredGross)}</span>
            </div>
          </div>

          {/* Deductions Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.5px', paddingBottom: '6px', borderBottom: '1px solid #fee2e2' }}>
              Deductions (कटौतियां)
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
              <span>
                Attendance / LWP Cut{' '}
                {unpaidDays > 0 ? (
                  <small style={{ color: '#b91c1c', fontWeight: 600 }}>({unpaidDays} days)</small>
                ) : (
                  <small style={{ color: '#16a34a' }}>(0 days)</small>
                )}
              </span>
              <span style={{ fontWeight: 600, color: lwpDeduction > 0 ? '#b91c1c' : '#64748b' }}>
                {lwpDeduction > 0 ? `-${rupees(lwpDeduction)}` : '₹0'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
              <span>Standard / Policy Deductions</span>
              <span style={{ fontWeight: 600, color: standardDeduction > 0 ? '#b91c1c' : '#64748b' }}>
                {standardDeduction > 0 ? `-${rupees(standardDeduction)}` : '₹0'}
              </span>
            </div>

            {advanceRecovery > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', color: '#334155' }}>
                <span>Advance Recovery</span>
                <span style={{ fontWeight: 600, color: '#b91c1c' }}>-{rupees(advanceRecovery)}</span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '14px',
                fontWeight: 700,
                color: '#991b1b',
                background: '#fef2f2',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #fecaca',
                marginTop: 'auto',
              }}
            >
              <span>Total Deductions</span>
              <span>-{rupees(totalDeductions)}</span>
            </div>
          </div>
        </div>

        {/* Clean Bottom Summary Bar (Attendance & Formula in 1 Line) */}
        <div
          style={{
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '12.5px',
            color: '#475569',
          }}
        >
          <div>
            <strong>Calculation:</strong> Gross {rupees(configuredGross)} − Deductions {rupees(totalDeductions)} ={' '}
            <strong style={{ color: '#15803d' }}>{rupees(netSalary)}</strong>
          </div>

          <div>
            <strong>Attendance:</strong> {totalWorkingDays} Working Days · {presentDays} Present ·{' '}
            {paidLeavesUsed} Paid Leave ·{' '}
            <span style={{ color: unpaidDays > 0 ? '#b91c1c' : '#475569', fontWeight: unpaidDays > 0 ? 600 : 400 }}>
              {unpaidDays} LWP Cut
            </span>
          </div>
        </div>
      </div>

      {/* Compact Past Salary History */}
      {pastPayrolls.length > 0 && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px 20px',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <History size={16} color="#64748b" />
              <strong style={{ fontSize: '14px', color: '#0f172a' }}>Salary & Payslip History</strong>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 10px' }}>Month</th>
                  <th style={{ padding: '8px 10px' }}>Gross Salary</th>
                  <th style={{ padding: '8px 10px' }}>Deductions</th>
                  <th style={{ padding: '8px 10px' }}>Net Take-Home</th>
                  <th style={{ padding: '8px 10px' }}>Status</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pastPayrolls.map((p) => {
                  const isRowPaid = p.status === 'approved' && p.net <= payrollPaid(p, data);
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>
                        {p.month}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#334155' }}>
                        {rupees(p.gross)}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#b91c1c' }}>
                        -{rupees((p.leaveDeduction || 0) + (p.manualDeduction || 0) + (p.advanceRecovery || 0))}
                      </td>
                      <td style={{ padding: '8px 10px', fontWeight: 700, color: '#15803d' }}>
                        {rupees(p.net)}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <Badge tone={isRowPaid ? 'green' : 'amber'}>
                          {isRowPaid ? 'Paid' : 'Pending'}
                        </Badge>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        <Button
                          variant="secondary"
                          style={{ padding: '3px 8px', fontSize: '11.5px', height: '28px' }}
                          onClick={() => onViewPayslip(p)}
                        >
                          View Payslip
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
