import { useEffect } from 'react';
import { HashRouter, MemoryRouter, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { inArtifact, monitorOnly, planOnly } from './data/env';
import { StoreProvider } from './data/store';
import { CelebrationProvider } from './components/Celebrations';
import { Home } from './screens/Home';
import { KidScreen } from './screens/KidScreen';
import { Monitor } from './screens/Monitor';
import { Parent } from './screens/Parent';
import { Stundenplan } from './screens/Stundenplan';

// Im Claude-Artifact sind nur einfache Anker wie #monitor erlaubt.
// Darum dort MemoryRouter + Übersetzung: #monitor, #eltern, #kind-elia
function initialPath() {
  const h = location.hash.replace(/^#/, '');
  if (h === 'monitor') return '/monitor';
  if (h === 'eltern') return '/eltern';
  if (h === 'stundenplan') return '/stundenplan';
  if (h.startsWith('kind-')) return '/kind/' + h.slice(5);
  return '/';
}

function HashMirror() {
  const loc = useLocation();
  useEffect(() => {
    const p = loc.pathname;
    const name = p === '/monitor' ? 'monitor' : p === '/eltern' ? 'eltern' : p === '/stundenplan' ? 'stundenplan' : p.startsWith('/kind/') ? 'kind-' + p.slice(6) : '';
    try {
      history.replaceState(null, '', name ? '#' + name : location.pathname + location.search);
    } catch {
      /* ignorieren */
    }
  }, [loc.pathname]);
  return null;
}

function AppRoutes() {
  return (
    <>
      {inArtifact && <HashMirror />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/kind/:id" element={<KidScreen />} />
        <Route path="/monitor" element={<Monitor />} />
        <Route path="/eltern" element={<Parent />} />
        <Route path="/stundenplan" element={<Stundenplan />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <CelebrationProvider>
        {planOnly ? (
          <MemoryRouter initialEntries={['/monitor']}>
            <Routes>
              <Route path="*" element={<Monitor only="plan" />} />
            </Routes>
          </MemoryRouter>
        ) : monitorOnly ? (
          <MemoryRouter initialEntries={['/monitor']}>
            <Routes>
              <Route path="*" element={<Monitor />} />
            </Routes>
          </MemoryRouter>
        ) : inArtifact ? (
          <MemoryRouter initialEntries={[initialPath()]}>
            <AppRoutes />
          </MemoryRouter>
        ) : (
          <HashRouter>
            <AppRoutes />
          </HashRouter>
        )}
      </CelebrationProvider>
    </StoreProvider>
  );
}
