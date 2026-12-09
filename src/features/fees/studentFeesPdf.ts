import { downloadTablePdf } from '../../lib/tablePdf';
import { money } from '../../lib/config';
import { formatCalendarDate, titleCase } from '../../lib/displayFormat';
import {
  feeApi,
  type FeeContext,
  type FeeFilters,
  type FeeStudentRow,
} from '../../services/feeService';

const columns = [
  ['Student', 158],
  ['Class / section', 122],
  ['Yearly fee', 80],
  ['Old dues', 73],
  ['Paid this year', 87],
  ['Outstanding', 89],
  ['Next due', 82],
  ['Status', 95],
] as const;
export async function downloadStudentFeesPdf(
  schoolId: string,
  context: FeeContext,
  filters: Omit<FeeFilters, 'page'>,
) {
  const rows: FeeStudentRow[] = [];
  for (let page = 1; ; page++) {
    const result = await feeApi.directory(schoolId, { ...filters, page });
    rows.push(...result.items);
    if (page * result.pageSize >= result.total) break;
    if (!result.items.length) throw new Error('The fee list changed. Retry the download.');
  }
  if (!rows.length) return false;

  const year = context.years.find(({ id }) => id === filters.yearId)?.name;
  const className = context.classes.find(({ id }) => id === filters.classId)?.name;
  const sectionName = context.sections.find(({ id }) => id === filters.sectionId)?.name;
  const scope = [year, className ?? 'All classes', sectionName ?? 'All sections']
    .filter(Boolean)
    .join(' · ');
  const classNames = new Map(context.classes.map(({ id, name }) => [id, name]));
  const sectionNames = new Map(context.sections.map(({ id, name }) => [id, name]));
  const filename = `student-fees-${[year, className ?? 'all-classes', sectionName ?? 'all-sections']
    .filter(Boolean)
    .join('-')
    .replace(/[\\/:*?"<>|\s]+/g, '-')}.pdf`;
  await downloadTablePdf(
    {
      schoolName: context.schoolName,
      title: 'Student Fees',
      scope,
      rowLabel: 'students',
      columns,
      rows: rows.map((row) => {
        const className = classNames.get(row.enrollment?.classId ?? '');
        const sectionName = sectionNames.get(row.enrollment?.sectionId ?? '');
        const values = [
          titleCase(row.name),
          className
            ? [className, sectionName].filter(Boolean).join(' / ')
            : 'No current enrollment',
          row.configured ? money(row.net) : 'Not set',
          money(row.oldDues),
          money(row.paid),
          money(row.outstanding),
          row.nextDue ? formatCalendarDate(row.nextDue) : '–',
          row.pending
            ? 'Setup pending'
            : row.overdue
              ? 'Overdue'
              : row.outstanding
                ? 'Pending'
                : row.configured
                  ? 'Paid'
                  : 'No fee account',
        ];
        return { values, detail: row.guardianName ? titleCase(row.guardianName) : '' };
      }),
    },
    filename,
  );
  return true;
}
