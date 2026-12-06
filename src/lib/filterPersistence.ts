export type PersistedClassFilter = {
  classId: string;
  sectionId: string;
  status?: string;
  search?: string;
};

const PREFIX = 'schoolwell:class-filter:';
const memoryFallback = new Map<string, PersistedClassFilter>();

function storageKey(scope: string, schoolId: string, yearId: string): string {
  return `${PREFIX}${scope}:${schoolId || 'default'}:${yearId || 'default'}`;
}

export function loadClassFilter(
  scope: string,
  schoolId: string,
  yearId: string,
): PersistedClassFilter | null {
  const key = storageKey(scope, schoolId, yearId);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedClassFilter> | null;
        if (parsed && typeof parsed.classId === 'string') {
          return {
            classId: parsed.classId,
            sectionId: typeof parsed.sectionId === 'string' ? parsed.sectionId : '',
            ...(typeof parsed.status === 'string' ? { status: parsed.status } : {}),
            ...(typeof parsed.search === 'string' ? { search: parsed.search } : {}),
          };
        }
      }
    }
  } catch {
    // Fallback to memory map
  }
  return memoryFallback.get(key) ?? null;
}

export function saveClassFilter(
  scope: string,
  schoolId: string,
  yearId: string,
  value: PersistedClassFilter,
): void {
  const key = storageKey(scope, schoolId, yearId);
  const sanitized: PersistedClassFilter = {
    classId: value.classId,
    sectionId: value.sectionId,
    ...(value.status !== undefined ? { status: value.status } : {}),
    ...(value.search !== undefined ? { search: value.search } : {}),
  };
  memoryFallback.set(key, sanitized);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, JSON.stringify(sanitized));
    }
  } catch {
    // Memory fallback already saved
  }
}

export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return null;
  }
  try {
    const url = new URL(value, 'https://schoolwell.local');
    if (url.origin !== 'https://schoolwell.local') return null;
    if (!/^\/(students|fees|attendance|academics|classes|settings)(\/|$)/.test(url.pathname)) {
      return null;
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function returnBackLabel(path: string | null | undefined): string {
  if (!path) return 'Student directory';
  if (path.startsWith('/fees')) return 'Back to student fees';
  if (path.startsWith('/attendance')) return 'Back to attendance';
  if (path.startsWith('/academics')) return 'Back to class results';
  if (path.startsWith('/settings')) return 'Back to class students';
  if (path.startsWith('/classes')) return 'Back to classes';
  return 'Student directory';
}
