import { GenerateVideosOperation, GoogleGenAI } from '@google/genai';
import { OMNI_STYLE_DIRECTION, PATH_META } from '../shared/constants.js';
import type { PathId } from '../shared/types.js';
import type { ServerConfig } from './config.js';
import { ServiceUnavailableError } from './geminiService.js';

const GOOGLE_OP_REGEX =
  /^(models|projects)\/[a-zA-Z0-9._/-]+\/operations\/[a-zA-Z0-9._-]+$/;
const INTERACTION_PREFIX = 'interaction:';
const INTERACTION_ID_REGEX = /^[a-zA-Z0-9._-]+$/;
const INTERACTIONS_API_BASE =
  'https://generativelanguage.googleapis.com/v1beta/interactions';

interface CachedVideoMeta {
  uri?: string;
  videoBytes?: string;
  mimeType: string;
  cachedAt: number;
}

const completedVideoCache = new Map<string, CachedVideoMeta>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of completedVideoCache.entries()) {
    if (now - entry.cachedAt > CACHE_TTL_MS) {
      completedVideoCache.delete(key);
    }
  }
}

export function buildVeoPrompt(
  pathId: PathId,
  career: string,
  videoPrompt: string,
): string {
  const accent = PATH_META[pathId].accentColorName;
  return `16:9 widescreen hand-drawn doodle animation showing a five-year progression about: ${career.trim()}. Hard duration limit: 30 seconds maximum, evenly divided into five connected scenes (20% of runtime each, up to 6 seconds per year) with a clean sketchbook transition at the start of each scene.\n\nExact scene labels in the footage: Show ONLY "Year 1" as Scene 1 begins, "Year 2" as Scene 2 begins, "Year 3" as Scene 3 begins, "Year 4" as Scene 4 begins, and "Year 5" as Scene 5 begins. Show exactly one year label at a time in the top-left corner, appearing cleanly when its scene starts. Never show the word "Stage", never show stage titles or subtitles, and never duplicate or repeat a year label out of order.\n\nAccent color for this path: ${accent} washes and highlights paired with warm cream paper and dark plum ink lines.\n\nEach year must build visibly on the previous year, and within every year give one concrete upside and one concrete difficulty equal 50/50 screen time and equal visual emphasis shown through actions.\n\nFive-year progression:\n${videoPrompt.trim()}\n\n${OMNI_STYLE_DIRECTION}`;
}

function parseInteractionOperation(operationName: string): string | null {
  if (!operationName.startsWith(INTERACTION_PREFIX)) return null;
  const id = operationName.slice(INTERACTION_PREFIX.length);
  if (!id || !INTERACTION_ID_REGEX.test(id)) return null;
  return id;
}

export function isValidOperationName(operationName: string): boolean {
  return (
    parseInteractionOperation(operationName) !== null ||
    GOOGLE_OP_REGEX.test(operationName)
  );
}

function isVeoPredictModel(modelName: string): boolean {
  return modelName.toLowerCase().startsWith('veo-');
}

export interface StartVideoResult {
  operationName: string;
  status: 'painting';
}

export async function startVeoJob(
  pathId: PathId,
  career: string,
  videoPrompt: string,
  config: ServerConfig,
): Promise<StartVideoResult> {
  if (!config.geminiApiKey) {
    throw new ServiceUnavailableError(
      'Video generation is unavailable: GEMINI_API_KEY is not configured on the server.',
      503,
    );
  }

  const prompt = buildVeoPrompt(pathId, career, videoPrompt);

  // Use Interactions API for Gemini Omni video models (default)
  if (!isVeoPredictModel(config.veoModel)) {
    const res = await fetch(INTERACTIONS_API_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
      },
      body: JSON.stringify({
        model: config.veoModel,
        background: true,
        input: prompt,
        response_modalities: ['video'],
      }),
    });

    const bodyText = await res.text();
    if (!res.ok) {
      throw new Error(bodyText || `Video API error (status ${res.status}).`);
    }

    const data = JSON.parse(bodyText) as { id?: string };
    if (!data.id || !INTERACTION_ID_REGEX.test(data.id)) {
      throw new Error('Video service did not return a valid interaction ID.');
    }

    return {
      operationName: `${INTERACTION_PREFIX}${data.id}`,
      status: 'painting',
    };
  }

  // Fallback for explicit veo-* models via generateVideos
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const operation = await ai.models.generateVideos({
    model: config.veoModel,
    prompt,
    config: {
      aspectRatio: '16:9',
      durationSeconds: 8,
      numberOfVideos: 1,
      negativePrompt:
        'close-up faces, readable text, captions, subtitles, logos, brands, identifiable real people, dialogue, speech, narration, singing',
    },
  });

  if (!operation.name) {
    throw new Error('Veo did not return an operation name.');
  }

  return {
    operationName: operation.name,
    status: 'painting',
  };
}

export interface PollVideoResult {
  operationName: string;
  status: 'painting' | 'ready' | 'error';
  error?: string;
}

interface InteractionContentPart {
  type?: string;
  data?: string;
  uri?: string;
  mime_type?: string;
  mimeType?: string;
  text?: string;
}

interface InteractionStep {
  type?: string;
  content?: InteractionContentPart[];
}

interface InteractionResponse {
  id?: string;
  status?: string;
  error?: { message?: string };
  steps?: InteractionStep[];
  outputs?: InteractionContentPart[];
}

