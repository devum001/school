import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import AppShell from '../../src/components/layout/AppShell';
import { LoadingOverlay, WorkspaceLoadingBoundary } from '../../src/components/ui/LoadingOverlay';
function ReadyRoute() {
  const location = useLocation();
  return (
    <>
      <p data-testid="current-route">
        {location.pathname}
        {location.search}
      </p>
      <Link to="/teachers?tab=Attendance">Attendance tab</Link>
    </>
  );
}
function Fixture() {
  const [loading, setLoading] = useState(false);
  const [second, setSecond] = useState(false);
  const local = new URLSearchParams(location.search).has('local');
  const shell = new URLSearchParams(location.search).has('shell');
  const content = (
    <>
      <LoadingOverlay loading={loading} label="First request" local={local}>
        <button>Loaded action</button>
      </LoadingOverlay>
      {!local && (
        <LoadingOverlay loading={second} label="Second request">
          <p>Second panel</p>
        </LoadingOverlay>
      )}
    </>
  );
  return (
    <>
      <button onClick={() => setLoading(true)}>Start first</button>
      <button onClick={() => setLoading(false)}>Finish first</button>
      <button onClick={() => setSecond(true)}>Start second</button>
      <button onClick={() => setSecond(false)}>Finish second</button>
      {shell ? (
        <MemoryRouter initialEntries={['/students']}>
          <Routes>
            <Route
              element={
                <AppShell
                  school={{ name: 'Test school' }}
                  user={{ name: 'Admin', detail: 'Admin' }}
                  preferences={{ language: 'English', landingPage: 'Dashboard' }}
                  attentionCount={0}
                  topbar={null}
                />
              }
            >
              <Route
                path="*"
                element={
                  <>
                    {content}
                    <ReadyRoute />
                  </>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      ) : local ? (
        content
      ) : (
        <WorkspaceLoadingBoundary>{content}</WorkspaceLoadingBoundary>
      )}
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Fixture />
  </StrictMode>,
);
