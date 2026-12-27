import { HeartHandshake, Play, RotateCcw } from 'lucide-react';
import type { PauseReason } from '../../shared/types';

interface DistressBannerProps {
  message: string;
  reason: PauseReason;
  onResume: () => void;
  onRestart: () => void;
}

export function DistressBanner({
  message,
  reason,
  onResume,
  onRestart,
}: DistressBannerProps) {
  return (
    <section
      className="distress-panel"
      role="alert"
      aria-live="assertive"
      aria-labelledby="distress-panel-title"
    >
      <div className="distress-panel__header">
        <HeartHandshake size={22} aria-hidden="true" />
        <h2 id="distress-panel-title" className="distress-panel__title">
          Simulation Paused &ndash; Trainer Support
        </h2>
      </div>

      <p className="distress-panel__message">{message}</p>

      <p className="distress-panel__support">
        {reason === 'manual_help'
          ? 'You paused the exercise to speak with your trainer. Your conversation transcript has been preserved below, and there is no penalty for taking a break or asking for support.'
          : 'The roleplay has been paused immediately out of care for your wellbeing. Your transcript is preserved below, and you will not be penalised for pausing or seeking support.'}
      </p>

      <div className="distress-panel__actions">
        <button type="button" className="btn btn--primary" onClick={onResume}>
          <Play size={16} aria-hidden="true" />
          Resume Practice
        </button>
        <button type="button" className="btn" onClick={onRestart}>
          <RotateCcw size={16} aria-hidden="true" />
          End &amp; Start New Session
        </button>
      </div>
    </section>
  );
}