function extractVideoFromInteraction(
  data: InteractionResponse,
): { data?: string; uri?: string; mimeType: string } | null {
  const parts: InteractionContentPart[] = [];
  if (Array.isArray(data.outputs)) {
    parts.push(...data.outputs);
  }
  if (Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        parts.push(...step.content);
      }
    }
  }

  const videoPart = parts.find(
    (p) =>
      p.type === 'video' ||
      (typeof p.mime_type === 'string' && p.mime_type.startsWith('video/')) ||
      (typeof p.mimeType === 'string' && p.mimeType.startsWith('video/')),
  );

  if (!videoPart || (!videoPart.data && !videoPart.uri)) {
    return null;
  }

  return {
    data: videoPart.data,
    uri: videoPart.uri,
    mimeType: videoPart.mime_type || videoPart.mimeType || 'video/mp4',
  };
}

export async function pollVeoJob(
  operationName: string,
  config: ServerConfig,
): Promise<PollVideoResult> {
  if (!isValidOperationName(operationName)) {
    throw new Error('Invalid operation name.');
  }

  if (!config.geminiApiKey) {
    return {
      operationName,
      status: 'error',
      error:
        'Video generation is unavailable: GEMINI_API_KEY is not configured on the server.',
    };
  }

  pruneCache();
  if (completedVideoCache.has(operationName)) {
    return {
      operationName,
      status: 'ready',
    };
  }

  const interactionId = parseInteractionOperation(operationName);
  if (interactionId) {
    const res = await fetch(`${INTERACTIONS_API_BASE}/${interactionId}`, {
      headers: {
        'x-goog-api-key': config.geminiApiKey,
      },
    });

    const bodyText = await res.text();
    if (!res.ok) {
      return {
        operationName,
        status: 'error',
        error: bodyText || `Video polling failed (status ${res.status}).`,
      };
    }

    const data = JSON.parse(bodyText) as InteractionResponse;
    if (data.status === 'failed' || data.status === 'cancelled' || data.error) {
      return {
        operationName,
        status: 'error',
        error: data.error?.message || 'Video generation failed.',
      };
    }

    if (data.status !== 'completed') {
      return {
        operationName,
        status: 'painting',
      };
    }

    const video = extractVideoFromInteraction(data);
    if (!video) {
      return {
        operationName,
        status: 'error',
        error: 'Video generation completed without returning a video stream.',
      };
    }

    completedVideoCache.set(operationName, {
      uri: video.uri,
      videoBytes: video.data,
      mimeType: video.mimeType,
      cachedAt: Date.now(),
    });

    return {
      operationName,
      status: 'ready',
    };
  }

  // Legacy/Vertex Veo polling
  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const op = new GenerateVideosOperation();
  op.name = operationName;

  const updated = await ai.operations.getVideosOperation({ operation: op });

  if (updated.error) {
    const errMsg =
      typeof updated.error.message === 'string'
        ? updated.error.message
        : 'Video generation failed.';
    return {
      operationName,
      status: 'error',
      error: errMsg,
    };
  }

  if (!updated.done) {
    return {
      operationName,
      status: 'painting',
    };
  }

  const generated = updated.response?.generatedVideos?.[0]?.video;
  if (!generated || (!generated.uri && !generated.videoBytes)) {
    const filteredReason = updated.response?.raiMediaFilteredReasons?.[0];
    return {
      operationName,
      status: 'error',
      error: filteredReason || 'No video was returned by Veo.',
    };
  }

  completedVideoCache.set(operationName, {
    uri: generated.uri,
    videoBytes: generated.videoBytes,
    mimeType: generated.mimeType || 'video/mp4',
    cachedAt: Date.now(),
  });

  return {
    operationName,
    status: 'ready',
  };
}

export interface VideoContentPayload {
  buffer: Buffer;
  mimeType: string;
}

function isAllowedGoogleVideoHost(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'generativelanguage.googleapis.com' ||
        parsed.hostname.endsWith('.googleapis.com'))
    );
  } catch {
    return false;
  }
}

export async function fetchVideoContent(
  operationName: string,
  config: ServerConfig,
): Promise<VideoContentPayload> {
  if (!isValidOperationName(operationName)) {
    throw new Error('Invalid operation name.');
  }

  if (!config.geminiApiKey) {
    throw new ServiceUnavailableError(
      'Video generation is unavailable: GEMINI_API_KEY is not configured on the server.',
      503,
    );
  }

  pruneCache();
  let meta = completedVideoCache.get(operationName);
  if (!meta) {
    const status = await pollVeoJob(operationName, config);
    if (status.status !== 'ready') {
      throw new Error(status.error || 'Video is not ready yet.');
    }
    meta = completedVideoCache.get(operationName);
  }

  if (!meta) {
    throw new Error('Video content unavailable.');
  }

  if (meta.videoBytes) {
    return {
      buffer: Buffer.from(meta.videoBytes, 'base64'),
      mimeType: meta.mimeType || 'video/mp4',
    };
  }

  if (!meta.uri || !isAllowedGoogleVideoHost(meta.uri)) {
    throw new Error('Generated video URI is invalid or disallowed.');
  }

  const upstream = await fetch(meta.uri, {
    headers: {
      'x-goog-api-key': config.geminiApiKey,
    },
    redirect: 'follow',
  });

  if (!upstream.ok) {
    throw new Error(
      `Failed to relay generated video from Google (status ${upstream.status}).`,
    );
  }

  const arrayBuffer = await upstream.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType:
      upstream.headers.get('content-type') || meta.mimeType || 'video/mp4',
  };
}
