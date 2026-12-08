import { lazy, Suspense } from 'react';
import { useTheme } from './hooks/useTheme.js';

const DMApp           = lazy(() => import('./components/DMApp.jsx'));
const PlayerView      = lazy(() => import('./components/PlayerView.jsx'));
const PlayerViewPopup = lazy(() => import('./components/PlayerViewPopup.jsx'));

// Detect player view via URL query params (?session=X&char=Y)
const urlParams  = new URLSearchParams(window.location.search);
const urlSession = urlParams.get('session');
const urlChar    = urlParams.get('char');
const IS_PLAYER  = Boolean(urlSession && urlChar);
const IS_POPUP   = IS_PLAYER && urlParams.get('mode') === 'popup';

function AppLoader() {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <i className="ph-bold ph-circle-notch text-[#8b6914] text-4xl animate-spin" />
        <p className="font-cinzel text-[#8b6914] text-sm">
          {IS_PLAYER ? 'Abriendo hoja de personaje…' : 'Preparando tablero de DM…'}
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <Suspense fallback={<AppLoader />}>
      {IS_PLAYER ? (
        IS_POPUP ? (
          <PlayerViewPopup
            sessionId={urlSession}
            shareToken={urlChar}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />
        ) : (
          <PlayerView
            sessionId={urlSession}
            shareToken={urlChar}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />
        )
      ) : (
        <DMApp isDark={isDark} onToggleTheme={toggleTheme} />
      )}
    </Suspense>
  );
}
