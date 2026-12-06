import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bus, Building2, ChevronDown } from 'lucide-react';
import { useFeedback } from '../../../app/useFeedback';
import { getStickyViewportTop } from '../../../lib/stickyHeaderOffset';
import {
  Button,
  EmptyState,
  LoadingOverlay,
  Panel,
  PickerInput,
  SearchInput,
} from '../../../components/ui/Primitives';
import { communicationError } from '../../../lib/communication';
import { money } from '../../../lib/config';
import { previousYearOpeningRow } from '../../../lib/feePlanDraft';
import { orderedClasses, orderedSections, sectionLabel } from '../../../lib/schoolLabels';
import { loadClassFilter, saveClassFilter } from '../../../lib/filterPersistence';
import {
  feeApi,
  makeInstallments,
  rebalanceInstallments,
  type FeeAgreement,
  type FeeContext,
  type FeeStudentRow,
} from '../../../services/feeService';
import './fee-onboarding.css';

type EditableRow = {
  student: FeeStudentRow;
  tuitionFee: string;
  transportActive: boolean;
  transportAnnualFee: string;
  transportMonths: number;
  transportFee: string;
  transportRoute: string;
  hostelActive: boolean;
  hostelAnnualFee: string;
  hostelMonths: number;
  hostelFee: string;
  hostelRoom: string;
  discountAmount: string;
  scholarshipAmount: string;
  discountNote: string;
  openingPaid: string;
  previousDueAmount: string;
  hasExistingPreviousDue: boolean;
  installmentCount: number;
  firstDueDate: string;
  installmentDueDates: string[];
  dirty: boolean;
};

