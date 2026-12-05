import { useEffect, useRef } from 'react';

interface PondVideoPlayerProps {
  src: string;
  title: string;
}

export function PondVideoPlayer({ src, title }: PondVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = true;

    const startFromBeginning = () => {
      try {
        el.currentTime = 0;
      } catch {
        // ignore if seek not ready yet
      }
      const p = el.play?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // ignore autoplay restriction in non-interactive test environments
        });
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      startFromBeginning();
      return;
    }

    let wasInView = false;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          if (!wasInView) {
            wasInView = true;
            startFromBeginning();
          } else if (el.paused) {
            const p = el.play?.();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } else {
          wasInView = false;
          el.pause?.();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [src]);

  return (
    <div className="pond-player-wrap pond-player-wrap--clean">
      <div className="pond-video-frame">
        <video
          ref={videoRef}
          className="pond-video-el"
          src={src}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-label={`Five-year hand-drawn animation for ${title}`}
        />
      </div>
    </div>
  );
}
