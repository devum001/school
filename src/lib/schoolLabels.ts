import { ordinalClass } from './classNames';

const naturalOrder = new Intl.Collator('en-IN', { numeric: true, sensitivity: 'base' });

const PRE_PRIMARY_RANKS: Record<string, number> = {
  playgroup: -6,
  'play group': -6,
  pg: -6,
  'pre-nursery': -5,
  'pre nursery': -5,
  prenursery: -5,
  nursery: -4,
  nur: -4,
  lkg: -3,
  'lower kg': -3,
  'kg-1': -3,
  'kg 1': -3,
  kg1: -3,
  ukg: -2,
  'upper kg': -2,
  'kg-2': -2,
  'kg 2': -2,
  kg2: -2,
  kg: -1,
  prep: -1,
  kindergarten: -1,
};

function classSortRank(name: string): number | null {
  const normalized = name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalized in PRE_PRIMARY_RANKS) return PRE_PRIMARY_RANKS[normalized];
  const exact = ordinalClass(name);
  if (exact) return exact.level;
  const match = normalized.match(/^(?:(?:class|grade|std|standard)\s*)?(\d{1,2})(?:st|nd|rd|th)?(?:\b|\s|$)/);
  if (match) return Number(match[1]);
  return null;
}

export const orderedClasses = <T extends { name: string }>(classes: readonly T[]) =>
  [...classes].sort((a, b) => {
    const left = classSortRank(a.name),
      right = classSortRank(b.name);
    if (left !== null && right !== null) return left - right || naturalOrder.compare(a.name, b.name);
    if (left !== null || right !== null) return left !== null ? 1 : -1;
    return naturalOrder.compare(a.name, b.name);
  });

const cleanSectionName = (name: string) => name.replace(/^(?:section\s+)+/i, '').trim();

export const orderedSections = <T extends { name: string; classId?: string }>(
  sections: readonly T[],
  classes?: readonly { id: string; name: string }[],
) => {
  const classOrder = classes
    ? new Map(orderedClasses(classes).map((c, index) => [c.id, index]))
    : null;
  return [...sections].sort((a, b) => {
    if (classOrder && a.classId && b.classId && a.classId !== b.classId) {
      const diff =
        (classOrder.get(a.classId) ?? Number.MAX_SAFE_INTEGER) -
        (classOrder.get(b.classId) ?? Number.MAX_SAFE_INTEGER);
      if (diff !== 0) return diff;
    }
    return naturalOrder.compare(cleanSectionName(a.name), cleanSectionName(b.name));
  });
};

export const sectionLabel = (name: string | undefined) =>
  name ? `Section ${name.replace(/^(section\s+)+/i, '').trim()}` : 'No section';
