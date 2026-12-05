import type { PathId, PathInputs } from './types.js';

export const APP_TITLE = 'The World Is Your Oyster';
export const ENTRY_INSTRUCTION =
  'Enter three paths you’d like to see yourself take.';

export const CLOUDY_POND_ERROR = 'The pond got a little cloudy. Try again.';

export const CAREER_EXAMPLE: PathInputs = {
  expected: 'Keep going as a software engineer',
  alternative: 'Move into data science',
  wildcard: 'Pursue art',
};

export const RELATIONSHIP_EXAMPLE: PathInputs = {
  expected: 'Stay with my partner and talk about what feels missing',
  alternative: 'End the relationship before pursuing someone new',
  wildcard: 'Pursue someone new while I’m still in the relationship',
};

export const DEMO_INPUTS: PathInputs = { ...CAREER_EXAMPLE };

export const PATH_ORDER: readonly PathId[] = [
  'expected',
  'alternative',
  'wildcard',
] as const;

export const PATH_META: Record<
  PathId,
  {
    label: string;
    placeholder: string;
    washClass: string;
    accentColor: string;
    accentColorName: string;
  }
> = {
  expected: {
    label: 'Path A',
    placeholder: 'Describe your first path or continuing choice…',
    washClass: 'wash-path',
    accentColor: '#7FA7C9',
    accentColorName: 'soft pond blue',
  },
  alternative: {
    label: 'Path B',
    placeholder: 'Describe a second path you’re considering…',
    washClass: 'wash-shore',
    accentColor: '#8FB996',
    accentColorName: 'soft lily green',
  },
  wildcard: {
    label: 'Path C',
    placeholder: 'Describe a third or wild-card choice…',
    washClass: 'wash-bloom',
    accentColor: '#B8A1D9',
    accentColorName: 'soft lavender',
  },
};

export const SHARED_DOODLE_OPENING =
  'Seconds 0-2 (shared opening doodle): On warm cream sketchbook paper, a whimsical hand-drawn ink character stands before three branching doodle paths drawn in loose plum ink, then steps onto one glowing path as quick pencil strokes and a wash of accent color sketch the new scene into existence.';

export const OMNI_STYLE_DIRECTION =
  'Visual style: Charming hand-drawn 2D doodle animation on textured cream paper with expressive loose ink outlines, playful sketchbook line-boil, and washes of watercolor pigment. Show the work clearly through what the character physically does with their hands, tools, and the people around them. Use soft ambient foley and gentle sketch/room sounds only. On-screen text rule: Display ONLY the exact two-word label "Year 1", "Year 2", "Year 3", "Year 4", or "Year 5" in a single consistent corner when each scene begins (one label visible at a time). Strictly NEVER write the word "Stage", stage names, titles, subtitles, captions, speech bubbles, other words, or logos anywhere in the footage.';
