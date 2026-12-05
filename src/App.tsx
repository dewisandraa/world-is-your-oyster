import { useCallback, useEffect, useRef, useState } from 'react';
import { PATH_ORDER } from '../shared/constants.js';
import type {
  FuturePath,
  PathId,
  PathInputs,
  PersistedSession,
} from '../shared/types.js';
import {
  requestStartVideo,
  requestThreePaths,
  requestVideoBlob,
  requestVideoStatus,
} from './api/client.js';
import { FormScreen } from './components/FormScreen.js';
import { ResultsScreen } from './components/ResultsScreen.js';
import {
  createDefaultSession,
  saveSession,
} from './storage/sessionStorage.js';
import {
  deleteVideoBlob,
  getVideoBlob,
  saveVideoBlob,
} from './storage/videoDb.js';

function normalizeInput(value: string): string {
  return value.trim().toLowerCase();
}

export function App() {
  // Always reset to the centered default entry card on reload; previous results stay hidden until Reveal is clicked
  const [session, setSession] = useState<PersistedSession>(() =>
    createDefaultSession(),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [videoUrls, setVideoUrls] = useState<Record<PathId, string | null>>({
    expected: null,
    alternative: null,
    wildcard: null,
  });

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const submitSeqRef = useRef(0);
  // Independent per-path generation counters so late responses from earlier submissions are always ignored
  const pathGenRef = useRef<Record<PathId, number>>({
    expected: 0,
    alternative: 0,
    wildcard: 0,
  });
  const pollTimersRef = useRef<
    Record<PathId, ReturnType<typeof setTimeout> | null>
  >({
    expected: null,
    alternative: null,
    wildcard: null,
  });
  const videoUrlsRef = useRef<Record<PathId, string | null>>({
    expected: null,
    alternative: null,
    wildcard: null,
  });

  useEffect(() => {
    saveSession(session);
  }, [session]);

  const clearPollTimer = useCallback((pathId: PathId) => {
    const existing = pollTimersRef.current[pathId];
    if (existing !== null) {
      clearTimeout(existing);
      pollTimersRef.current[pathId] = null;
    }
  }, []);

  const clearCardVideoUrl = useCallback((pathId: PathId) => {
    const prev = videoUrlsRef.current[pathId];
    if (prev) {
      URL.revokeObjectURL(prev);
      videoUrlsRef.current[pathId] = null;
    }
    setVideoUrls((curr) => ({ ...curr, [pathId]: null }));
  }, []);

  const setCardVideoUrl = useCallback((pathId: PathId, blob: Blob) => {
    const prev = videoUrlsRef.current[pathId];
    if (prev) URL.revokeObjectURL(prev);
    const nextUrl = URL.createObjectURL(blob);
    videoUrlsRef.current[pathId] = nextUrl;
    setVideoUrls((curr) => ({ ...curr, [pathId]: nextUrl }));
  }, []);

  const finalizeReadyVideo = useCallback(
    async (
      pathId: PathId,
      operationName: string,
      forInput: string,
      gen: number,
    ) => {
      try {
        const { blob } = await requestVideoBlob(operationName);
        if (gen !== pathGenRef.current[pathId]) return;

        await saveVideoBlob(pathId, blob, forInput);
        if (gen !== pathGenRef.current[pathId]) return;

        setCardVideoUrl(pathId, blob);

        setSession((prev) => ({
          ...prev,
          videoJobs: {
            ...prev.videoJobs,
            [pathId]: {
              status: 'ready',
              operationName,
              forInput,
              hasCachedBlob: true,
              error: undefined,
            },
          },
        }));
      } catch (err) {
        if (gen !== pathGenRef.current[pathId]) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not load the generated video.';
        setSession((prev) => ({
          ...prev,
          videoJobs: {
            ...prev.videoJobs,
            [pathId]: {
              ...prev.videoJobs[pathId],
              status: 'error',
              forInput,
              error: message,
            },
          },
        }));
      }
    },
    [setCardVideoUrl],
  );

  const schedulePoll = useCallback(
    (
      pathId: PathId,
      operationName: string,
      forInput: string,
      gen: number,
    ) => {
      clearPollTimer(pathId);

      const pollOnce = async () => {
        if (gen !== pathGenRef.current[pathId]) return;
        try {
          const result = await requestVideoStatus(operationName);
          if (gen !== pathGenRef.current[pathId]) return;

          if (result.status === 'ready') {
            await finalizeReadyVideo(pathId, operationName, forInput, gen);
            return;
          }

          if (result.status === 'error') {
            setSession((prev) => ({
              ...prev,
              videoJobs: {
                ...prev.videoJobs,
                [pathId]: {
                  ...prev.videoJobs[pathId],
                  status: 'error',
                  forInput,
                  error:
                    result.error ||
                    'Video generation failed. Please try again.',
                },
              },
            }));
            return;
          }

          pollTimersRef.current[pathId] = setTimeout(pollOnce, 4000);
        } catch (err) {
          if (gen !== pathGenRef.current[pathId]) return;
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Unable to check video status.';
          setSession((prev) => ({
            ...prev,
            videoJobs: {
              ...prev.videoJobs,
              [pathId]: {
                ...prev.videoJobs[pathId],
                status: 'error',
                forInput,
                error: message,
              },
            },
          }));
        }
      };

      pollTimersRef.current[pathId] = setTimeout(pollOnce, 3000);
    },
    [clearPollTimer, finalizeReadyVideo],
  );

  const startClipForPath = useCallback(
    async (path: FuturePath, careerText: string) => {
      const pathId = path.id;
      const normalized = normalizeInput(careerText);
      const gen = ++pathGenRef.current[pathId];

      clearPollTimer(pathId);
      clearCardVideoUrl(pathId);
      await deleteVideoBlob(pathId);
      if (gen !== pathGenRef.current[pathId]) return;

      setSession((prev) => ({
        ...prev,
        videoJobs: {
          ...prev.videoJobs,
          [pathId]: {
            status: 'starting',
            startedAt: Date.now(),
            forInput: normalized,
            error: undefined,
          },
        },
      }));

      try {
        const started = await requestStartVideo(
          pathId,
          careerText.trim(),
          path.videoPrompt,
          path.title,
        );
        if (gen !== pathGenRef.current[pathId]) return;

        setSession((prev) => ({
          ...prev,
          videoJobs: {
            ...prev.videoJobs,
            [pathId]: {
              status: 'painting',
              operationName: started.operationName,
              startedAt: Date.now(),
              forInput: normalized,
              error: undefined,
            },
          },
        }));

        schedulePoll(pathId, started.operationName, normalized, gen);
      } catch (err) {
        if (gen !== pathGenRef.current[pathId]) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Video generation is currently unavailable. Please try again.';
        setSession((prev) => ({
          ...prev,
          videoJobs: {
            ...prev.videoJobs,
            [pathId]: {
              status: 'error',
              forInput: normalized,
              error: message,
            },
          },
        }));
      }
    },
    [clearCardVideoUrl, clearPollTimer, schedulePoll],
  );

  // On reload: return to the top of the page and clean up timers/URLs on unmount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
      window.scrollTo?.(0, 0);
    }

    return () => {
      PATH_ORDER.forEach((id) => {
        clearPollTimer(id);
        const url = videoUrlsRef.current[id];
        if (url) {
          URL.revokeObjectURL(url);
          videoUrlsRef.current[id] = null;
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeInput = (pathId: PathId, value: string) => {
    setFormError(null);
    setSession((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        [pathId]: value,
      },
    }));
  };

  const handleChangePriorities = (value: string) => {
    setFormError(null);
    setSession((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        priorities: value,
      },
    }));
  };

  const handleFillVoiceInputs = (updates: Partial<PathInputs>) => {
    setFormError(null);
    setSession((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        ...updates,
      },
    }));
  };

  const handleSubmitForm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setFormError(null);

    const submittedInputs: PathInputs = {
      expected: session.inputs.expected.trim(),
      alternative: session.inputs.alternative.trim(),
      wildcard: session.inputs.wildcard.trim(),
      priorities: (session.inputs.priorities ?? '').trim(),
    };
    const thisSubmitSeq = ++submitSeqRef.current;

    try {
      const result = await requestThreePaths(submittedInputs);
      if (thisSubmitSeq !== submitSeqRef.current) return;

      // Determine per-path whether a fresh Omni video is needed or a matching cached clip exists
      const pathsNeedingVideo: FuturePath[] = [];
      const nextJobs: Record<PathId, typeof session.videoJobs.expected> = {
        ...session.videoJobs,
      };

      for (const path of result.paths) {
        const pathId = path.id;
        const normalized = normalizeInput(submittedInputs[pathId]);
        const currentJob = session.videoJobs[pathId];
        const hasMatchingReadyClip =
          currentJob.status === 'ready' &&
          currentJob.forInput === normalized &&
          Boolean(videoUrlsRef.current[pathId]);

        if (hasMatchingReadyClip) {
          continue;
        }

        // Check IndexedDB for a cached video matching this exact submitted path text
        const cached = await getVideoBlob(pathId);
        if (thisSubmitSeq !== submitSeqRef.current) return;
        if (cached?.blob && cached.forInput === normalized) {
          setCardVideoUrl(pathId, cached.blob);
          nextJobs[pathId] = {
            status: 'ready',
            forInput: normalized,
            hasCachedBlob: true,
          };
          continue;
        }

        pathsNeedingVideo.push(path);
        nextJobs[pathId] = {
          status: 'starting',
          startedAt: Date.now(),
          forInput: normalized,
          error: undefined,
        };
      }

      setSession((prev) => ({
        ...prev,
        paths: result.paths,
        revealed: true,
        videoJobs: nextJobs,
      }));

      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });

      // Kick off independent Omni jobs for every path that changed or does not have a matching clip
      pathsNeedingVideo.forEach((path) => {
        void startClipForPath(path, submittedInputs[path.id]);
      });
    } catch (err) {
      if (thisSubmitSeq !== submitSeqRef.current) return;
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'The pond got a little cloudy. Try again.';
      setFormError(message);
    } finally {
      if (thisSubmitSeq === submitSeqRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const handleRetryClip = useCallback(
    (path: FuturePath) => {
      const careerText = session.inputs[path.id].trim() || path.title;
      void startClipForPath(path, careerText);
    },
    [session.inputs, startClipForPath],
  );

  return (
    <div className="journal-shell">
      <main
        className={`journal-main one-page-flow ${
          session.revealed && session.paths ? '' : 'is-entry-only'
        }`}
      >
        <FormScreen
          inputs={session.inputs}
          isSubmitting={isSubmitting}
          error={formError}
          onChangeInput={handleChangeInput}
          onChangePriorities={handleChangePriorities}
          onFillVoiceInputs={handleFillVoiceInputs}
          onSubmit={handleSubmitForm}
        />

        {session.revealed && session.paths && (
          <div ref={resultsRef} className="results-anchor screen-bloom">
            <ResultsScreen
              paths={session.paths}
              videoJobs={session.videoJobs}
              videoUrls={videoUrls}
              onRetryClip={handleRetryClip}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
