import { RotateCcw } from 'lucide-react';
import type { SessionFeedback } from '../../shared/types';

interface FeedbackPanelProps {
  feedback: SessionFeedback;
  onRestart: () => void;
}

export function FeedbackPanel({ feedback, onRestart }: FeedbackPanelProps) {
  return (
    <section className="card feedback-card" aria-labelledby="feedback-heading">
      <div className="feedback-header">
        <div>
          <h2 id="feedback-heading" className="feedback-title">
            Session Feedback
          </h2>
          <p className="helper-hint">
            Evaluated from your conversation transcript (
            {feedback.mode === 'gemini' ? 'Gemini analysis' : 'local transcript analysis'}).
          </p>
        </div>

        <button type="button" className="btn btn--primary" onClick={onRestart}>
          <RotateCcw size={16} aria-hidden="true" />
          New Session
        </button>
      </div>

      <div className="feedback-grid">
        <article className="feedback-item">
          <h3>1. Communication</h3>
          <p>
            <strong>Observation:</strong> {feedback.communication.observation}
          </p>
          <p>
            <strong>Suggestion:</strong> {feedback.communication.suggestion}
          </p>
        </article>

        <article className="feedback-item">
          <h3>2. Consent</h3>
          <p>
            <strong>Observation:</strong> {feedback.consent.observation}
          </p>
          <p>
            <strong>Suggestion:</strong> {feedback.consent.suggestion}
          </p>
        </article>

        <article className="feedback-item">
          <h3>3. Dignity</h3>
          <p>
            <strong>Observation:</strong> {feedback.dignity.observation}
          </p>
          <p>
            <strong>Suggestion:</strong> {feedback.dignity.suggestion}
          </p>
        </article>
      </div>

      <div className="feedback-overall">
        <strong>Overall takeaway:</strong> {feedback.overall}
      </div>
    </section>
  );
}
