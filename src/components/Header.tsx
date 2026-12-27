import type { ResponseMode, SessionStatus } from '../../shared/types';

interface HeaderProps {
  status: SessionStatus;
  mode: ResponseMode;
}

const STATUS_LABELS: Record<SessionStatus, string> = {
  ready: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  paused: 'Paused',
  completed: 'Completed',
};

export function Header({ status, mode }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-group">
          <h1 className="brand-title">Margaret</h1>
          <p className="brand-subtitle">Elderly Care Communication Practice</p>
        </div>

        <div className="header-badges">
          <span
            className={`mode-pill ${
              mode === 'gemini' ? 'mode-pill--gemini' : 'mode-pill--fallback'
            }`}
            title={
              mode === 'gemini'
                ? 'Powered by server-side Gemini API'
                : 'Running in local rule-based demo fallback mode'
            }
          >
            {mode === 'gemini' ? 'AI Agent: Gemini' : 'Demo Fallback Mode'}
          </span>

          <span
            className={`status-pill status-pill--${status}`}
            role="status"
            aria-live="polite"
            aria-label={`Session status: ${STATUS_LABELS[status]}`}
          >
            <span className="status-dot" aria-hidden="true" />
            {STATUS_LABELS[status]}
          </span>
        </div>
      </div>
    </header>
  );
}
