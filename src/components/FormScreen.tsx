import { useRef, useState } from 'react';
import {
  APP_TITLE,
  CAREER_EXAMPLE,
  ENTRY_INSTRUCTION,
  PATH_META,
  PATH_ORDER,
  RELATIONSHIP_EXAMPLE,
} from '../../shared/constants.js';
import type { PathId, PathInputs } from '../../shared/types.js';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function parseSpokenPaths(transcript: string): Partial<PathInputs> {
  const clean = transcript.trim();
  if (!clean) return {};

  const abcMatch = clean.match(
    /path\s*a[:\s-]+(.+?)\s+path\s*b[:\s-]+(.+?)\s+path\s*c[:\s-]+(.+)/i,
  );
  if (abcMatch) {
    return {
      expected: abcMatch[1].trim().replace(/[,.]+$/, ''),
      alternative: abcMatch[2].trim().replace(/[,.]+$/, ''),
      wildcard: abcMatch[3].trim().replace(/[,.]+$/, ''),
    };
  }

  const parts = clean
    .split(/\s*(?:,|;|\bthen\b|\bor\b)\s*/i)
    .map((p) => p.trim().replace(/^[.\s-]+|[.\s-]+$/g, ''))
    .filter((p) => p.length > 0);

  const next: Partial<PathInputs> = {};
  if (parts[0]) next.expected = parts[0];
  if (parts[1]) next.alternative = parts[1];
  if (parts[2]) next.wildcard = parts.slice(2).join(', ');
  return next;
}

interface FormScreenProps {
  inputs: PathInputs;
  isSubmitting: boolean;
  error: string | null;
  onChangeInput: (pathId: PathId, value: string) => void;
  onChangePriorities: (value: string) => void;
  onFillVoiceInputs: (updates: Partial<PathInputs>) => void;
  onSubmit: () => void;
}

