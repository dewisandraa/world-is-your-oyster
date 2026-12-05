import { DEMO_INPUTS } from '../../shared/constants.js';
import type {
  PathId,
  PathInputs,
  PersistedSession,
  VideoJobState,
} from '../../shared/types.js';
import { validatePathsPayload } from '../../shared/validation.js';

export const SESSION_STORAGE_KEY = 'oyster-three-paths-session-v4';

export function createIdleVideoJob(): VideoJobState {
  return {
    status: 'idle',
  };
}

export function createDefaultSession(): PersistedSession {
  return {
    version: 4,
    inputs: { ...DEMO_INPUTS, priorities: '' },
    revealed: false,
    paths: null,
    videoJobs: {
      expected: createIdleVideoJob(),
      alternative: createIdleVideoJob(),
      wildcard: createIdleVideoJob(),
    },
  };
}

function sanitizeVideoJob(raw: unknown): VideoJobState {
  if (!raw || typeof raw !== 'object') return createIdleVideoJob();
  const obj = raw as Record<string, unknown>;
  const status = obj.status;
  if (
    status !== 'idle' &&
    status !== 'starting' &&
    status !== 'painting' &&
    status !== 'ready' &&
    status !== 'error'
  ) {
    return createIdleVideoJob();
  }
  if (status === 'starting' && typeof obj.operationName !== 'string') {
    return createIdleVideoJob();
  }
  return {
    status: status === 'starting' ? 'painting' : status,
    operationName:
      typeof obj.operationName === 'string' ? obj.operationName : undefined,
    startedAt: typeof obj.startedAt === 'number' ? obj.startedAt : undefined,
    error: typeof obj.error === 'string' ? obj.error : undefined,
    hasCachedBlob:
      typeof obj.hasCachedBlob === 'boolean' ? obj.hasCachedBlob : undefined,
    forInput: typeof obj.forInput === 'string' ? obj.forInput : undefined,
  };
}

export function loadSession(): PersistedSession {
  const defaults = createDefaultSession();
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const rawInputs = (parsed.inputs ?? {}) as Record<string, unknown>;
    const inputs: PathInputs = {
      expected:
        typeof rawInputs.expected === 'string'
          ? rawInputs.expected
          : DEMO_INPUTS.expected,
      alternative:
        typeof rawInputs.alternative === 'string'
          ? rawInputs.alternative
          : DEMO_INPUTS.alternative,
      wildcard:
        typeof rawInputs.wildcard === 'string'
          ? rawInputs.wildcard
          : DEMO_INPUTS.wildcard,
    };

    let paths = null;
    if (Array.isArray(parsed.paths)) {
      const check = validatePathsPayload({ paths: parsed.paths });
      if (check.success) {
        paths = check.data.paths;
      }
    }

    const rawJobs = (parsed.videoJobs ?? {}) as Record<string, unknown>;
    const videoJobs: Record<PathId, VideoJobState> = {
      expected: sanitizeVideoJob(rawJobs.expected),
      alternative: sanitizeVideoJob(rawJobs.alternative),
      wildcard: sanitizeVideoJob(rawJobs.wildcard),
    };

    const revealed = Boolean(parsed.revealed) && Boolean(paths);

    return {
      version: 4,
      inputs,
      revealed,
      paths,
      videoJobs,
    };
  } catch {
    return defaults;
  }
}

export function saveSession(session: PersistedSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
}

export function clearSessionStorage(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore cleanly
  }
}
