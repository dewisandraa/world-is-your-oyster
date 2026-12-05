import { CLOUDY_POND_ERROR } from '../../shared/constants.js';
import type {
  AppConfig,
  FuturePath,
  PathId,
  PathInputs,
} from '../../shared/types.js';
import { validatePathsPayload } from '../../shared/validation.js';

async function readErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body?.error && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // keep fallback
  }
  return fallback;
}

export async function fetchAppConfig(): Promise<AppConfig> {
  const res = await fetch('/api/config');
  if (!res.ok) {
    throw new Error('Could not read app configuration.');
  }
  return (await res.json()) as AppConfig;
}

export interface PathsApiResponse {
  paths: [FuturePath, FuturePath, FuturePath];
}

export async function requestThreePaths(
  inputs: PathInputs,
): Promise<PathsApiResponse> {
  const res = await fetch('/api/paths', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs),
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res, CLOUDY_POND_ERROR));
  }

  const raw = (await res.json()) as { paths?: unknown };
  const validated = validatePathsPayload({ paths: raw.paths });
  if (!validated.success) {
    throw new Error(CLOUDY_POND_ERROR);
  }

  return {
    paths: validated.data.paths,
  };
}

export async function requestDemoVideoBlob(
  pathId: PathId,
): Promise<{ blob: Blob }> {
  const res = await fetch(`/api/demo-videos/${pathId}`);
  if (!res.ok) {
    throw new Error('Demo video unavailable.');
  }
  const blob = await res.blob();
  return { blob };
}

export interface StartVideoApiResponse {
  operationName: string;
  status: 'painting';
}

export async function requestStartVideo(
  pathId: PathId,
  career: string,
  videoPrompt: string,
  title?: string,
): Promise<StartVideoApiResponse> {
  const res = await fetch('/api/videos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pathId, career, videoPrompt, title }),
  });

  if (!res.ok) {
    throw new Error(
      await readErrorMessage(
        res,
        'Video generation is currently unavailable. Please try again.',
      ),
    );
  }

  const data = (await res.json()) as Partial<StartVideoApiResponse>;
  if (!data.operationName) {
    throw new Error('Video generation did not return an operation ID.');
  }

  return {
    operationName: data.operationName,
    status: 'painting',
  };
}

export interface PollVideoApiResponse {
  operationName: string;
  status: 'painting' | 'ready' | 'error';
  error?: string;
}

export async function requestVideoStatus(
  operationName: string,
): Promise<PollVideoApiResponse> {
  const params = new URLSearchParams({ operationName });
  const res = await fetch(`/api/videos/status?${params.toString()}`);
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Could not check video status.'),
    );
  }
  return (await res.json()) as PollVideoApiResponse;
}

export async function requestVideoBlob(
  operationName: string,
): Promise<{ blob: Blob }> {
  const params = new URLSearchParams({ operationName });
  const res = await fetch(`/api/videos/content?${params.toString()}`);
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Could not load the generated video.'),
    );
  }
  const blob = await res.blob();
  return { blob };
}