export function FormScreen({
  inputs,
  isSubmitting,
  error,
  onChangeInput,
  onChangePriorities,
  onFillVoiceInputs,
  onSubmit,
}: FormScreenProps) {
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const canSubmit =
    PATH_ORDER.every((id) => inputs[id].trim().length >= 2) && !isSubmitting;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit();
  };

  const handleApplyExample = (example: PathInputs) => {
    setVoiceNote(null);
    onFillVoiceInputs({ ...example });
  };

  const handleToggleVoice = () => {
    setVoiceNote(null);

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const RecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setVoiceNote(
        'Voice input isn’t supported in this browser — you can type directly into Path A, Path B, and Path C.',
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        const parsed = parseSpokenPaths(transcript);
        if (Object.keys(parsed).length > 0) {
          onFillVoiceInputs(parsed);
          setVoiceNote(`Heard: “${transcript}”`);
        } else {
          setVoiceNote(
            'Didn’t catch three paths — try saying “Path A …, Path B …, Path C …”.',
          );
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error !== 'aborted') {
          setVoiceNote(
            'Could not capture voice input. Please try again or type.',
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNote(
        'Could not start the microphone. Please check browser permissions.',
      );
    }
  };

  return (
    <section className="entry-section" aria-labelledby="entry-heading">
      <header className="pond-hero">
        <div className="pond-lantern-emblem" aria-hidden="true">
          <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="21" fill="url(#lanternGlow)" />
            <ellipse
              cx="24"
              cy="32"
              rx="13"
              ry="4.8"
              fill="#8FB996"
              fillOpacity="0.65"
            />
            <path
              d="M24 13C20.5 17.5 19 21.5 24 27C29 21.5 27.5 17.5 24 13Z"
              fill="#FBF6EC"
              stroke="#6B5491"
              strokeWidth="1.5"
            />
            <path
              d="M24 27C19 25 16.5 22.5 17 19C20.5 20 22.5 22.8 24 27Z"
              fill="#B8A1D9"
              fillOpacity="0.72"
            />
            <path
              d="M24 27C29 25 31.5 22.5 31 19C27.5 20 25.5 22.8 24 27Z"
              fill="#E8A0A8"
              fillOpacity="0.72"
            />
            <circle cx="24" cy="19.5" r="2.3" fill="#DFAF52" />
            <defs>
              <radialGradient
                id="lanternGlow"
                cx="0"
                cy="0"
                r="1"
                gradientUnits="userSpaceOnUse"
                gradientTransform="translate(24 20) rotate(90) scale(22)"
              >
                <stop stopColor="#F5DFAB" stopOpacity="0.85" />
                <stop offset="0.65" stopColor="#7FA7C9" stopOpacity="0.22" />
                <stop offset="1" stopColor="#FBF6EC" stopOpacity="0" />
              </radialGradient>
            </defs>
          </svg>
        </div>

        <h1 id="entry-heading" className="pond-title">
          {APP_TITLE}
        </h1>
        <p className="pond-subtitle">{ENTRY_INSTRUCTION}</p>
      </header>

      <form
        className="torn-card watercolor-pond-card entry-form-card"
        onSubmit={handleFormSubmit}
        noValidate
      >
        <div className="pond-water-ripples" aria-hidden="true" />

        {/* Above the fields: Use voice + optional Career / Relationship examples */}
        <div className="pond-top-controls">
          <button
            type="button"
            className={`mic-pill-btn ${isListening ? 'is-listening' : ''}`}
            onClick={handleToggleVoice}
            disabled={isSubmitting}
            aria-pressed={isListening}
            aria-label={
              isListening
                ? 'Stop listening for three paths'
                : 'Use voice to fill all three paths'
            }
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
            <span>{isListening ? 'Listening…' : 'Use voice'}</span>
          </button>

          <div className="example-pills-group" role="group" aria-label="Optional examples">
            <span className="examples-label">Examples:</span>
            <button
              type="button"
              className="example-pill-btn"
              onClick={() => handleApplyExample(CAREER_EXAMPLE)}
              disabled={isSubmitting}
            >
              Career
            </button>
            <button
              type="button"
              className="example-pill-btn"
              onClick={() => handleApplyExample(RELATIONSHIP_EXAMPLE)}
              disabled={isSubmitting}
            >
              Relationship
            </button>
          </div>
        </div>

        {voiceNote && (
          <p className="voice-note" role="status" aria-live="polite">
            {voiceNote}
          </p>
        )}

        {/* Three soft green lily-pad shaped editable fields */}
        <div className="three-fields-row lily-pads-row">
          {PATH_ORDER.map((pathId, idx) => {
            const meta = PATH_META[pathId];
            return (
              <div
                key={pathId}
                className={`lily-pad-field lily-pad-field--${idx + 1}`}
              >
                <span className="lily-pad-notch" aria-hidden="true" />
                <label
                  htmlFor={`path-input-${pathId}`}
                  className="lily-pad-label"
                >
                  <span
                    className="life-dot"
                    style={{ backgroundColor: meta.accentColor }}
                    aria-hidden="true"
                  />
                  <span>{meta.label}</span>
                </label>
                <textarea
                  id={`path-input-${pathId}`}
                  name={pathId}
                  rows={3}
                  className="lily-pad-textarea"
                  value={inputs[pathId]}
                  onChange={(e) => onChangeInput(pathId, e.target.value)}
                  placeholder={meta.placeholder}
                  disabled={isSubmitting}
                  required
                />
              </div>
            );
          })}
        </div>

        {/* Optional priorities field beneath the three path inputs */}
        <div className="priorities-field">
          <label htmlFor="path-priorities" className="priorities-label">
            What do you want more of, and what do you need to protect?{' '}
            <span className="optional-tag">(optional)</span>
          </label>
          <input
            id="path-priorities"
            name="priorities"
            type="text"
            className="watercolor-input priorities-input"
            value={inputs.priorities ?? ''}
            onChange={(e) => onChangePriorities(e.target.value)}
            placeholder="e.g., I want more creative work, but I need steady income."
            disabled={isSubmitting}
          />
        </div>

        {error && (
          <div className="local-error-box" role="alert">
            <p className="local-error-text">{error}</p>
          </div>
        )}

        {/* Below the fields: Reveal my three lives */}
        <div className="entry-actions-row">
          <button
            type="submit"
            className="pigment-btn pigment-btn--primary"
            disabled={!canSubmit}
          >
            {isSubmitting ? (
              <>
                <span className="painting-dot-pulse" aria-hidden="true" />
                <span>Revealing your three lives…</span>
              </>
            ) : (
              'Reveal my three lives'
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
