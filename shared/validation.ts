import { z } from 'zod';
import { PATH_ORDER } from './constants.js';
import type { FuturePath } from './types.js';

export const pathInputsSchema = z.object({
  expected: z
    .string()
    .trim()
    .min(2, 'Please describe Path A.')
    .max(300),
  alternative: z
    .string()
    .trim()
    .min(2, 'Please describe Path B.')
    .max(300),
  wildcard: z
    .string()
    .trim()
    .min(2, 'Please describe Path C.')
    .max(300),
  priorities: z.string().trim().max(300).optional().default(''),
});

export const futurePathSchema = z.object({
  id: z.enum(['expected', 'alternative', 'wildcard']),
  title: z.string().trim().min(2).max(90),
  pros: z.tuple([
    z.string().trim().min(6).max(200),
    z.string().trim().min(6).max(200),
  ]),
  cons: z.tuple([
    z.string().trim().min(6).max(200),
    z.string().trim().min(6).max(200),
  ]),
  tryThisFirst: z.string().trim().max(280).optional(),
  videoPrompt: z.string().trim().min(20).max(2600),
  momentChoice: z.string().trim().min(6).max(160),
  momentReflection: z.string().trim().min(10).max(320),
  momentNextStep: z.string().trim().min(8).max(280),
});

export const pathsPayloadSchema = z
  .object({
    paths: z.array(futurePathSchema).length(3, 'Must contain exactly three paths'),
  })
  .superRefine((data, ctx) => {
    for (let i = 0; i < PATH_ORDER.length; i++) {
      const item = data.paths[i];
      if (item?.id !== PATH_ORDER[i]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paths', i, 'id'],
          message: `Path at index ${i} must have id "${PATH_ORDER[i]}"`,
        });
      }
      if (
        (item?.id === 'alternative' || item?.id === 'wildcard') &&
        (!item.tryThisFirst || item.tryThisFirst.length < 8)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paths', i, 'tryThisFirst'],
          message: `${item.id} path must include a "Try this first" action`,
        });
      }
    }
  });

export function validatePathsPayload(input: unknown):
  | {
      success: true;
      data: { paths: [FuturePath, FuturePath, FuturePath] };
    }
  | {
      success: false;
      errors: string[];
    } {
  const result = pathsPayloadSchema.safeParse(input);
  if (result.success) {
    return {
      success: true,
      data: {
        paths: result.data.paths as [FuturePath, FuturePath, FuturePath],
      },
    };
  }
  return {
    success: false,
    errors: result.error.issues.map(
      (issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`,
    ),
  };
}

export const startVideoRequestSchema = z.object({
  pathId: z.enum(['expected', 'alternative', 'wildcard']),
  career: z.string().trim().min(2).max(300),
  videoPrompt: z.string().trim().min(15).max(2600),
  title: z.string().trim().max(120).optional(),
});
