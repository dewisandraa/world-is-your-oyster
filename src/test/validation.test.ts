import { describe, expect, it } from 'vitest';
import {
  CAREER_EXAMPLE,
  RELATIONSHIP_EXAMPLE,
} from '../../shared/constants.js';
import {
  pathInputsSchema,
  validatePathsPayload,
} from '../../shared/validation.js';

const VALID_PATHS = {
  paths: [
    {
      id: 'expected',
      title: 'Software Engineer',
      pros: [
        'Solving technical puzzles and shipping features people rely on brings steady satisfaction.',
        'Predictable engineering career progression offers strong compensation and team stability.',
      ],
      cons: [
        'On-call pages and urgent interrupts can break deep focus right before you wrap up.',
        'Shifting product priorities can mean rewriting work you already spent weeks refining.',
      ],
      tryThisFirst: '',
      videoPrompt:
        'At a busy client site, the character sketches a quick fix on a whiteboard and watches a frustrated user complete a task, then another team arrives with a new issue.',
      momentChoice: 'Sketching a fix and watching a frustrated user succeed',
      momentReflection:
        'You lit up at direct, visible impact—seeing your work immediately help another person.',
      momentNextStep:
        'Ask a teammate or user for one recurring snag you can pair on and solve this week.',
    },
    {
      id: 'alternative',
      title: 'Data Science',
      pros: [
        'Turning messy datasets into clear recommendations gives you influence over key decisions.',
        'Blending analysis with storytelling keeps projects varied across different teams.',
      ],
      cons: [
        'Defending model assumptions under tight meeting clocks creates real stakeholder pressure.',
        'Cleaning incomplete or inconsistent data often takes longer than the analysis itself.',
      ],
      tryThisFirst:
        'Take one open dataset and write a three-bullet recommendation with one clear chart.',
      videoPrompt:
        'In a meeting room, the character pins three scenario charts to a wall and walks a team through a recommendation before someone challenges a key assumption.',
      momentChoice: 'Pinning three scenarios and shaping the team decision',
      momentReflection:
        'You are drawn to clarity and influence—turning uncertainty into a grounded recommendation.',
      momentNextStep:
        'Pick one team question this week and sketch a simple two-scenario comparison.',
    },
    {
      id: 'wildcard',
      title: 'Art & Illustration',
      pros: [
        'Watching someone connect with original work you made by hand brings genuine creative joy.',
        'Choosing your own subjects and visual style gives you full artistic ownership.',
      ],
      cons: [
        'Balancing print runs, booth fees, and uneven sales makes monthly income unpredictable.',
        'Handling marketing, shipping, and pricing takes time away from actually making art.',
      ],
      tryThisFirst:
        'Finish one small series of three illustrations and share them with a local community or online shop.',
      videoPrompt:
        'At a market stall, the character watches someone buy a print, then later counts the day’s sales against printing and stall receipts.',
      momentChoice: 'Watching someone pick up and buy your original print',
      momentReflection:
        'You crave creative ownership and seeing someone genuinely connect with something you made.',
      momentNextStep:
        'Finish one small piece this week and share it with three people whose taste you trust.',
    },
  ],
};

describe('validation', () => {
  it('accepts the career and relationship example sets', () => {
    expect(pathInputsSchema.safeParse(CAREER_EXAMPLE).success).toBe(true);
    expect(pathInputsSchema.safeParse(RELATIONSHIP_EXAMPLE).success).toBe(true);
  });

  it('rejects empty path inputs', () => {
    expect(
      pathInputsSchema.safeParse({
        expected: 'Software Engineer',
        alternative: '',
        wildcard: 'Art',
      }).success,
    ).toBe(false);
  });

  it('validates a complete three-path payload with two pros and two cons each', () => {
    expect(validatePathsPayload(VALID_PATHS).success).toBe(true);
  });

  it('rejects paths without exactly two pros and two cons', () => {
    const bad = structuredClone(VALID_PATHS);
    (bad.paths[0].pros as unknown as string[]) = ['Only one pro'];
    expect(validatePathsPayload(bad).success).toBe(false);
  });
});
