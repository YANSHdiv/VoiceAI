import { LifeBuoy, RotateCcw, CheckSquare } from 'lucide-react';
import type { SessionStatus } from '../../shared/types';

interface ResidentCardProps {
  status: SessionStatus;
  hasStudentMessages: boolean;
  isGeneratingFeedback: boolean;
  onTriggerHelp: () => void;
  onEndSession: () => void;
  onRestartSession: () => void;
}

export function ResidentCard({
  status,
  hasStudentMessages,
  isGeneratingFeedback,
  onTriggerHelp,
  onEndSession,
  onRestartSession,
}: ResidentCardProps) {
  const isPaused = status === 'paused';
  const isCompleted = status === 'completed';

  return (
    <aside className="sidebar-column" aria-label="Resident information and session controls">
      <section className="card" aria-labelledby="resident-info-heading">
        <div className="resident-header">
          <div className="resident-avatar" aria-hidden="true">
            M
          </div>
          <div>
            <h2 id="resident-info-heading" className="resident-name">
              Margaret
            </h2>
            <p className="resident-meta">Age 82 &middot; Care Home Resident</p>
          </div>
        </div>

        <dl className="resident-details">
          <div className="resident-detail-row">
            <dt>Scenario</dt>
            <dd>Reluctant to have a shower</dd>
          </div>
          <div className="resident-detail-row">
            <dt>Context</dt>
            <dd>
              Margaret has mild memory loss, values her independence and privacy, and
              may occasionally repeat a concern or forget a minor detail.
            </dd>
          </div>
        </dl>
      </section>

      <div className="tip-box">
        <strong>Practice Objective</strong>
        Focus on calm communication, genuine consent, and personal dignity. Helping
        Margaret feel heard is more important than persuading her to shower.
      </div>

      <section className="card sidebar-actions" aria-label="Session controls">
        <button
          type="button"
          className="btn btn--help"
          onClick={onTriggerHelp}
          disabled={isPaused || isCompleted}
        >
          <LifeBuoy size={17} aria-hidden="true" />
          Help / Speak to Trainer
        </button>

        <button
          type="button"
          className="btn btn--primary"
          onClick={onEndSession}
          disabled={
            isCompleted || isPaused || !hasStudentMessages || isGeneratingFeedback
          }
        >
          <CheckSquare size={17} aria-hidden="true" />
          {isGeneratingFeedback ? 'Generating Feedback...' : 'End Session'}
        </button>

        <button type="button" className="btn" onClick={onRestartSession}>
          <RotateCcw size={17} aria-hidden="true" />
          Restart Session
        </button>
      </section>
    </aside>
  );
}
