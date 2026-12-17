import { Component, lazy, Suspense } from 'react';
import { useTheme } from './hooks/useTheme.js';

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    this.setState({ info });
    console.error('[AppErrorBoundary]', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#1a1008] text-[#f2e0b6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border-2 border-[#b91c1c] bg-[#24150c] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2 text-[#fca5a5] font-cinzel font-bold text-base">
              <i className="ph-bold ph-warning-circle text-xl"></i>
              <span>Se produjo un error en esta vista</span>
            </div>
            <pre className="text-xs bg-[#120a05] border border-[#8b6914]/40 rounded-lg p-3 overflow-x-auto text-[#fde68a] whitespace-pre-wrap">
              {String(this.state.error?.stack || this.state.error?.message || this.state.error)}
            </pre>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ error: null, info: null })}
                className="px-3 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-xs font-bold"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] border border-[#8b6914]/50 text-xs font-bold"
              >
                Recargar página
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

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
    <AppErrorBoundary>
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
    </AppErrorBoundary>
  );
}