const toPaise = (value: string) => {
  const cleaned = String(value ?? '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : 0;
};

function defaultDueDatesForCount(
  count: number,
  startDate: string,
  existingDates: string[] = [],
): string[] {
  const safeCount = Math.max(1, count || 1);
  const generated = makeInstallments(
    Math.max(safeCount * 100, 100),
    safeCount,
    startDate,
    safeCount <= 4 ? 3 : 1,
  );
  return Array.from({ length: safeCount }, (_, idx) => {
    return existingDates[idx] || generated[idx]?.dueDate || startDate;
  });
}

function createRowFromStudent(item: FeeStudentRow, defaultDueDate: string): EditableRow {
  const acc = item.account;
  const busPaise = acc?.transportFee ?? 0;
  const hostelPaise = acc?.hostelFee ?? 0;
  const tuitionPaise =
    acc?.tuitionFee !== undefined && acc.tuitionFee > 0
      ? acc.tuitionFee
      : acc
        ? Math.max(0, acc.baseFee - busPaise - hostelPaise)
        : 0;
  const tMonths = acc?.transportMonths || 12;
  const hMonths = acc?.hostelMonths || 12;
  const openingPaise = acc?.installments.reduce((s, i) => s + i.openingPaid, 0) ?? 0;
  const count = Math.max(1, acc?.installments.length || 1);
  const firstDue = acc?.installments[0]?.dueDate || item.nextDue || defaultDueDate;
  const dueDates = defaultDueDatesForCount(
    count,
    firstDue,
    acc?.installments.map((i) => i.dueDate) ?? [],
  );

  return {
    student: item,
    tuitionFee: tuitionPaise > 0 ? String(tuitionPaise / 100) : '',
    transportActive: Boolean(acc?.transportActive || busPaise > 0),
    transportAnnualFee:
      busPaise > 0 && tMonths > 0 ? String(Math.round((busPaise / 100) * (12 / tMonths))) : '',
    transportMonths: tMonths,
    transportFee: busPaise > 0 ? String(busPaise / 100) : '',
    transportRoute: acc?.transportRoute ?? '',
    hostelActive: Boolean(acc?.hostelActive || hostelPaise > 0),
    hostelAnnualFee:
      hostelPaise > 0 && hMonths > 0
        ? String(Math.round((hostelPaise / 100) * (12 / hMonths)))
        : '',
    hostelMonths: hMonths,
    hostelFee: hostelPaise > 0 ? String(hostelPaise / 100) : '',
    hostelRoom: acc?.hostelRoom ?? '',
    discountAmount: (acc?.concession ?? 0) > 0 ? String((acc?.concession ?? 0) / 100) : '',
    scholarshipAmount: (acc?.scholarship ?? 0) > 0 ? String((acc?.scholarship ?? 0) / 100) : '',
    discountNote: acc?.reason ?? '',
    openingPaid: openingPaise > 0 ? String(openingPaise / 100) : '',
    previousDueAmount: item.oldDues > 0 ? String(item.oldDues / 100) : '',
    hasExistingPreviousDue: item.oldDues > 0,
    installmentCount: count,
    firstDueDate: firstDue,
    installmentDueDates: dueDates,
    dirty: false,
  };
}

function buildAgreementForRow(row: EditableRow, defaultDueDate: string): FeeAgreement | null {
  const tuitionPaise = toPaise(row.tuitionFee);
  const busPaise = row.transportActive ? toPaise(row.transportFee) : 0;
  const hostelPaise = row.hostelActive ? toPaise(row.hostelFee) : 0;
  const grossPaise = tuitionPaise + busPaise + hostelPaise;
  if (grossPaise <= 0) return null;

  const concessionPaise = Math.min(grossPaise, toPaise(row.discountAmount));
  const scholarshipPaise = Math.min(
    Math.max(0, grossPaise - concessionPaise),
    toPaise(row.scholarshipAmount),
  );
  const netPaise = Math.max(0, grossPaise - concessionPaise - scholarshipPaise);
  const openingPaise = Math.min(netPaise, toPaise(row.openingPaid));
  const count = Math.max(1, row.installmentCount || 1);
  const dueDates = defaultDueDatesForCount(
    count,
    row.firstDueDate || defaultDueDate,
    row.installmentDueDates,
  );
  const dueStart = dueDates[0] || defaultDueDate;
  const existingInst = row.student.account?.installments ?? [];
  const hasRealPayments = existingInst.some((i) => i.paid > 0);
  let remainingOpening = openingPaise;
  const effectiveExisting = hasRealPayments
    ? existingInst
    : [...existingInst]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((i) => {
          const op = i.openingPaid > 0 ? Math.min(i.openingPaid, remainingOpening) : 0;
          remainingOpening -= op;
          return { ...i, openingPaid: op };
        });

  const baseInstallments =
    existingInst.length === count
      ? existingInst.map((i, idx) => ({
          id: i.id,
          amount: i.amount,
          dueDate: dueDates[idx] || i.dueDate || dueStart,
        }))
      : makeInstallments(Math.max(netPaise, 100), count, dueStart, count <= 4 ? 3 : 1).map(
          (g, idx) => ({
            ...g,
            dueDate: dueDates[idx] || g.dueDate,
          }),
        );

  const installments = rebalanceInstallments(
    netPaise,
    baseInstallments,
    effectiveExisting,
    dueStart,
  ).map((inst, idx) => ({
    ...inst,
    dueDate: dueDates[idx] || inst.dueDate,
  }));

  return {
    studentId: row.student.id,
    revision: row.student.account?.revision ?? -1,
    baseFee: grossPaise,
    tuitionFee: tuitionPaise,
    transportActive: Boolean(row.transportActive && busPaise > 0),
    transportFee: busPaise,
    transportRoute: row.transportActive ? row.transportRoute.trim() : '',
    transportMonths: row.transportActive ? row.transportMonths : 0,
    hostelActive: Boolean(row.hostelActive && hostelPaise > 0),
    hostelFee: hostelPaise,
    hostelRoom: row.hostelActive ? row.hostelRoom.trim() : '',
    hostelMonths: row.hostelActive ? row.hostelMonths : 0,
    concession: concessionPaise,
    scholarship: scholarshipPaise,
    reason: row.discountNote.trim(),
    openingPaid: openingPaise,
    asOf:
      openingPaise > 0
        ? row.student.account?.asOf || defaultDueDate
        : row.student.account?.asOf || '',
    installments,
  };
}


function FeeStickyTableHeader({
  tableWrapRef,
  theadRef,
  selectedIds,
  visibleRows,
  setSelectedIds,
}: {
  tableWrapRef: React.RefObject<HTMLDivElement | null>;
  theadRef: React.RefObject<HTMLTableSectionElement | null>;
  selectedIds: string[];
  visibleRows: { student: { id: string } }[];
  setSelectedIds: (ids: string[]) => void;
}) {
  const [isSticky, setIsSticky] = useState(false);
  const [layout, setLayout] = useState<{
    left: number;
    width: number;
    tableWidth: number;
    colWidths: number[];
  } | null>(null);

  const headerContentRef = useRef<HTMLDivElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const isStickyRef = useRef(false);
  useEffect(() => {
    isStickyRef.current = isSticky;
  }, [isSticky]);
  const touchStartX = useRef<number | null>(null);

  const measureLayout = useCallback(() => {
    const wrap = tableWrapRef.current;
    const thead = theadRef.current;
    if (!wrap || !thead) return;

    const wrapRect = wrap.getBoundingClientRect();
    const table = wrap.querySelector('table');
    const tableWidth = table ? table.offsetWidth : 1420;
    const ths = Array.from(thead.querySelectorAll('th'));
    const colWidths = ths.map((th) => th.getBoundingClientRect().width);

    if (outerRef.current) {
      outerRef.current.style.left = `${wrapRect.left}px`;
      outerRef.current.style.width = `${wrapRect.width}px`;
    }

    setLayout({
      left: wrapRect.left,
      width: wrapRect.width,
      tableWidth,
      colWidths,
    });
  }, [tableWrapRef, theadRef]);

  // Synchronize horizontal position via GPU transform (zero layout thrashing, zero re-renders)
  const syncTransform = useCallback(() => {
    const wrap = tableWrapRef.current;
    const content = headerContentRef.current;
    if (wrap && content) {
      content.style.transform = `translate3d(-${wrap.scrollLeft}px, 0, 0)`;
    }
  }, [tableWrapRef]);

  // Check sticky condition on window scroll using requestAnimationFrame
  useEffect(() => {
    const wrap = tableWrapRef.current;
    const thead = theadRef.current;
    if (!wrap || !thead) return;

    let ticking = false;

    const checkSticky = () => {
      const wrapRect = wrap.getBoundingClientRect();
      const theadRect = thead.getBoundingClientRect();
      const stickyTop = getStickyViewportTop();
      const shouldStick = theadRect.top <= stickyTop && wrapRect.bottom > stickyTop + 60;

      if (shouldStick !== isStickyRef.current) {
        if (shouldStick) {
          measureLayout();
        }
        setIsSticky(shouldStick);
      }
      if (outerRef.current) {
        outerRef.current.style.top = `${stickyTop}px`;
        if (shouldStick) {
          outerRef.current.style.left = `${wrapRect.left}px`;
          outerRef.current.style.width = `${wrapRect.width}px`;
        }
      }
      ticking = false;
    };

    const onWindowScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(checkSticky);
        ticking = true;
      }
    };

    checkSticky();
    window.addEventListener('scroll', onWindowScroll, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', onWindowScroll, { capture: true });
  }, [measureLayout, tableWrapRef, theadRef]);

  // Sync horizontal scrolling from table to floating header with zero frame lag
  useEffect(() => {
    const wrap = tableWrapRef.current;
    if (!wrap) return;

    const onWrapScroll = () => {
      if (!isStickyRef.current) return;
      syncTransform();
    };

    wrap.addEventListener('scroll', onWrapScroll, { passive: true });
    return () => {
      wrap.removeEventListener('scroll', onWrapScroll);
    };
  }, [syncTransform, tableWrapRef]);

  // Handle window and table resize
  useEffect(() => {
    const wrap = tableWrapRef.current;
    if (!wrap) return;

    const onResize = () => {
      if (isStickyRef.current) {
        measureLayout();
        syncTransform();
      }
    };

    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (isStickyRef.current) {
          measureLayout();
          syncTransform();
        }
      });
      ro.observe(wrap);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    };
  }, [measureLayout, syncTransform, tableWrapRef, visibleRows.length]);

  // Align transform immediately when sticky activates
  useEffect(() => {
    if (isSticky) {
      syncTransform();
    }
  }, [isSticky, syncTransform]);

  // Forward horizontal wheel gestures on the floating header to table wrap
  const onHeaderWheel = (e: React.WheelEvent) => {
    const wrap = tableWrapRef.current;
    if (wrap && e.deltaX !== 0) {
      wrap.scrollLeft += e.deltaX;
    }
  };

  // Forward touch swipes on floating header to table wrap
  const onHeaderTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartX.current = e.touches[0].clientX;
    }
  };

  const onHeaderTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || e.touches.length !== 1) return;
    const currentX = e.touches[0].clientX;
    const deltaX = touchStartX.current - currentX;
    touchStartX.current = currentX;
    const wrap = tableWrapRef.current;
    if (wrap) {
      wrap.scrollLeft += deltaX;
    }
  };

  const onHeaderTouchEnd = () => {
    touchStartX.current = null;
  };

  if (!isSticky || !layout) return null;

  return (
    <div
      ref={outerRef}
      className="fee-floating-sticky-header"
      onWheel={onHeaderWheel}
      onTouchStart={onHeaderTouchStart}
      onTouchMove={onHeaderTouchMove}
      onTouchEnd={onHeaderTouchEnd}
      style={{
        position: 'fixed',
        top: getStickyViewportTop(),
        left: layout.left,
        width: layout.width,
        zIndex: 49,
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      <div
        ref={headerContentRef}
        className="fee-floating-scroll-container"
        style={{
          width: layout.tableWidth,
          willChange: 'transform',
        }}
      >
        <table
          style={{
            width: layout.tableWidth,
            minWidth: 1420,
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
          }}
        >
          <thead>
            <tr>
              <th style={{ width: layout.colWidths[0] || 48 }}>
                <input
                  type="checkbox"
                  aria-label="Select all shown students"
                  checked={
                    visibleRows.length > 0 &&
                    visibleRows.every((r) => selectedIds.includes(r.student.id))
                  }
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? visibleRows.map((r) => r.student.id) : [],
                    )
                  }
                />
              </th>
              <th style={{ width: layout.colWidths[1] || 220 }}>Student</th>
              <th style={{ width: layout.colWidths[2] || 224 }}>Tuition Fee (₹)</th>
              <th style={{ width: layout.colWidths[3] || 218 }}>
                <span className="fee-th-icon">
                  <Bus size={14} /> Bus Service (₹ / Months)
                </span>
              </th>
              <th style={{ width: layout.colWidths[4] || 218 }}>
                <span className="fee-th-icon">
                  <Building2 size={14} /> Hostel (₹ / Months)
                </span>
              </th>
              <th style={{ width: layout.colWidths[5] || 224 }}>Concession (₹)</th>
              <th style={{ width: layout.colWidths[6] || 224 }}>Old Pending (₹)</th>
              <th style={{ width: layout.colWidths[7] || 186 }}>Schedule &amp; Due Dates</th>
              <th className="currency-cell" style={{ width: layout.colWidths[8] || 209 }}>
                Final Fee
              </th>
              <th style={{ width: layout.colWidths[9] || 98 }}>Actions</th>
            </tr>
          </thead>
        </table>
      </div>
    </div>
  );
}

