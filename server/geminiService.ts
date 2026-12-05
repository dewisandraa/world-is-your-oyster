import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { FuturePath, PathInputs } from '../shared/types.js';
import { validatePathsPayload } from '../shared/validation.js';
import type { ServerConfig } from './config.js';

export class ServiceUnavailableError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'ServiceUnavailableError';
    this.statusCode = statusCode;
  }
}

export function formatApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ServiceUnavailableError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    const raw = err.message.trim();
    try {
      const jsonStart = raw.indexOf('{');
      if (jsonStart !== -1) {
        const parsed = JSON.parse(raw.slice(jsonStart)) as {
          error?: { message?: string; status?: string; code?: number };
        };
        if (parsed.error?.message) {
          return parsed.error.message;
        }
      }
    } catch {
      // Fall through to sanitized raw message
    }
    if (raw.length > 0 && raw.length <= 280) {
      return raw;
    }
    return `${raw.slice(0, 277)}…`;
  }
  return fallback;
}

const PATHS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    paths: {
      type: Type.ARRAY,
      minItems: '3',
      maxItems: '3',
      description:
        'Exactly three plausible futures in order: expected (Main Path), alternative (Alternative Path), wildcard (Wild Card Path).',
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            enum: ['expected', 'alternative', 'wildcard'],
            description:
              'Exact identifier: "expected" (index 0), "alternative" (index 1), or "wildcard" (index 2).',
          },
          title: {
            type: Type.STRING,
            description:
              'A crisp, specific career or life path title tailored to what the user entered (2 to 6 words).',
          },
          pros: {
            type: Type.ARRAY,
            minItems: '2',
            maxItems: '2',
            items: { type: Type.STRING },
            description:
              'Exactly two concise, equally specific pros grounded in the user’s entry (similar in length, 8 to 18 words each).',
          },
          cons: {
            type: Type.ARRAY,
            minItems: '2',
            maxItems: '2',
            items: { type: Type.STRING },
            description:
              'Exactly two concise, equally specific cons grounded in the user’s entry (similar in length to the pros, 8 to 18 words each).',
          },
          tryThisFirst: {
            type: Type.STRING,
            description:
              'For "alternative" and "wildcard" paths only: one small, practical experiment the user can try within a week to test this path before committing. Use an empty string for "expected" (Path A).',
          },
          videoPrompt: {
            type: Type.STRING,
            description:
              'A five-year hand-drawn doodle animation progression (hard limit 30 seconds, roughly 6 seconds per year) structured as five connected scenes labeled "Year 1" through "Year 5". Each year builds on the last and gives one concrete upside and one concrete difficulty equal screen time and emphasis, shown purely through actions. Only the labels "Year 1" through "Year 5" appear on screen; no speech, dialogue, subtitles, or logos.',
          },
          momentChoice: {
            type: Type.STRING,
            description:
              'A short, concrete description (5 to 14 words) of a rewarding moment actually shown in this path’s videoPrompt, phrased as an option under "Which moment would you want more of in your week?".',
          },
          momentReflection: {
            type: Type.STRING,
            description:
              'One or two warm, brief sentences reflecting what drew the user to this moment (weaving in what they want more of or need to protect if provided).',
          },
          momentNextStep: {
            type: Type.STRING,
            description:
              'One small, practical thing the user can try this week inspired by this moment. For Path A ("expected"), make it something they can do within their current situation.',
          },
        },
        required: [
          'id',
          'title',
          'pros',
          'cons',
          'tryThisFirst',
          'videoPrompt',
          'momentChoice',
          'momentReflection',
          'momentNextStep',
        ],
      },
    },
  },
  required: ['paths'],
};

