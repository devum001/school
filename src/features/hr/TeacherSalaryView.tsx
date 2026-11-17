import { useMemo } from 'react';
import {
  Badge,
  Button,
} from '../../components/ui/Primitives';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  Landmark,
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

  const monthLabel = !isNaN(yearNum) && !isNaN(monthNum)
    ? new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(yearNum, monthNum - 1, 1)),
      )
    : month;

  // Daily rate calculation
  const divisor = Number(data.settings.divisor || 30);
  const dailyRate = configuredGross > 0 ? Math.round(configuredGross / Math.max(1, divisor)) : 0;

  // Attendance counts
  const presentDays = attSummary?.present ?? 0;
  const halfDays = attSummary?.halfDay ?? 0;
  const absentDays = attSummary?.absent ?? 0;
  const paidLeavesUsed = attSummary?.leave ?? 0;
  const holidaysCount = attSummary?.holiday ?? 0;
  const weeklyOffsCount = attSummary?.weeklyOff ?? 0;
  const totalWorkingDays = Math.max(0, totalDaysInMonth - (weeklyOffsCount + holidaysCount));

  // Unpaid units (Absent + Half-day * 0.5)
  const unpaidDays = absentDays + halfDays * 0.5;

  // Leave / LWP deduction
  const lwpDeduction = item?.leaveDeduction ?? Math.min(configuredGross, Math.round(unpaidDays * dailyRate));

  // Advance balance & recovery
  const advObj = data.advanceBalances?.find((a) => a.staffId === myStaff?.id);
  const advanceBalance = advObj?.balance ?? 0;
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
    ? 'Estimated / In Progress'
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

  const prevMonth = () => {
    const d = new Date(Date.UTC(yearNum, monthNum - 2, 1));
    onMonthChange(d.toISOString().slice(0, 7));
  };

  const nextMonth = () => {
    const d = new Date(Date.UTC(yearNum, monthNum, 1));
    onMonthChange(d.toISOString().slice(0, 7));
  };

  return (
    <div className="teacher-salary-system" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Month Navigation & Action Bar */}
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
          padding: '12px 18px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={prevMonth}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              cursor: 'pointer',
              color: '#334155',
            }}
            title="Previous month"
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
              {monthLabel}
            </span>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) onMonthChange(e.target.value);
              }}
              style={{
                height: '32px',
                padding: '2px 8px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#1e293b',
                cursor: 'pointer',
              }}
            />
          </div>

          <button
            type="button"
            onClick={nextMonth}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              cursor: 'pointer',
              color: '#334155',
            }}
            title="Next month"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Badge tone={statusTone}>{statusLabel}</Badge>
          <Button
            style={{
              background: '#15803d',
              color: '#ffffff',
              borderColor: '#15803d',
              fontWeight: 600,
              borderRadius: '8px',
              boxShadow: '0 1px 3px rgba(21, 128, 61, 0.25)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
            }}
            onClick={() => onViewPayslip(effectiveItem)}
          >
            <FileText size={16} />
            <span>Official Payslip</span>
          </Button>
        </div>
      </div>

      {/* Top 4 Highlight Overview Cards */}
      <div
        className="teacher-salary-stat-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px',
        }}
      >
        {/* Net Salary Card */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #bbf7d0',
            borderLeft: '4px solid #16a34a',
            borderRadius: '12px',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Net Take-Home Salary
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#15803d', marginTop: '6px' }}>
            {rupees(netSalary)}
          </div>
          <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            {isPaid ? (
              <span style={{ color: '#16a34a', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={13} /> Paid in full
              </span>
            ) : isPartiallyPaid ? (
              <span style={{ color: '#d97706', fontWeight: 600 }}>
                ₹{(paidAmount / 100).toLocaleString('en-IN')} paid · ₹{(pendingAmount / 100).toLocaleString('en-IN')} pending
              </span>
            ) : (
              <span>Due: {item?.dueDate ? formatDueDate(item.dueDate) : formatDueDate(`${month}-05`)}</span>
            )}
          </div>
        </div>

        {/* Gross Salary Card */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderLeft: '4px solid #0284c7',
            borderRadius: '12px',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Monthly Gross Salary
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {rupees(configuredGross)}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Basic: {rupees(basic)} · Allowances: {rupees(allowance)}
          </div>
        </div>

        {/* Attendance Deductions Card */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #fecaca',
            borderLeft: '4px solid #dc2626',
            borderRadius: '12px',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Attendance & LWP Deductions
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: lwpDeduction > 0 ? '#b91c1c' : '#475569', marginTop: '6px' }}>
            {lwpDeduction > 0 ? `-${rupees(lwpDeduction)}` : '₹0'}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            {unpaidDays > 0 ? `${unpaidDays} unpaid day(s) (${rupees(dailyRate)}/day)` : 'No attendance deduction'}
          </div>
        </div>

        {/* Advance Balance Card */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderLeft: '4px solid #6366f1',
            borderRadius: '12px',
            padding: '16px 18px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#4338ca', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Advance Salary Balance
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: advanceBalance > 0 ? '#4338ca' : '#0f172a', marginTop: '6px' }}>
            {rupees(advanceBalance)}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            {advanceRecovery > 0 ? `Recovered this month: ${rupees(advanceRecovery)}` : advanceBalance > 0 ? 'Pending recovery' : 'No active advance'}
          </div>
        </div>
      </div>

      {/* Main 2-Column Content: Structure Breakdown & Attendance Impact */}
      <div
        className="teacher-salary-breakdown-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
        }}
      >
        {/* Left Column: Earnings vs Deductions */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
            <div>
              <strong style={{ fontSize: '15px', color: '#0f172a' }}>Salary Breakdown (Earnings & Deductions)</strong>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                Complete compensation structure for {monthLabel}
              </p>
            </div>
            <Landmark size={20} color="#0284c7" />
          </div>

          {/* Earnings List */}
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
              + Gross Earnings
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #f1f5f9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                <span>Basic Salary</span>
                <span style={{ fontWeight: 600 }}>{rupees(basic)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                <span>Allowances (DA, HRA, Travel, Medical)</span>
                <span style={{ fontWeight: 600 }}>{rupees(allowance)}</span>
              </div>
              {bonus > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                  <span>Bonus / Incentive</span>
                  <span style={{ fontWeight: 600 }}>{rupees(bonus)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', fontWeight: 700, color: '#0f172a', borderTop: '1px dashed #cbd5e1', paddingTop: '8px', marginTop: '2px' }}>
                <span>Total Gross Earnings</span>
                <span style={{ color: '#0369a1' }}>{rupees(configuredGross)}</span>
              </div>
            </div>
          </div>

          {/* Deductions List */}
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
              - Deductions & Recoveries
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: '#fef2f2', padding: '12px', borderRadius: '8px', border: '1px solid #fee2e2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                <span>
                  Attendance / LWP Cut{' '}
                  {unpaidDays > 0 && (
                    <small style={{ color: '#b91c1c', fontWeight: 600 }}>
                      ({unpaidDays} day{unpaidDays > 1 ? 's' : ''})
                    </small>
                  )}
                </span>
                <span style={{ fontWeight: 600, color: lwpDeduction > 0 ? '#b91c1c' : '#64748b' }}>
                  {lwpDeduction > 0 ? `-${rupees(lwpDeduction)}` : '₹0'}
                </span>
              </div>

              {advanceRecovery > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                  <span>Advance Salary Recovery</span>
                  <span style={{ fontWeight: 600, color: '#b91c1c' }}>-{rupees(advanceRecovery)}</span>
                </div>
              )}

              {standardDeduction > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#334155' }}>
                  <span>Standard / Policy Deductions</span>
                  <span style={{ fontWeight: 600, color: '#b91c1c' }}>-{rupees(standardDeduction)}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', fontWeight: 700, color: '#991b1b', borderTop: '1px dashed #fca5a5', paddingTop: '8px', marginTop: '2px' }}>
                <span>Total Deductions</span>
                <span>-{rupees(totalDeductions)}</span>
              </div>
            </div>
          </div>

          {/* Net Calculation Summary Box */}
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '10px',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 'auto',
            }}
          >
            <div>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#166534', textTransform: 'uppercase' }}>
                Net Take-Home Calculation
              </span>
              <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '2px' }}>
                Gross {rupees(configuredGross)} − Deductions {rupees(totalDeductions)}
              </div>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803d' }}>
              {rupees(netSalary)}
            </div>
          </div>
        </div>

        {/* Right Column: Attendance Impact & Working Days Analysis */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
            <div>
              <strong style={{ fontSize: '15px', color: '#0f172a' }}>Attendance & Leave Calculation</strong>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                How monthly attendance and leaves determine salary
              </p>
            </div>
            <Calendar size={20} color="#15803d" />
          </div>

          {/* Working Days Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '10px',
            }}
          >
            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                Total Calendar Days
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                {totalDaysInMonth} Days
              </div>
            </div>

            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                School Working Days
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                {totalWorkingDays} Days
              </div>
            </div>

            <div style={{ background: '#f0fdf4', padding: '10px 14px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#166534', textTransform: 'uppercase' }}>
                Days Present & Marked
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
                {presentDays} Days
              </div>
              <small style={{ fontSize: '11px', color: '#15803d' }}>Full attendance credited</small>
            </div>

            <div style={{ background: '#f0fdf4', padding: '10px 14px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#166534', textTransform: 'uppercase' }}>
                Paid Leaves Used
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>
                {paidLeavesUsed} Days
              </div>
              <small style={{ fontSize: '11px', color: '#15803d' }}>Paid by school (0 cut)</small>
            </div>

            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', textTransform: 'uppercase' }}>
                Weekly Offs & Holidays
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#334155', marginTop: '4px' }}>
                {weeklyOffsCount + holidaysCount} Days
              </div>
              <small style={{ fontSize: '11px', color: '#64748b' }}>Paid non-working days</small>
            </div>

            <div style={{ background: unpaidDays > 0 ? '#fef2f2' : '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${unpaidDays > 0 ? '#fecaca' : '#e2e8f0'}` }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: unpaidDays > 0 ? '#b91c1c' : '#64748b', textTransform: 'uppercase' }}>
                Unpaid / Absent (LWP)
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: unpaidDays > 0 ? '#b91c1c' : '#334155', marginTop: '4px' }}>
                {unpaidDays} Days
              </div>
              <small style={{ fontSize: '11px', color: unpaidDays > 0 ? '#dc2626' : '#64748b' }}>
                {unpaidDays > 0 ? `Subject to pay cut` : '0 pay deductions'}
              </small>
            </div>
          </div>

          {/* Daily Rate & Deduction Formula Explain Box */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '14px 16px',
              marginTop: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>
              <Clock size={15} color="#0284c7" />
              <span>Calculation Policy:</span>
            </div>
            <div style={{ fontSize: '12px', color: '#475569', marginTop: '6px', lineHeight: 1.5 }}>
              • <strong>Per Day Salary Rate:</strong> Gross ({rupees(configuredGross)}) ÷ {divisor} days = <strong>₹{(dailyRate / 100).toLocaleString('en-IN')}/day</strong>
              <br />
              • <strong>Attendance Cut Formula:</strong> {unpaidDays} unpaid day(s) × ₹{(dailyRate / 100).toLocaleString('en-IN')} = <strong>{rupees(lwpDeduction)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Disbursement & Transaction Details */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '20px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
          <div>
            <strong style={{ fontSize: '15px', color: '#0f172a' }}>Disbursement & Payment Records</strong>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Bank credit dates, modes of payment, and transaction references
            </p>
          </div>
          <Badge tone={isPaid ? 'green' : 'amber'}>
            {isPaid ? 'Salary Disbursed' : 'Awaiting Payout'}
          </Badge>
        </div>

        {staffPayments.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '10px 12px' }}>Date</th>
                  <th style={{ padding: '10px 12px' }}>Amount Paid</th>
                  <th style={{ padding: '10px 12px' }}>Payment Mode</th>
                  <th style={{ padding: '10px 12px' }}>Reference / Txn ID</th>
                  <th style={{ padding: '10px 12px' }}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {staffPayments.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>
                      {formatCalendarDate(p.date)}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#15803d' }}>
                      {rupees(p.amount)}
                    </td>
                    <td style={{ padding: '10px 12px', textTransform: 'capitalize', color: '#334155' }}>
                      {p.method}
                    </td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#475569' }}>
                      {p.reference || '—'}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#64748b' }}>
                      {p.reason || 'Salary payment'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '10px',
              padding: '18px',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '13px',
            }}
          >
            <Clock size={20} color="#94a3b8" style={{ margin: '0 auto 6px' }} />
            <div>
              <strong>No payment transactions recorded for {monthLabel} yet.</strong>
            </div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>
              Salary is expected to be disbursed by <strong>{item?.dueDate ? formatDueDate(item.dueDate) : formatDueDate(`${month}-05`)}</strong> via bank transfer.
            </div>
          </div>
        )}

        {/* Staff Verification & Employment Profile Info */}
        {myStaff && (
          <div
            style={{
              marginTop: '16px',
              paddingTop: '16px',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              fontSize: '12px',
              color: '#64748b',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <div>
                Staff Code: <strong style={{ color: '#0f172a' }}>{myStaff.code}</strong>
              </div>
              <div>
                Department: <strong style={{ color: '#0f172a' }}>{myStaff.department}</strong>
              </div>
              <div>
                Designation: <strong style={{ color: '#0f172a' }}>{myStaff.designation}</strong>
              </div>
              <div>
                Joined: <strong style={{ color: '#0f172a' }}>{formatCalendarDate(myStaff.joinedOn)}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onViewPayslip(effectiveItem)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                color: '#15803d',
                fontWeight: 600,
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12.5px',
                padding: '4px 8px',
              }}
            >
              <FileText size={14} /> View Printable Payslip
            </button>
          </div>
        )}
      </div>

      {/* Salary History (Past Months) */}
      {data.payroll.length > 0 && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '16px' }}>
            <div>
              <strong style={{ fontSize: '15px', color: '#0f172a' }}>Salary & Payslip History</strong>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                Previous months' statements and official payslips
              </p>
            </div>
            <Landmark size={18} color="#64748b" />
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '10px 12px' }}>Month</th>
                  <th style={{ padding: '10px 12px' }}>Gross Salary</th>
                  <th style={{ padding: '10px 12px' }}>Deductions</th>
                  <th style={{ padding: '10px 12px' }}>Net Take-Home</th>
                  <th style={{ padding: '10px 12px' }}>Status</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.payroll
                  .filter((p) => p.staffId === myStaff?.id)
                  .map((p) => {
                    const isRowPaid = p.status === 'approved' && p.net <= payrollPaid(p, data);
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: '#0f172a' }}>
                          {p.month}
                        </td>
                        <td style={{ padding: '10px 12px', color: '#334155' }}>
                          {rupees(p.gross)}
                        </td>
                        <td style={{ padding: '10px 12px', color: '#b91c1c' }}>
                          -{rupees((p.leaveDeduction || 0) + (p.manualDeduction || 0) + (p.advanceRecovery || 0))}
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: '#15803d' }}>
                          {rupees(p.net)}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <Badge tone={isRowPaid ? 'green' : 'amber'}>
                            {isRowPaid ? 'Paid' : 'Pending'}
                          </Badge>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <Button
                            variant="secondary"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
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