export default function FeeOnboardingWorkspace({
  schoolId,
  context,
  permissions,
}: {
  schoolId: string;
  context: FeeContext;
  permissions: readonly string[];
}) {
  const notify = useFeedback();
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  const canApprove = permissions.includes('fees.approve');
  const year = context.years.find((y) => y.id === context.yearId);
  const defaultDueDate =
    year && context.today < year.start ? year.start : context.today;

  const sortedClasses = useMemo(
    () =>
      orderedClasses(
        context.classes.map((c, idx) => ({
          id: c.id,
          schoolId,
          name: c.name,
          sortOrder: idx + 1,
        })),
      ),
    [context.classes, schoolId],
  );

  const persisted = loadClassFilter('fee-onboarding', schoolId, context.yearId);
  const validClass = context.classes.some((c) => c.id === persisted?.classId)
    ? (persisted?.classId ?? '')
    : '';
  const validSection = context.sections.some(
    (s) => (!validClass || s.classId === validClass) && s.id === persisted?.sectionId,
  )
    ? (persisted?.sectionId ?? '')
    : '';
  const [classId, setClassId] = useState(validClass);
  const [sectionId, setSectionId] = useState(validSection);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'unconfigured' | 'configured' | 'bus' | 'hostel'
  >('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalMatching, setTotalMatching] = useState(0);

  const [rowsById, setRowsById] = useState<Record<string, EditableRow>>({});
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Quick Bulk Bar State
  const [bulkTuition, setBulkTuition] = useState('');
  const [bulkBusMode, setBulkBusMode] = useState<'keep' | 'enable' | 'disable'>('keep');
  const [bulkBusFee, setBulkBusFee] = useState('');
  const [bulkBusMonths, setBulkBusMonths] = useState(12);
  const [bulkHostelMode, setBulkHostelMode] = useState<'keep' | 'enable' | 'disable'>('keep');
  const [bulkHostelFee, setBulkHostelFee] = useState('');
  const [bulkHostelMonths, setBulkHostelMonths] = useState(12);
  const [bulkDiscount, setBulkDiscount] = useState('');
  const [bulkOpeningPaid, setBulkOpeningPaid] = useState('');
  const [bulkInstallments, setBulkInstallments] = useState(1);
  const [bulkDueDates, setBulkDueDates] = useState<string[]>(() =>
    defaultDueDatesForCount(1, defaultDueDate),
  );

  const loadDirectory = useCallback(
    async (savedStudentIds?: Set<string>) => {
      if (!context.yearId) return;
      setLoading(true);
      setError('');
      try {
        const res = await feeApi.directory(schoolId, {
          yearId: context.yearId,
          classId: classId || undefined,
          sectionId: sectionId || undefined,
          search: search.trim() || undefined,
          page,
        });
        const initialMap: Record<string, EditableRow> = {};
        const ids: string[] = [];
        for (const item of res.items) {
          ids.push(item.id);
          initialMap[item.id] = createRowFromStudent(item, defaultDueDate);
        }
        setOrderedIds(ids);
        setRowsById((prev) => {
          if (!savedStudentIds) return initialMap;
          const merged: Record<string, EditableRow> = { ...initialMap };
          for (const [id, oldRow] of Object.entries(prev)) {
            if (oldRow.dirty && !savedStudentIds.has(id) && merged[id]) {
              merged[id] = oldRow;
            }
          }
          return merged;
        });
        setTotalMatching(res.total);
        setSelectedIds((prev) => prev.filter((id) => initialMap[id]));
      } catch (err) {
        setError(communicationError(err));
      } finally {
        setLoading(false);
      }
    },
    [classId, context.yearId, defaultDueDate, page, schoolId, search, sectionId],
  );

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const visibleRows = useMemo(() => {
    return orderedIds
      .map((id) => rowsById[id])
      .filter((row): row is EditableRow => Boolean(row))
      .filter((row) => {
        if (statusFilter === 'unconfigured') return !row.student.configured;
        if (statusFilter === 'configured') return row.student.configured;
        if (statusFilter === 'bus') return row.transportActive;
        if (statusFilter === 'hostel') return row.hostelActive;
        return true;
      });
  }, [orderedIds, rowsById, statusFilter]);

  const dirtyRows = useMemo(
    () =>
      orderedIds
        .map((id) => rowsById[id])
        .filter((row): row is EditableRow => Boolean(row && row.dirty)),
    [orderedIds, rowsById],
  );

  const updateRow = (studentId: string, updater: (row: EditableRow) => EditableRow) => {
    setRowsById((prev) => {
      const current = prev[studentId];
      if (!current) return prev;
      return {
        ...prev,
        [studentId]: { ...updater(current), dirty: true },
      };
    });
  };

  const saveTargetRows = async (targets: EditableRow[], savedSet?: Set<string>) => {
    setSaving(true);
    setError('');
    try {
      const agreements: FeeAgreement[] = [];
      const openingRows: ReturnType<typeof previousYearOpeningRow>[] = [];

      for (const row of targets) {
        const built = buildAgreementForRow(row, defaultDueDate);
        if (built) agreements.push(built);
        const oldDuePaise = toPaise(row.previousDueAmount);
        if (!row.hasExistingPreviousDue && oldDuePaise > 0) {
          openingRows.push(
            previousYearOpeningRow(
              row.student.id,
              oldDuePaise,
              year?.start || context.today,
              context.today,
            ),
          );
        }
      }

      if (agreements.length === 0 && openingRows.length === 0) {
        setError('Enter valid fee amounts greater than ₹0 before saving.');
        return;
      }

      for (let i = 0; i < agreements.length; i += 25) {
        await feeApi.agreements(schoolId, context.yearId, agreements.slice(i, i + 25));
      }
      for (let i = 0; i < openingRows.length; i += 25) {
        await feeApi.opening(schoolId, context.yearId, openingRows.slice(i, i + 25));
      }

      const savedCount = Math.max(agreements.length, openingRows.length);
      notify(`Saved fee setup for ${savedCount} student${savedCount === 1 ? '' : 's'}.`);
      await loadDirectory(savedSet);
    } catch (err) {
      setError(communicationError(err));
    } finally {
      setSaving(false);
    }
  };

  const applyBulkToTargets = async () => {
    if (selectedIds.length === 0) {
      setError('Select at least 1 student to fill and save fee rules.');
      return;
    }
    const targetIds = selectedIds;
    const updatedTargets: EditableRow[] = [];
    const nextMap = { ...rowsById };
    for (const id of targetIds) {
      const row = nextMap[id];
      if (!row) continue;
      const updated: EditableRow = { ...row, dirty: true };
      if (bulkTuition.trim() !== '') {
        updated.tuitionFee = bulkTuition.trim();
      }
      if (bulkBusMode === 'enable') {
        updated.transportActive = true;
        updated.transportMonths = bulkBusMonths;
        if (bulkBusFee.trim() !== '') {
          updated.transportFee = bulkBusFee.trim();
          updated.transportAnnualFee =
            bulkBusMonths === 12
              ? bulkBusFee.trim()
              : String(Math.round(Number(bulkBusFee) * (12 / bulkBusMonths)));
        }
      } else if (bulkBusMode === 'disable') {
        updated.transportActive = false;
        updated.transportFee = '';
      }
      if (bulkHostelMode === 'enable') {
        updated.hostelActive = true;
        updated.hostelMonths = bulkHostelMonths;
        if (bulkHostelFee.trim() !== '') {
          updated.hostelFee = bulkHostelFee.trim();
          updated.hostelAnnualFee =
            bulkHostelMonths === 12
              ? bulkHostelFee.trim()
              : String(Math.round(Number(bulkHostelFee) * (12 / bulkHostelMonths)));
        }
      } else if (bulkHostelMode === 'disable') {
        updated.hostelActive = false;
        updated.hostelFee = '';
      }
      if (bulkDiscount.trim() !== '' && canApprove) {
        updated.discountAmount = bulkDiscount.trim();
      }
      if (bulkOpeningPaid.trim() !== '') {
        updated.openingPaid = bulkOpeningPaid.trim();
      }
      if (bulkInstallments >= 1) {
        updated.installmentCount = bulkInstallments;
        updated.installmentDueDates = defaultDueDatesForCount(
          bulkInstallments,
          bulkDueDates[0] || defaultDueDate,
          bulkDueDates,
        );
        updated.firstDueDate = updated.installmentDueDates[0] || defaultDueDate;
      }
      nextMap[id] = updated;
      updatedTargets.push(updated);
    }
    setRowsById(nextMap);
    await saveTargetRows(updatedTargets, new Set(targetIds));
  };

  const saveSingleRow = async (row: EditableRow) => {
    setError('');
    setSavingStudentId(row.student.id);
    try {
      const agreement = buildAgreementForRow(row, defaultDueDate);
      const oldDuePaise = toPaise(row.previousDueAmount);
      if (!agreement && (row.hasExistingPreviousDue || oldDuePaise <= 0)) {
        setError(`Enter a tuition, bus, hostel, or previous-year fee for ${row.student.name}.`);
        return;
      }
      if (agreement) {
        await feeApi.agreements(schoolId, context.yearId, [agreement]);
      }
      if (!row.hasExistingPreviousDue && oldDuePaise > 0) {
        await feeApi.opening(schoolId, context.yearId, [
          previousYearOpeningRow(
            row.student.id,
            oldDuePaise,
            year?.start || context.today,
            context.today,
          ),
        ]);
      }
      notify(`Saved fee structure for ${row.student.name}.`);
      await loadDirectory(new Set([row.student.id]));
    } catch (err) {
      setError(communicationError(err));
    } finally {
      setSavingStudentId(null);
    }
  };

  const saveAllDirtyRows = async () => {
    const targets =
      dirtyRows.length > 0
        ? dirtyRows
        : visibleRows.filter((r) => selectedIds.includes(r.student.id));
    if (targets.length === 0) {
      setError('Edit at least one student or apply bulk values first.');
      return;
    }
    await saveTargetRows(
      targets,
      new Set(targets.map((r) => r.student.id)),
    );
  };

  const classNameFor = (cid?: string) =>
    context.classes.find((c) => c.id === cid)?.name ?? '';
  const sectionNameFor = (sid?: string) =>
    context.sections.find((s) => s.id === sid)?.name ?? '';

  return (
    <div className="fee-onboarding-workspace">
      <Panel
        className="fee-register-panel"
        title="School fee, bus & hostel setup (Single & Bulk)"
        subtitle="Configure individual or bulk Tuition, Bus, Hostel, Concession, and Previous Year Pending."
        action={
          <div className="fee-setup-header-actions">
            <div className="fee-setup-header-filters">
              <div className="fee-header-filter fee-header-search">
                <span>Search student</span>
                <SearchInput
                  value={search}
                  onChange={(v) => {
                    setSearch(v);
                    setPage(1);
                  }}
                  placeholder="Name or admission no..."
                />
              </div>

              <label className="field fee-header-filter fee-filter-class">
                <span>Class</span>
                <select
                  aria-label="Class"
                  value={classId}
                  onChange={(e) => {
                    const nextClass = e.target.value;
                    setClassId(nextClass);
                    setSectionId('');
                    saveClassFilter('fee-onboarding', schoolId, context.yearId, {
                      classId: nextClass,
                      sectionId: '',
                    });
                    setPage(1);
                  }}
                >
                  <option value="">All classes</option>
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field fee-header-filter fee-filter-section">
                <span>Section</span>
                <select
                  aria-label="Section"
                  value={sectionId}
                  onChange={(e) => {
                    const nextSection = e.target.value;
                    setSectionId(nextSection);
                    saveClassFilter('fee-onboarding', schoolId, context.yearId, {
                      classId,
                      sectionId: nextSection,
                    });
                    setPage(1);
                  }}
                >
                  <option value="">All sections</option>
                  {orderedSections(
                    context.sections.filter((s) => !classId || s.classId === classId),
                    sortedClasses,
                  ).map((s) => (
                    <option key={s.id} value={s.id}>
                      {!classId
                        ? `${sortedClasses.find((c) => c.id === s.classId)?.name ?? ''} · `
                        : ''}
                      {sectionLabel(s.name)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field fee-header-filter fee-filter-status">
                <span>Filter students</span>
                <select
                  aria-label="Show students"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                >
                  <option value="all">All students ({orderedIds.length})</option>
                  <option value="unconfigured">Not configured yet</option>
                  <option value="configured">Already configured</option>
                  <option value="bus">Using school bus</option>
                  <option value="hostel">Staying in hostel</option>
                </select>
              </label>
            </div>

            {dirtyRows.length > 0 && (
              <div className="fee-register-header-actions">
                <span className="fee-unsaved-badge">
                  <span className="fee-unsaved-dot"></span>
                  <strong>{dirtyRows.length}</strong> unsaved student change
                  {dirtyRows.length === 1 ? '' : 's'}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void loadDirectory()}
                >
                  Discard edits
                </Button>
                <button
                  type="button"
                  className="fee-save-all-btn"
                  disabled={saving}
                  onClick={() => void saveAllDirtyRows()}
                >
                  {saving ? 'Saving...' : `Save All Changes (${dirtyRows.length})`}
                </button>
              </div>
            )}
          </div>
        }
      >
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {selectedIds.length > 1 && (
        <div className="fee-setup-bulk-card">
          <div className="fee-setup-bulk-header">
            <div className="fee-setup-bulk-title">
              <span className="fee-setup-green-dot" />
              <strong>Quick Bulk Fill</strong>
              <span className="fee-setup-bulk-count">
                (Apply to {selectedIds.length} selected students)
              </span>
            </div>
            <span className="fee-setup-bulk-hint">
              Leave any box blank to keep each student&apos;s existing value unchanged.
            </span>
          </div>

          <div className="fee-setup-bulk-grid">
            <label className="fee-setup-field">
              <span>Tuition Fee (₹)</span>
              <input
                type="number"
                min={0}
                placeholder="e.g. 24000"
                value={bulkTuition}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setBulkTuition(e.target.value)}
              />
            </label>

            <label className="fee-setup-field">
              <span>School Bus</span>
              <div
                className={`fee-inline-pair ${
                  bulkBusMode === 'enable' ? 'fee-inline-pair-expanded' : ''
                }`}
              >
                <div className="fee-setup-select-wrapper">
                  <select
                    aria-label="Bulk bus mode"
                    value={bulkBusMode}
                    onChange={(e) =>
                      setBulkBusMode(e.target.value as 'keep' | 'enable' | 'disable')
                    }
                  >
                    <option value="keep">Keep existing</option>
                    <option value="enable">Bus Active</option>
                    <option value="disable">No Bus</option>
                  </select>
                  <ChevronDown size={15} className="fee-setup-chevron" />
                </div>
                {bulkBusMode === 'enable' && (
                  <>
                    <input
                      aria-label="Bulk bus fee"
                      type="number"
                      min={0}
                      placeholder="Bus Fee (₹)"
                      value={bulkBusFee}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setBulkBusFee(e.target.value)}
                    />
                    <div className="fee-setup-select-wrapper">
                      <select
                        aria-label="Bulk bus months"
                        value={bulkBusMonths}
                        onChange={(e) => setBulkBusMonths(Number(e.target.value))}
                      >
                        {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                          <option key={m} value={m}>
                            {m} mo
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={15} className="fee-setup-chevron" />
                    </div>
                  </>
                )}
              </div>
            </label>

            <label className="fee-setup-field">
              <span>Hostel Facility</span>
              <div
                className={`fee-inline-pair ${
                  bulkHostelMode === 'enable' ? 'fee-inline-pair-expanded' : ''
                }`}
              >
                <div className="fee-setup-select-wrapper">
                  <select
                    aria-label="Bulk hostel mode"
                    value={bulkHostelMode}
                    onChange={(e) =>
                      setBulkHostelMode(e.target.value as 'keep' | 'enable' | 'disable')
                    }
                  >
                    <option value="keep">Keep existing</option>
                    <option value="enable">Hostel Active</option>
                    <option value="disable">No Hostel</option>
                  </select>
                  <ChevronDown size={15} className="fee-setup-chevron" />
                </div>
                {bulkHostelMode === 'enable' && (
                  <>
                    <input
                      aria-label="Bulk hostel fee"
                      type="number"
                      min={0}
                      placeholder="Hostel Fee (₹)"
                      value={bulkHostelFee}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setBulkHostelFee(e.target.value)}
                    />
                    <div className="fee-setup-select-wrapper">
                      <select
                        aria-label="Bulk hostel months"
                        value={bulkHostelMonths}
                        onChange={(e) => setBulkHostelMonths(Number(e.target.value))}
                      >
                        {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                          <option key={m} value={m}>
                            {m} mo
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={15} className="fee-setup-chevron" />
                    </div>
                  </>
                )}
              </div>
            </label>

            <label className="fee-setup-field">
              <span>Concession (₹)</span>
              <input
                type="number"
                min={0}
                placeholder="0"
                disabled={!canApprove}
                value={bulkDiscount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setBulkDiscount(e.target.value)}
              />
            </label>

            <label className="fee-setup-field">
              <span>Installments</span>
              <div className="fee-setup-select-wrapper">
                <select
                  value={bulkInstallments}
                  onChange={(e) => {
                    const nextCount = Number(e.target.value);
                    setBulkInstallments(nextCount);
                    setBulkDueDates((prev) =>
                      defaultDueDatesForCount(nextCount, prev[0] || defaultDueDate, prev),
                    );
                  }}
                >
                  <option value={1}>One Time (1)</option>
                  <option value={2}>2 Installments</option>
                  <option value={3}>3 Installments (Term-wise)</option>
                  <option value={4}>4 Installments (Quarterly)</option>
                  <option value={6}>6 Installments</option>
                  <option value={12}>12 Installments (Monthly)</option>
                </select>
                <ChevronDown size={15} className="fee-setup-chevron" />
              </div>
            </label>

            <label className="fee-setup-field">
              <span>Paid Now / Partial (₹)</span>
              <input
                type="number"
                min={0}
                placeholder="Optional partial paid"
                value={bulkOpeningPaid}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setBulkOpeningPaid(e.target.value)}
              />
            </label>

            <div className="fee-setup-field-spacer" />

            <div className="fee-setup-fill-btn-wrapper">
              <button
                type="button"
                className="fee-setup-fill-btn"
                disabled={saving}
                onClick={() => void applyBulkToTargets()}
              >
                {saving
                  ? 'Saving…'
                  : `Fill & Save (${selectedIds.length} Student${selectedIds.length === 1 ? '' : 's'})`}
              </button>
            </div>
          </div>

          {bulkInstallments > 1 && (
            <div className="fee-bulk-due-dates-bar" style={{ marginTop: 16 }}>
              <span className="fee-bulk-due-dates-title">
                Each Installment Due Date ({bulkInstallments} parts):
              </span>
              <div className="fee-bulk-due-dates-grid">
                {Array.from({ length: bulkInstallments }, (_, idx) => (
                  <label key={idx} className="field">
                    <span>Installment {idx + 1} Due</span>
                    <PickerInput
                      aria-label={`Bulk installment ${idx + 1} due date`}
                      type="date"
                      value={bulkDueDates[idx] ?? defaultDueDate}
                      onChange={(e) =>
                        setBulkDueDates((prev) => {
                          const next = defaultDueDatesForCount(
                            bulkInstallments,
                            prev[0] || defaultDueDate,
                            prev,
                          );
                          next[idx] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
        )}

        <LoadingOverlay loading={loading} label="Loading students and fee structures…">
          {visibleRows.length === 0 && !loading ? (
            <EmptyState
              title="No students match this filter"
              description="Change the class, section, or status filter above to view students."
            />
          ) : (
            <>
              <FeeStickyTableHeader
                tableWrapRef={tableWrapRef}
                theadRef={theadRef}
                selectedIds={selectedIds}
                visibleRows={visibleRows}
                setSelectedIds={setSelectedIds}
              />
              <div className="table-wrap fee-onboarding-grid" ref={tableWrapRef}>
                <table>
                  <thead ref={theadRef}>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Select all shown students"
                          checked={
                            visibleRows.length > 0 &&
                            visibleRows.every((r) => selectedIds.includes(r.student.id))
                          }
                          onChange={(e) =>
                            setSelectedIds(
                              e.target.checked ? visibleRows.map((r) => r.student.id) : [],
                            )
                          }
                        />
                      </th>
                      <th>Student</th>
                      <th>Tuition Fee (₹)</th>
                      <th>
                        <span className="fee-th-icon">
                          <Bus size={14} /> Bus Service (₹ / Months)
                        </span>
                      </th>
                      <th>
                        <span className="fee-th-icon">
                          <Building2 size={14} /> Hostel (₹ / Months)
                        </span>
                      </th>
                      <th>Concession (₹)</th>
                      <th>Old Pending (₹)</th>
                      <th>Schedule &amp; Due Dates</th>
                      <th className="currency-cell">Final Fee</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const id = row.student.id;
                      const tuitionP = toPaise(row.tuitionFee);
                      const busP = row.transportActive ? toPaise(row.transportFee) : 0;
                      const hostelP = row.hostelActive ? toPaise(row.hostelFee) : 0;
                      const discountP = toPaise(row.discountAmount);
                      const scholP = toPaise(row.scholarshipAmount);
                      const oldDueP = toPaise(row.previousDueAmount);
                      const finalNetPaise = Math.max(
                        0,
                        tuitionP + busP + hostelP - discountP - scholP,
                      );
                      const totalPayablePaise = finalNetPaise + oldDueP;
                      return (
                        <tr key={id} className={row.dirty ? 'fee-row-dirty' : ''}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.student.name}`}
                              checked={selectedIds.includes(id)}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, id]
                                    : prev.filter((item) => item !== id),
                                )
                              }
                            />
                          </td>
                          <th scope="row">
                            <strong>{row.student.name}</strong>
                            <small>
                              {row.student.guardianName && (
                                <span style={{ display: 'block', color: 'var(--text, #334155)', fontWeight: 500 }}>
                                  S/o {row.student.guardianName}
                                </span>
                              )}
                              <span>Adm {row.student.code}</span>
                              <span style={{ display: 'block', color: 'var(--muted, #64748b)' }}>
                                {classNameFor(row.student.enrollment?.classId)}{' '}
                                {sectionNameFor(row.student.enrollment?.sectionId)}
                              </span>
                            </small>
                          </th>

                          <td>
                            <input
                              aria-label={`Tuition fee for ${row.student.name}`}
                              type="number"
                              min={0}
                              placeholder="0"
                              value={row.tuitionFee}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                updateRow(id, (r) => ({ ...r, tuitionFee: e.target.value }))
                              }
                            />
                          </td>

                          <td>
                            <div className="fee-cell-facility">
                              <label className="fee-cell-check">
                                <input
                                  type="checkbox"
                                  aria-label={`Bus active for ${row.student.name}`}
                                  checked={row.transportActive}
                                  onChange={(e) =>
                                    updateRow(id, (r) => ({
                                      ...r,
                                      transportActive: e.target.checked,
                                      transportMonths: r.transportMonths || 12,
                                    }))
                                  }
                                />
                                <span>{row.transportActive ? 'Bus On' : 'No Bus'}</span>
                              </label>
                              {row.transportActive && (
                                <div className="fee-cell-facility-inputs">
                                  <input
                                    aria-label={`Bus fee for ${row.student.name}`}
                                    type="number"
                                    min={0}
                                    placeholder="Bus ₹"
                                    value={row.transportFee}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      updateRow(id, (r) => ({
                                        ...r,
                                        transportFee: e.target.value,
                                        transportAnnualFee:
                                          r.transportMonths === 12
                                            ? e.target.value
                                            : r.transportAnnualFee,
                                      }))
                                    }
                                  />
                                  <select
                                    aria-label={`Bus months for ${row.student.name}`}
                                    title="Active months (change if student joined or stopped bus mid-year)"
                                    value={row.transportMonths}
                                    onChange={(e) => {
                                      const m = Number(e.target.value);
                                      updateRow(id, (r) => {
                                        const yearly = Number(
                                          r.transportAnnualFee || r.transportFee || 0,
                                        );
                                        return {
                                          ...r,
                                          transportMonths: m,
                                          transportAnnualFee:
                                            r.transportAnnualFee || r.transportFee || '',
                                          transportFee:
                                            yearly > 0
                                              ? String(Math.round((yearly * m) / 12))
                                              : r.transportFee,
                                        };
                                      });
                                    }}
                                  >
                                    {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                                      <option key={m} value={m}>
                                        {m}m
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <div className="fee-cell-facility">
                              <label className="fee-cell-check">
                                <input
                                  type="checkbox"
                                  aria-label={`Hostel active for ${row.student.name}`}
                                  checked={row.hostelActive}
                                  onChange={(e) =>
                                    updateRow(id, (r) => ({
                                      ...r,
                                      hostelActive: e.target.checked,
                                      hostelMonths: r.hostelMonths || 12,
                                    }))
                                  }
                                />
                                <span>{row.hostelActive ? 'Hostel On' : 'Day Scholar'}</span>
                              </label>
                              {row.hostelActive && (
                                <div className="fee-cell-facility-inputs">
                                  <input
                                    aria-label={`Hostel fee for ${row.student.name}`}
                                    type="number"
                                    min={0}
                                    placeholder="Hostel ₹"
                                    value={row.hostelFee}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      updateRow(id, (r) => ({
                                        ...r,
                                        hostelFee: e.target.value,
                                        hostelAnnualFee:
                                          r.hostelMonths === 12
                                            ? e.target.value
                                            : r.hostelAnnualFee,
                                      }))
                                    }
                                  />
                                  <select
                                    aria-label={`Hostel months for ${row.student.name}`}
                                    title="Active months (change if student joined or left hostel mid-year)"
                                    value={row.hostelMonths}
                                    onChange={(e) => {
                                      const m = Number(e.target.value);
                                      updateRow(id, (r) => {
                                        const yearly = Number(
                                          r.hostelAnnualFee || r.hostelFee || 0,
                                        );
                                        return {
                                          ...r,
                                          hostelMonths: m,
                                          hostelAnnualFee:
                                            r.hostelAnnualFee || r.hostelFee || '',
                                          hostelFee:
                                            yearly > 0
                                              ? String(Math.round((yearly * m) / 12))
                                              : r.hostelFee,
                                        };
                                      });
                                    }}
                                  >
                                    {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                                      <option key={m} value={m}>
                                        {m}m
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          </td>

                          <td>
                            <input
                              aria-label={`Concession for ${row.student.name}`}
                              type="number"
                              min={0}
                              placeholder="0"
                              disabled={!canApprove}
                              value={row.discountAmount}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                updateRow(id, (r) => ({ ...r, discountAmount: e.target.value }))
                              }
                            />
                          </td>

                          <td>
                            <input
                              aria-label={`Previous year pending for ${row.student.name}`}
                              type="number"
                              min={0}
                              placeholder="0"
                              disabled={row.hasExistingPreviousDue}
                              title={
                                row.hasExistingPreviousDue
                                  ? 'Previous-year due is already recorded in student ledger'
                                  : 'Add previous-year pending balance'
                              }
                              value={row.previousDueAmount}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                updateRow(id, (r) => ({
                                  ...r,
                                  previousDueAmount: e.target.value,
                                }))
                              }
                            />
                          </td>

                          <td>
                            <div className="fee-cell-schedule">
                              <select
                                aria-label={`Installments for ${row.student.name}`}
                                value={row.installmentCount}
                                onChange={(e) => {
                                  const nextCount = Number(e.target.value);
                                  updateRow(id, (r) => {
                                    const nextDates = defaultDueDatesForCount(
                                      nextCount,
                                      r.firstDueDate || defaultDueDate,
                                      r.installmentDueDates,
                                    );
                                    return {
                                      ...r,
                                      installmentCount: nextCount,
                                      installmentDueDates: nextDates,
                                      firstDueDate: nextDates[0] || defaultDueDate,
                                    };
                                  });
                                }}
                              >
                                <option value={1}>One Time (1)</option>
                                <option value={2}>2 Parts</option>
                                <option value={3}>3 Parts</option>
                                <option value={4}>4 Parts</option>
                                <option value={6}>6 Parts</option>
                                <option value={12}>12 Parts</option>
                              </select>

                              {row.installmentCount === 1 ? (
                                <div className="fee-cell-onetime-partial">
                                  <input
                                    aria-label={`One time paid now for ${row.student.name}`}
                                    type="number"
                                    min={0}
                                    placeholder="Paid now ₹ (opt)"
                                    title="Optional: enter amount paid now if student leaves a remaining balance on One Time fee"
                                    value={row.openingPaid}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      updateRow(id, (r) => ({ ...r, openingPaid: e.target.value }))
                                    }
                                  />
                                  {finalNetPaise > 0 &&
                                    toPaise(row.openingPaid) > 0 &&
                                    toPaise(row.openingPaid) < finalNetPaise && (
                                      <small className="fee-partial-rem-note">
                                        Pending: {money(finalNetPaise - toPaise(row.openingPaid))}
                                      </small>
                                    )}
                                </div>
                              ) : (
                                <div className="fee-cell-due-list">
                                  {Array.from({ length: row.installmentCount }, (_, idx) => (
                                    <label key={idx} className="fee-cell-due-item">
                                      <span>#{idx + 1}</span>
                                      <PickerInput
                                        aria-label={`Installment ${idx + 1} due date for ${row.student.name}`}
                                        type="date"
                                        value={
                                          row.installmentDueDates[idx] ||
                                          row.firstDueDate ||
                                          defaultDueDate
                                        }
                                        onChange={(e) =>
                                          updateRow(id, (r) => {
                                            const nextDates = defaultDueDatesForCount(
                                              r.installmentCount,
                                              r.firstDueDate || defaultDueDate,
                                              r.installmentDueDates,
                                            );
                                            nextDates[idx] = e.target.value;
                                            return {
                                              ...r,
                                              installmentDueDates: nextDates,
                                              firstDueDate: nextDates[0] || r.firstDueDate,
                                            };
                                          })
                                        }
                                      />
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="currency-cell">
                            <strong>{money(totalPayablePaise)}</strong>
                            {(row.transportActive || row.hostelActive || oldDueP > 0) && (
                              <small>
                                {row.transportActive ? `Bus ${money(busP)} ` : ''}
                                {row.hostelActive ? `Hostel ${money(hostelP)} ` : ''}
                                {oldDueP > 0 ? `Old Due ${money(oldDueP)}` : ''}
                              </small>
                            )}
                          </td>

                          <td>
                            <div className="fee-row-actions">
                              <Button
                                type="button"
                                variant={row.dirty ? 'primary' : 'secondary'}
                                disabled={savingStudentId === id || saving}
                                onClick={() => void saveSingleRow(row)}
                              >
                                {savingStudentId === id ? 'Saving...' : 'Save'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {totalMatching > 50 && (
                <div className="pagination">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span>
                    Page {page} · {totalMatching.toLocaleString('en-IN')} matching students
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={page * 50 >= totalMatching || loading}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </LoadingOverlay>
      </Panel>
    </div>
  );
}