function buildPathsPrompt(inputs: PathInputs): string {
  const prioritiesText = inputs.priorities?.trim();
  const prioritiesBlock = prioritiesText
    ? `\nWhat the user wants more of and needs to protect:\n"${prioritiesText}"\nUse this directly to personalize the written descriptions beneath all three videos (how it could evolve, the upside, the hard part, try this first, and the moment reflections).\n`
    : '';

  return `You are giving a warm, whimsical, grounded psychic reading about three plausible futures for "The World Is Your Oyster."

The user entered three choices they would like to explore:
- Path A (id: "expected"): ${inputs.expected}
- Path B (id: "alternative"): ${inputs.alternative}
- Path C (id: "wildcard"): ${inputs.wildcard}
${prioritiesBlock}
Use the user's actual entries to explore what each choice could genuinely feel like.
- Treat each path as one plausible future—never guarantee outcomes, salaries, or fixed timelines, and never predict what another person will definitely do.
- If the user's entries involve a relationship or interpersonal decision, clearly show what would need to happen for each path to work, and how the choice could affect trust, honesty, and the people involved (without judging or predicting anyone's exact reaction).
- Keep every field crisp and scannable so it sits compactly beneath each video.

STRICT RULES FOR EVERY PATH (base all text directly on the user's current entry for that path):
- "title": A clear, specific title matching the user's entry (2 to 7 words).
- "pros": MUST be EXACTLY TWO specific, grounded pros for this path. Make both pros similar in length (roughly 8 to 18 words each) and directly tied to the user's entry.
- "cons": MUST be EXACTLY TWO specific, honest cons for this path. Make both cons equally specific and similar in length to the pros (roughly 8 to 18 words each), directly tied to the user's entry.
- "tryThisFirst":
  * For Path A (id: "expected"): "" (leave empty — omit "Try this first" on the Path A card).
  * For Path B (id: "alternative") and Path C (id: "wildcard"): One small, practical, low-stakes action to test or prepare for this path within a week before committing.
- For the post-results reflection question ("Which moment would you want more of in your week?"):
  * "momentChoice": A concise, vivid label (5 to 14 words) naming a rewarding moment that is ACTUALLY shown in this path's "videoPrompt".
  * "momentReflection": One or two warm, brief sentences reflecting what drew them to that moment (connecting to their stated priorities if provided).
  * "momentNextStep": One small, practical thing they can try this week. For Path A (id: "expected"), make sure this is something they can do within their current situation.
- "videoPrompt": A five-year hand-drawn doodle animation progression with a hard limit of 30 seconds total (roughly 6 seconds per year), structured explicitly as five scenes labeled "Year 1:", "Year 2:", "Year 3:", "Year 4:", and "Year 5:":
  * Each year MUST build visibly on the previous year so the viewer can see what it takes to move from one stage to the next.
  * In EVERY year (Years 1 through 5), show ONE concrete upside and ONE concrete difficulty with EQUAL screen time and EQUAL visual emphasis, expressed purely through physical actions, tools, and interactions with people (for example: "Year 2: The artist lands their first paid commission and celebrates with a bright brushstroke, then spends Saturday hunched at the desk reworking it after the client asks for revisions.").
  * For Path A (id: "expected"): show how continuing in the user's current direction could evolve step by step from Year 1 through Year 5.
  * For Path B (id: "alternative") and Path C (id: "wildcard"): show the concrete first steps in Year 1, the real tradeoffs and skill/transition work across Years 2–4, and one plausible outcome by Year 5.
  * Only the minimal hand-lettered labels "Year 1" through "Year 5" appear on screen; strictly NO speech, dialogue, narration, subtitles, other readable text, or logos.

Return ONLY valid JSON matching the schema.`;
}

export interface GeneratePathsResult {
  paths: [FuturePath, FuturePath, FuturePath];
}

export async function generateThreePaths(
  inputs: PathInputs,
  config: ServerConfig,
): Promise<GeneratePathsResult> {
  if (!config.geminiApiKey) {
    throw new ServiceUnavailableError(
      'Reading is unavailable: GEMINI_API_KEY is not configured on the server.',
      503,
    );
  }

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  const basePrompt = buildPathsPrompt(inputs);

  let lastErrors: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt =
      attempt === 1
        ? basePrompt
        : `${basePrompt}\n\nIMPORTANT CORRECTION: Your previous JSON failed validation:\n- ${lastErrors.join('\n- ')}\nPlease fix those exact issues so ids are strictly ["expected", "alternative", "wildcard"] and all fields are concise and non-empty.`;

    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: PATHS_RESPONSE_SCHEMA,
        temperature: attempt === 1 ? 0.8 : 0.4,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      lastErrors = ['Model returned empty response'];
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      lastErrors = ['Model returned invalid JSON'];
      continue;
    }

    const validated = validatePathsPayload(parsed);
    if (validated.success) {
      return {
        paths: validated.data.paths,
      };
    }

    lastErrors = validated.errors;
  }

  throw new Error(
    `Gemini structured output failed validation after retry: ${lastErrors.join('; ')}`,
  );
}
