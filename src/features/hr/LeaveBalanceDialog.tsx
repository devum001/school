import { useState } from 'react';
import { Button } from '../../components/ui/Primitives';
import type { HrAdapter, HrStaff, HrWorkspace } from '../../services/hrService';
import { HrForm, TextField } from './HrForms';

type LeaveUsageItem = NonNullable<HrWorkspace['leaveUsage']>[number];

/** Modal dialog allowing admins to set or add remaining paid leave days mid-year. */
export default function LeaveBalanceDialog({
  adapter,
  staff,
  year,
  balanceDays,
  usage,
  monthlyAllowance,
  close,
  saved,
}: {
  adapter: HrAdapter;
  staff: HrStaff;
  year: string;
  balanceDays: number;
  usage?: LeaveUsageItem;
  monthlyAllowance: number;
  close: () => void;
  saved: () => void;
}) {
  const [remainingInput, setRemainingInput] = useState(String(balanceDays));
  const [reason, setReason] = useState('');

  const used = usage?.used ?? 0;
  const baseAccrued = usage?.baseAccruedDays ?? balanceDays + used - (usage?.leaveAdjustment ?? 0);
  const autoBalance = Math.max(0, baseAccrued - used);
  const parsedRemaining = Math.max(0, Math.round((Number(remainingInput) || 0) * 2) / 2);

  const adjustBy = (delta: number) => {
    const next = Math.max(0, Math.min(366, Math.round((parsedRemaining + delta) * 2) / 2));
    setRemainingInput(String(next));
  };

  return (
    <HrForm
      title={`Edit Leave Balance · ${staff.name}`}
      description={`Adjust remaining paid leave days for ${year}. Future monthly accruals (${monthlyAllowance} day/month), leave approvals, and salary deductions continue automatically.`}
      submitLabel="Save leave balance"
      close={close}
      submit={async () => {
        await adapter.save(
          `/staff/${staff.id}/leave-balance`,
          {
            year,
            remainingDays: parsedRemaining,
            reason: reason.trim() || undefined,
          },
          'PUT',
        );
        saved();
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px',
          padding: '12px 14px',
          borderRadius: '10px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          marginBottom: '14px',
          fontSize: '13px',
        }}
      >
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Auto accrued ({year})</span>
          <strong style={{ color: '#0f172a' }}>{baseAccrued} day(s)</strong>
        </div>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Used / Absences</span>
          <strong style={{ color: '#0f172a' }}>{used} day(s)</strong>
        </div>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>Auto balance</span>
          <strong style={{ color: '#0f172a' }}>{autoBalance} day(s)</strong>
        </div>
        <div>
          <span style={{ color: '#64748b', display: 'block' }}>New remaining</span>
          <strong style={{ color: '#15803d' }}>{parsedRemaining} day(s)</strong>
        </div>
      </div>

      <div className="form-grid">
        <div style={{ gridColumn: '1 / -1' }}>
          <label className="field">
            <span>Remaining paid leave balance (days)</span>
            <input
              type="number"
              min="0"
              max="366"
              step="0.5"
              required
              value={remainingInput}
              onChange={(e) => setRemainingInput(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            {[1, 2, 5, -1].map((delta) => (
              <Button
                key={delta}
                type="button"
                variant="secondary"
                onClick={() => adjustBy(delta)}
              >
                {delta > 0 ? `+${delta}` : delta} day
              </Button>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRemainingInput(String(autoBalance))}
            >
              Reset to auto ({autoBalance})
            </Button>
          </div>
        </div>

        <TextField
          label="Note (optional)"
          required={false}
          value={reason}
          onChange={setReason}
        />
      </div>
    </HrForm>
  );
}
