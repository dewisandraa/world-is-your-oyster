import { useEffect, useState } from 'react';
import { PATH_META } from '../../shared/constants.js';
import type { FuturePath, PathId, VideoJobState } from '../../shared/types.js';
import { PathCard } from './PathCard.js';

interface ResultsScreenProps {
  paths: [FuturePath, FuturePath, FuturePath];
  videoJobs: Record<PathId, VideoJobState>;
  videoUrls: Record<PathId, string | null>;
  onRetryClip: (path: FuturePath) => void;
}

export function ResultsScreen({
  paths,
  videoJobs,
  videoUrls,
  onRetryClip,
}: ResultsScreenProps) {
  const [pickedMomentId, setPickedMomentId] = useState<PathId | null>(null);

  useEffect(() => {
    setPickedMomentId(null);
  }, [paths]);

  const pickedPath = pickedMomentId
    ? paths.find((p) => p.id === pickedMomentId) ?? null
    : null;

  return (
    <section
      className="results-screen"
      aria-label="Your three revealed paths"
    >
      <div className="equal-paths-grid">
        {paths.map((path) => (
          <PathCard
            key={path.id}
            path={path}
            job={videoJobs[path.id]}
            videoUrl={videoUrls[path.id]}
            onRetryClip={onRetryClip}
          />
        ))}
      </div>

      {/* Post-results reflection question */}
      <div
        className="torn-card wash-pond-form moment-reflection-card"
        aria-labelledby="moment-question-heading"
      >
        <h2 id="moment-question-heading" className="moment-question-title">
          Which moment would you want more of in your week?
        </h2>

        <div
          className="moment-choices-grid"
          role="group"
          aria-label="Moments from your three videos"
        >
          {paths.map((path) => {
            const meta = PATH_META[path.id];
            const isPicked = pickedMomentId === path.id;
            return (
              <button
                key={path.id}
                type="button"
                className={`moment-choice-btn ${isPicked ? 'is-picked' : ''}`}
                aria-pressed={isPicked}
                onClick={() =>
                  setPickedMomentId((prev) =>
                    prev === path.id ? null : path.id,
                  )
                }
              >
                <span className="moment-choice-tag">
                  <span
                    className="life-dot"
                    style={{ backgroundColor: meta.accentColor }}
                    aria-hidden="true"
                  />
                  {meta.label}
                </span>
                <span className="moment-choice-text">{path.momentChoice}</span>
              </button>
            );
          })}
        </div>

        {pickedPath && (
          <div
            className="picked-lantern-banner moment-response"
            aria-live="polite"
          >
            <div className="picked-lantern-badge">
              <span className="lantern-glow-dot" aria-hidden="true" />
              <span>
                {PATH_META[pickedPath.id].label} — {pickedPath.title}
              </span>
            </div>
            <p className="picked-lantern-text">{pickedPath.momentReflection}</p>
            <p className="moment-next-step">
              <strong>Try this week:</strong> {pickedPath.momentNextStep}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
