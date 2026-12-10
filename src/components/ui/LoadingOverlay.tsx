import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppLoader, type AppLoaderSize } from './app-loader/AppLoader';
import './app-loader/app-loader.css';

export interface LoadingOverlayProps {
  loading: boolean;
  size?: AppLoaderSize;
  label?: string;
  message?: string;
  children: ReactNode;
  className?: string;
  local?: boolean;
}

interface LoaderEntry {
  label: string;
  message: string;
}

interface WorkspaceLoadingContextValue {
  setEntry: (id: string, entry: LoaderEntry | null) => void;
}

const WorkspaceLoadingContext = createContext<WorkspaceLoadingContextValue | null>(null);

// Avoid flashing a loader for cached/fast reads. Ready content is never held back.
function useDelayedLoading(loading: boolean) {
  const [visible, setVisible] = useState(false);
  const [previous, setPrevious] = useState(loading);
  if (previous !== loading) {
    setPrevious(loading);
    setVisible(false);
  }
  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(timer);
  }, [loading]);
  return loading && visible;
}

export function WorkspaceLoadingBoundary({
  routeLoading = false,
  defaultMessage = 'Loading workspace…',
  children,
}: {
  routeLoading?: boolean;
  defaultMessage?: string;
  children: ReactNode;
}) {
  const entriesRef = useRef<Map<string, LoaderEntry>>(new Map());
  const [snapshot, setSnapshot] = useState<{ active: boolean; label: string; message: string }>({
    active: routeLoading,
    label: defaultMessage,
    message: defaultMessage,
  });

  const sync = useCallback(() => {
    const values = Array.from(entriesRef.current.values());
    const latest = values[values.length - 1];
    setSnapshot((prev) => {
      const nextActive = values.length > 0;
      const nextLabel = latest?.label ?? prev.label;
      const nextMessage = latest?.message ?? prev.message;
      if (prev.active === nextActive && prev.label === nextLabel && prev.message === nextMessage) {
        return prev;
      }
      return {
        active: nextActive,
        label: nextLabel,
        message: nextMessage,
      };
    });
  }, []);

  const setEntry = useCallback(
    (id: string, entry: LoaderEntry | null) => {
      if (entry) {
        entriesRef.current.set(id, entry);
      } else {
        entriesRef.current.delete(id);
      }
      sync();
    },
    [sync],
  );

  const contextValue = useMemo<WorkspaceLoadingContextValue>(() => ({ setEntry }), [setEntry]);

  const rawLoading = routeLoading || snapshot.active;
  const visible = useDelayedLoading(rawLoading);
  const displayLabel = snapshot.active ? snapshot.label : defaultMessage;
  const displayMessage = snapshot.active ? snapshot.message : defaultMessage;

  return (
    <WorkspaceLoadingContext.Provider value={contextValue}>
      <div
        className={`loading-overlay-host workspace-loading-host ${rawLoading ? 'is-loading' : ''} ${visible ? 'is-loader-visible' : ''}`.trim()}
        aria-busy={rawLoading}
      >
        <div className="loading-overlay-content" inert={rawLoading}>
          {children}
        </div>
        {visible && (
          <div className="loading-overlay-layer workspace-centered-loader">
            <AppLoader size="xl" label={displayLabel} message={displayMessage} />
          </div>
        )}
      </div>
    </WorkspaceLoadingContext.Provider>
  );
}

export function useWorkspaceLoading(
  loading: boolean,
  label = 'Loading…',
  message?: string,
): boolean {
  const ctx = useContext(WorkspaceLoadingContext);
  const id = useId();
  useEffect(() => {
    if (!ctx) return;
    if (loading) {
      ctx.setEntry(id, { label, message: message ?? label });
    } else {
      ctx.setEntry(id, null);
    }
    return () => {
      ctx.setEntry(id, null);
    };
  }, [ctx, id, loading, label, message]);
  return Boolean(ctx);
}

export function LoadingOverlay({
  loading,
  size = 'xl',
  label = 'Loading',
  message,
  children,
  className = '',
  local = false,
}: LoadingOverlayProps) {
  const ctx = useContext(WorkspaceLoadingContext);
  const id = useId();
  const delegateToWorkspace = Boolean(ctx) && !local;

  useEffect(() => {
    if (!delegateToWorkspace || !ctx) return;
    if (loading) {
      ctx.setEntry(id, { label, message: message ?? label });
    } else {
      ctx.setEntry(id, null);
    }
    return () => {
      ctx.setEntry(id, null);
    };
  }, [delegateToWorkspace, ctx, id, loading, label, message]);

  const visible = useDelayedLoading(loading && !delegateToWorkspace);

  if (delegateToWorkspace) {
    return className ? <div className={className}>{children}</div> : <>{children}</>;
  }

  return (
    <div
      className={`loading-overlay-host ${loading ? 'is-loading' : ''} ${visible ? 'is-loader-visible' : ''} ${className}`.trim()}
      aria-busy={loading}
    >
      <div className="loading-overlay-content" inert={loading}>
        {children}
      </div>
      {visible && (
        <div className="loading-overlay-layer">
          <AppLoader size={size} label={label} message={message ?? label} />
        </div>
      )}
    </div>
  );
}

export default LoadingOverlay;
