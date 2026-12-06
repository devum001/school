import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  Panel,
  SearchInput,
  EmptyState,
  LoadingOverlay,
  AppIcon,
} from '../../components/ui/Primitives';
import { onboardingApi } from '../../services/onboardingService';
import { productApi, type StudentRow } from '../../services/productService';
import type { SchoolAccess } from '../../services/schoolAccessService';
import { useRemote } from '../live/useRemote';
import { useSetupList } from '../setup/useSetupList';
import { LoadState, Paging } from '../setup/SetupControls';
import { downloadClassStudentTemplate } from '../../lib/studentTemplate';
import { orderedClasses, orderedSections } from '../../lib/schoolLabels';
import { loadClassFilter, saveClassFilter } from '../../lib/filterPersistence';
import DeleteDialog from '../../components/shared/DeleteDialog';
import LiveStudentImport from './LiveStudentImport';
import StudentRosterTable from './StudentRosterTable';
import LiveStudentForm from './LiveStudentForm';
export default function LiveStudents({
  access,
  yearId,
  classId,
  mode = 'directory',
  onChanged,
}: {
  access: SchoolAccess;
  yearId: string | null;
  classId?: string;
  mode?: 'directory' | 'new' | 'import';
  onChanged?: () => void;
}) {
  const load = useCallback(
    async (signal: AbortSignal) =>
      yearId ? productApi.studentContext(access.schoolId, yearId, signal) : null,
    [access.schoolId, yearId],
  );
  const state = useRemote(load);
  if (!yearId)
    return (
      <Panel title="Select an academic year">
        <Link to="/settings?tab=Years">Open academic years</Link>
      </Panel>
    );
  const loadingMessage =
    mode === 'new'
      ? 'Loading student admission form…'
      : mode === 'import'
        ? 'Loading student import…'
        : 'Loading students…';
  if (state.error)
    return (
      <Panel>
        <LoadState {...state} label={loadingMessage} retry={state.reload} />
      </Panel>
    );
  const fallbackSnapshot: Awaited<ReturnType<typeof onboardingApi.structure>> = {
    year: {
      id: yearId,
      schoolId: access.schoolId,
      name: 'Current academic year',
      start: '',
      end: '',
      status: 'active',
      revision: 0,
    },
    classes: [],
    children: [],
    truncated: false,
  };
  return (
    <StudentWorkspace
      key={`${yearId}:${classId ?? ''}:${mode}`}
      access={access}
      yearId={yearId}
      classId={classId}
      mode={mode}
      snapshot={state.data ?? fallbackSnapshot}
      contextLoading={state.loading || !state.data}
      onChanged={onChanged}
    />
  );
}
type StructureSnapshot = Awaited<ReturnType<typeof onboardingApi.structure>>;

function resolveStudentFilters(
  params: URLSearchParams,
  classId: string | undefined,
  filterScope: string,
  schoolId: string,
  yearId: string,
  snapshot: StructureSnapshot,
) {
  const persisted = loadClassFilter(filterScope, schoolId, yearId);
  const hasExplicitClass = params.has('classId') || params.has('class');
  const rawClass = params.has('classId')
    ? (params.get('classId') ?? '')
    : params.has('class')
      ? (params.get('class') ?? '')
      : classId
        ? classId
        : (persisted?.classId ?? '');
  const selectedClass =
    snapshot.classes.length > 0 && rawClass && !snapshot.classes.some((c) => c.id === rawClass)
      ? ''
      : rawClass;
  const rawSection = params.has('studentSection')
    ? params.get('studentSection') === 'none'
      ? ''
      : (params.get('studentSection') ?? '')
    : params.has('section')
      ? (params.get('section') ?? '')
      : hasExplicitClass
        ? ''
        : (persisted?.sectionId ?? '');
  const section =
    snapshot.children.length > 0 &&
    rawSection &&
    !snapshot.children.some((s) => s.classId === selectedClass && s.id === rawSection)
      ? ''
      : rawSection;
  return { selectedClass, section };
}

