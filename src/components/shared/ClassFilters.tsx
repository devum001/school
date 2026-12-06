import { useSchool } from '../../app/useSchool';
import { orderedClasses, orderedSections, sectionLabel } from '../../lib/schoolLabels';
export function ClassFilters({
  classId,
  sectionId,
  onClassChange,
  onSectionChange,
  allowAll = true,
}: {
  classId: string;
  sectionId?: string;
  onClassChange: (v: string) => void;
  onSectionChange?: (v: string) => void;
  allowAll?: boolean;
}) {
  const state = useSchool();
  const classes = orderedClasses(state.classes);
  const sections = orderedSections(
    state.sections.filter((s) => !classId || s.classId === classId),
    classes,
  );
  return (
    <>
      <label className="filter-label">
        <span>Class</span>
        <select aria-label="Class" value={classId} onChange={(e) => onClassChange(e.target.value)}>
          {allowAll && <option value="">All classes</option>}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {onSectionChange && (
        <label className="filter-label">
          <span>Section</span>
          <select
            aria-label="Section"
            value={sectionId}
            onChange={(e) => onSectionChange(e.target.value)}
          >
            {allowAll && <option value="">All sections</option>}
            {!allowAll && !sections.some((s) => s.classId === classId) && (
              <option value="">Whole class · no sections</option>
            )}
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {!classId ? `${classes.find((c) => c.id === s.classId)?.name} · ` : ''}
                {sectionLabel(s.name)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
