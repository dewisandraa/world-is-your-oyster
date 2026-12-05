import { PATH_META } from '../../shared/constants.js';
import type { FuturePath, VideoJobState } from '../../shared/types.js';
import { PondVideoPlayer } from './PondVideoPlayer.js';

interface PathCardProps {
  path: FuturePath;
  job: VideoJobState;
  videoUrl: string | null;
  onRetryClip: (path: FuturePath) => void;
}

export function PathCard({
  path,
  job,
  videoUrl,
  onRetryClip,
}: PathCardProps) {
  const meta = PATH_META[path.id];
  const isMainPath = path.id === 'expected';
  const isLoading =
    job.status === 'idle' ||
    job.status === 'starting' ||
    job.status === 'painting';
  const isReady = job.status === 'ready' && Boolean(videoUrl);
  const isError = job.status === 'error';

  return (
    <article
      className={`torn-card ${meta.washClass} life-card video-first-card equal-path-card ${
        isLoading ? 'is-painting' : ''
      }`}
      data-path-id={path.id}
    >
      {isLoading && (
        <div className="painting-seep-layer" aria-hidden="true" />
      )}

      {/* Full-width aspect-ratio-preserved video frame with no visible buttons or overlays */}
      <div className="video-hero-stage">
        {isReady && videoUrl && (
          <PondVideoPlayer src={videoUrl} title={path.title} />
        )}

        {isLoading && (
          <div
            className="video-loading-frame"
            role="status"
            aria-live="polite"
          >
            <div className="video-loading-orb" aria-hidden="true" />
            <div className="painting-status-title">
              <span className="painting-dot-pulse" aria-hidden="true" />
              <span>Sketching this life…</span>
            </div>
            <p className="painting-status-sub">
              Omni is animating your doodle clip. It will appear here as soon as
              it’s ready.
            </p>
          </div>
        )}

        {isError && (
          <div className="video-error-frame" role="alert">
            <p className="local-error-text">
              {job.error || 'This clip got a little cloudy. Try again.'}
            </p>
            <button
              type="button"
              className="pigment-btn pigment-btn--rose"
              onClick={() => onRetryClip(path)}
            >
              Retry clip
            </button>
          </div>
        )}
      </div>

      {/* Aligned heading + exactly two pros and two cons (+ Try this first on Paths B & C) */}
      <div className="card-reading-body compact-reading">
        <div className="aligned-card-header">
          <span className="life-label-tag">
            <span
              className="life-dot"
              style={{ backgroundColor: meta.accentColor }}
              aria-hidden="true"
            />
            {meta.label}
          </span>
          <h2 className="life-title">{path.title}</h2>
        </div>

        <div className="pros-cons-stack">
          <div className="compact-detail-row pros-box">
            <h3 className="pros-cons-heading">Pros</h3>
            <ul className="pros-cons-list">
              <li>{path.pros[0]}</li>
              <li>{path.pros[1]}</li>
            </ul>
          </div>

          <div className="compact-detail-row cons-box">
            <h3 className="pros-cons-heading">Cons</h3>
            <ul className="pros-cons-list">
              <li>{path.cons[0]}</li>
              <li>{path.cons[1]}</li>
            </ul>
          </div>

          {!isMainPath && path.tryThisFirst && (
            <div className="compact-detail-row is-try-first">
              <h3 className="pros-cons-heading">Try this first</h3>
              <p className="try-first-copy">{path.tryThisFirst}</p>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
