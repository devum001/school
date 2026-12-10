import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { liveSchoolCalendar, type SchoolCalendar } from '../../services/schoolCalendarService';
import { isCancelled } from '../../services/apiService';

export function useSchoolCalendar(schoolId: string, enabled: boolean) {
  const source = useMemo(() => liveSchoolCalendar(schoolId), [schoolId]);
  const [data, setData] = useState<SchoolCalendar>();
  const [error, setError] = useState('');
  const current = useRef<SchoolCalendar | undefined>(undefined);
  const saving = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(
    async (signal: AbortSignal) => {
      if (saving.current) return;
      const request = ++generation.current;
      try {
        const result = await source.load(signal);
        if (signal.aborted || request !== generation.current) return;
        current.current = result;
        setData(result);
        setError('');
      } catch (err) {
        if (!signal.aborted && request === generation.current && !isCancelled(err))
          setError(err instanceof Error ? err.message : 'Unable to load school holidays.');
      }
    },
    [source],
  );
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const reload = () => {
      if (document.visibilityState !== 'hidden') void refresh(controller.signal);
    };
    reload();
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', reload);
    const interval = window.setInterval(reload, 60000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [enabled, refresh]);
  const save = async (holidays: string[], titles: Record<string, string>) => {
    if (!current.current || current.current.schoolId !== schoolId)
      throw new Error('Wait for the school calendar to load before saving.');
    if (saving.current) throw new Error('A calendar change is already being saved.');
    saving.current = true;
    generation.current++;
    try {
      const result = await source.save(current.current.revision, holidays, titles);
      current.current = result;
      setData(result);
      setError('');
    } catch (err) {
      saving.current = false;
      await refresh(new AbortController().signal);
      throw err;
    } finally {
      saving.current = false;
    }
  };
  return {
    data,
    error,
    loading: !data && !error,
    titles: useMemo(
      () => Object.fromEntries((data?.holidayTitles ?? []).map(({ date, title }) => [date, title])),
      [data],
    ),
    save,
    reload: () => {
      void refresh(new AbortController().signal);
    },
  };
}