function StudentWorkspace({
  access,
  yearId,
  classId,
  mode,
  snapshot,
  contextLoading = false,
  onChanged,
}: {
  access: SchoolAccess;
  yearId: string;
  classId?: string;
  mode: string;
  contextLoading?: boolean;
  onChanged?: () => void;
  snapshot: StructureSnapshot;
}) {
  const [inlineImport, setInlineImport] = useState(false);
  const [params, setParams] = useSearchParams(),
    location = useLocation(),
    navigate = useNavigate();
  const filterScope = classId ? `settings-students:${classId}` : 'students';
  const { selectedClass, section } = resolveStudentFilters(
    params,
    classId,
    filterScope,
    access.schoolId,
    yearId,
    snapshot,
  );
  const search = params.get('studentSearch') ?? '';
  const load = useCallback(
    (signal: AbortSignal, after?: string) =>
      mode === 'new' || mode === 'import'
        ? Promise.resolve({ items: [], nextCursor: null, total: 0 })
        : productApi.students(access.schoolId, yearId, signal, {
            classId: selectedClass || undefined,
            sectionId: section || undefined,
            search,
            after,
          }),
    [access.schoolId, yearId, selectedClass, section, search, mode],
  );
  const orderedSnapshotClasses = orderedClasses(
    snapshot.classes.filter((c) => c.status === 'active' || c.id === selectedClass),
  );
  const current = snapshot.classes.find((c) => c.id === selectedClass),
    sections = orderedSections(
      snapshot.children.filter((c) => c.classId === selectedClass),
      orderedSnapshotClasses,
    );
  const returnParams = new URLSearchParams(params);
  if (!classId) {
    if (selectedClass) returnParams.set('classId', selectedClass);
    else returnParams.delete('classId');
    returnParams.delete('class');
  }
  if (section) returnParams.set('studentSection', section);
  else returnParams.delete('studentSection');
  returnParams.delete('section');
  const currentLocation = returnParams.toString()
    ? `${location.pathname}?${returnParams.toString()}`
    : location.pathname;
  const list = useSetupList(load),
    [adding, setAdding] = useState(false),
    [editing, setEditing] = useState<StudentRow | null>(null),
    [deleting, setDeleting] = useState<StudentRow | null>(null);
  const inlineAddInSettings = Boolean(classId) || location.pathname.startsWith('/settings');
  const manage =
    access.permissions.includes('students.manage') &&
    snapshot.year.status !== 'closed' &&
    !snapshot.truncated;
  const returnTo = params.get('returnTo'),
    destination =
      returnTo && /^\/(settings|students)(\?|$)/.test(returnTo) ? returnTo : '/students';
  const close = () => navigate(destination, { replace: true });
  const update = (key: string, value: string) => {
    if (key === 'classId') {
      saveClassFilter(filterScope, access.schoolId, yearId, { classId: value, sectionId: '' });
    } else if (key === 'studentSection') {
      saveClassFilter(filterScope, access.schoolId, yearId, {
        classId: selectedClass,
        sectionId: value,
      });
    }
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key === 'classId') {
        next.delete('class');
        next.delete('studentSection');
        next.delete('section');
        next.delete('import');
      } else if (key === 'studentSection' && selectedClass && !classId && !next.has('classId')) {
        next.set('classId', selectedClass);
      }
      return next;
    }, { flushSync: true });
  };
  const firstPage = list.first;
  const [searchDraft, setSearchDraft] = useState(search);
  const [previousSearch, setPreviousSearch] = useState(search);
  if (previousSearch !== search) {
    setPreviousSearch(search);
    setSearchDraft(search);
  }
  useEffect(() => {
    if (searchDraft === search) return;
    const timer = setTimeout(() => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (searchDraft) next.set('studentSearch', searchDraft);
          else next.delete('studentSearch');
          return next;
        },
        { replace: true },
      );
      firstPage();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchDraft, search, setParams, firstPage]);
  const closeImport = () => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('import');
      return next;
    }, { flushSync: true });
    setInlineImport(false);
    if (onChanged) onChanged();
    else list.reload();
  };
  const importer = (
    <LiveStudentImport
      schoolId={access.schoolId}
      yearId={yearId}
      name={current?.name ?? ''}
      sections={sections.filter((s) => s.status === 'active').map((s) => s.name)}
      close={mode === 'import' ? close : closeImport}
    />
  );
  if (mode === 'new')
    return contextLoading ? (
      <LoadingOverlay
        loading
        size="xl"
        label="Loading student admission form…"
        message="Loading student admission form…"
      >
        <Panel title="Add student" subtitle="Prepare student admission details.">
          <div style={{ minHeight: 220 }} />
        </Panel>
      </LoadingOverlay>
    ) : manage ? (
      <LiveStudentForm
        schoolId={access.schoolId}
        yearId={yearId}
        snapshot={snapshot}
        initialClassId={selectedClass}
        initialSectionId={params.get('sectionId') ?? ''}
        close={close}
        saved={close}
      />
    ) : (
      <Panel>Student management access is required.</Panel>
    );
  if (mode === 'import')
    return contextLoading ? (
      <LoadingOverlay
        loading
        size="xl"
        label="Loading student import…"
        message="Loading student import…"
      >
        <Panel title="Student import" subtitle="Prepare class student workbook import.">
          <div style={{ minHeight: 220 }} />
        </Panel>
      </LoadingOverlay>
    ) : manage ? (
      importer
    ) : (
      <Panel>Student management access is required.</Panel>
    );
  const loadingLabel = current ? `Loading ${current.name} students…` : 'Loading students…';
  const isBusy = contextLoading || list.loading;
  return (
    <>
      <LoadingOverlay loading={isBusy} size="xl" label={loadingLabel} message={loadingLabel}>
        <Panel
          title={current ? `${current.name} students` : 'Student directory'}
          subtitle={`${snapshot.year.name} · ${list.data?.total ?? 0} saved enrollments`}
          action={
            <div className="panel-header-actions staff-header-toolbar">
              <div className="staff-filters-row">
                <select
                  className="staff-select-filter"
                  aria-label="Filter by class"
                  value={selectedClass}
                  onChange={(e) => update('classId', e.target.value)}
                >
                  {!classId && <option value="">All classes</option>}
                  {orderedSnapshotClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {mode === 'directory' && (
                  <select
                    className="staff-select-filter"
                    aria-label="Filter by section"
                    disabled={!selectedClass}
                    value={section}
                    onChange={(e) => update('studentSection', e.target.value)}
                  >
                    <option value="">All sections</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.status === 'archived' ? ' (archived)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {mode === 'directory' && (
                <div className="staff-search-input">
                  <SearchInput
                    value={searchDraft}
                    onChange={setSearchDraft}
                    placeholder="Search class students…"
                  />
                </div>
              )}
              {manage && (
                <div className="staff-header-buttons">
                  {current && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        downloadClassStudentTemplate(
                          current.name,
                          sections.filter((s) => s.status === 'active').map((s) => s.name),
                        )
                      }
                    >
                      <AppIcon name="download" size={16} />
                      Sample
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setInlineImport(true)}>
                    <AppIcon name="upload" size={16} />
                    Import Excel (.xlsx)
                  </Button>
                  {inlineAddInSettings ? (
                    <Button onClick={() => setAdding(true)}>
                      Add student
                    </Button>
                  ) : (
                    <Link
                      className="button primary"
                      to={'/students/new?' + new URLSearchParams({ year: yearId, classId: selectedClass, sectionId: section === 'none' ? '' : section, returnTo: currentLocation }).toString()}
                    >
                      Add student
                    </Link>
                  )}
                </div>
              )}
            </div>
          }
        >
          {list.error && <LoadState {...list} loading={false} retry={list.reload} />}
          {!list.error && (
            <>
              {list.data && list.data.items.length === 0 && !list.loading ? (
                <EmptyState
                  title="No matching students"
                  description="Add a student or import the class Excel workbook."
                />
              ) : (
                <StudentRosterTable
                  studentHref={(id) =>
                    `/students/${id}?${new URLSearchParams({
                      year: yearId,
                      returnTo: currentLocation,
                    }).toString()}`
                  }
                  rows={[...(list.data?.items ?? [])]
                    .sort((a, b) =>
                      a.student.name.localeCompare(b.student.name, undefined, { sensitivity: 'base' }),
                    )
                    .map((r) => ({
                    id: r.id,
                    studentId: r.student.id,
                    name: r.student.name,
                    code: r.student.code,
                    className: r.className,
                    sectionName: r.sectionName,
                    rollNumber: r.rollNumber,
                    status: r.status,
                  }))}
                  onEdit={
                    manage && list.data
                      ? (id) => setEditing(list.data!.items.find((r) => r.id === id)!)
                      : undefined
                  }
                  onDelete={
                    manage && list.data
                      ? (id) => setDeleting(list.data!.items.find((r) => r.id === id)!)
                      : undefined
                  }
                />
              )}
              {list.data && <Paging {...list} nextCursor={list.data.nextCursor} />}
            </>
          )}
        </Panel>
      </LoadingOverlay>
      {manage && (inlineImport || params.has('import')) && importer}
      {adding && (
        <LiveStudentForm
          schoolId={access.schoolId}
          yearId={yearId}
          snapshot={snapshot}
          initialClassId={selectedClass}
          initialSectionId={section === 'none' ? '' : section}
          presentation="dialog"
          close={() => setAdding(false)}
          saved={() => {
            setAdding(false);
            if (onChanged) onChanged();
            else list.reload();
          }}
        />
      )}
      {editing && (
        <LiveStudentForm
          schoolId={access.schoolId}
          yearId={yearId}
          snapshot={snapshot}
          existing={editing}
          presentation={inlineAddInSettings ? 'dialog' : 'page'}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            if (onChanged) onChanged();
            else list.reload();
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          title={`Delete ${deleting.student.name}?`}
          description="Permanently delete this student's profile and enrollments in every academic year. The audit entry is retained."
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await productApi.deleteStudent(access.schoolId, yearId, deleting.student);
            if (onChanged) onChanged();
            else list.reload();
          }}
        />
      )}
    </>
  );
}
