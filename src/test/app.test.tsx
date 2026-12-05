import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FuturePath } from '../../shared/types.js';
import App from '../App.js';
import { clearSessionStorage } from '../storage/sessionStorage.js';
import { clearAllVideoBlobs } from '../storage/videoDb.js';

function makePaths(
  wildcardTitle: string,
  wildcardPrompt: string,
): [FuturePath, FuturePath, FuturePath] {
  return [
    {
      id: 'expected',
      title: 'Software Engineer',
      pros: [
        'Helping users unblock real problems brings immediate daily satisfaction.',
        'Steady engineering growth offers strong financial stability and team support.',
      ],
      cons: [
        'Sudden interrupts can pull you away right when you want to wrap up.',
        'Long debugging stretches and shifting specs can drain creative momentum.',
      ],
      tryThisFirst: '',
      videoPrompt:
        'At a client site, the character sketches a fix on a whiteboard and watches a user succeed, then another team arrives.',
      momentChoice: 'Sketching a fix and watching a user succeed',
      momentReflection:
        'You value direct, visible problem-solving that immediately helps someone.',
      momentNextStep:
        'Volunteer to pair with a user on one recurring pain point in your current role.',
    },
    {
      id: 'alternative',
      title: 'Data Science',
      pros: [
        'Shaping big decisions with clear models gives you real strategic influence.',
        'Exploring fresh questions across teams keeps analytical work engaging.',
      ],
      cons: [
        'Defending assumptions under a ticking meeting clock brings real pressure.',
        'Cleaning messy source data often consumes more time than modeling.',
      ],
      tryThisFirst: 'Build a three-scenario mini forecast on a public dataset.',
      videoPrompt:
        'In a meeting room, the character pins three scenarios to a wall before redrawing a forecast under pressure.',
      momentChoice: 'Walking the team through three clear scenarios',
      momentReflection:
        'You enjoy guiding decisions with clear evidence and calm structure.',
      momentNextStep:
        'Draft a one-page data comparison for a decision your team is facing this week.',
    },
    {
      id: 'wildcard',
      title: wildcardTitle,
      pros: [
        'Seeing someone delight in what you crafted by hand feels deeply rewarding.',
        'Setting your own creative direction gives you unmistakable personal ownership.',
      ],
      cons: [
        'Balancing material costs and uneven sales makes income harder to predict.',
        'Handling business logistics and early hours can eat into studio time.',
      ],
      tryThisFirst: 'Test one small batch this weekend with friends or neighbors.',
      videoPrompt: wildcardPrompt,
      momentChoice: 'Watching someone light up over something you made',
      momentReflection:
        'You want more tangible, creative expression in your week while protecting stability.',
      momentNextStep:
        'Set aside two hours this weekend to make and share one small finished piece.',
    },
  ];
}

describe('App flow', () => {
  beforeEach(async () => {
    clearSessionStorage();
    await clearAllVideoBlobs();
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('shows two pros and two cons per card, omits Try this first on Path A, and regenerates changed paths', async () => {
    const user = userEvent.setup();
    const startedCareers: Array<{ pathId: string; career: string }> = [];

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/paths') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            wildcard: string;
          };
          const paths =
            body.wildcard === 'Baker'
              ? makePaths(
                  'Artisan Baker',
                  'In a warm bakery, the character pulls golden sourdough from an oven before scrubbing flour at 4 a.m.',
                )
              : makePaths(
                  'Art',
                  'At a market stall, a shopper buys an original print before the character counts costs at dusk.',
                );
          return new Response(JSON.stringify({ paths }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url === '/api/videos') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            pathId: string;
            career: string;
          };
          startedCareers.push({ pathId: body.pathId, career: body.career });
          return new Response(
            JSON.stringify({
              operationName: `interaction:${body.pathId}_${body.career.replace(/\s+/g, '')}`,
              status: 'painting',
            }),
            {
              status: 202,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }
        return new Response('{}', { status: 404 });
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await user.click(
      screen.getByRole('button', { name: /Reveal my three lives/i }),
    );

    await waitFor(() => {
      expect(startedCareers).toHaveLength(3);
    });

    // Exactly two Pros and two Cons per card; Try this first only on Paths B & C
    expect(screen.getAllByText('Pros')).toHaveLength(3);
    expect(screen.getAllByText('Cons')).toHaveLength(3);
    expect(screen.getAllByText('Try this first')).toHaveLength(2);
    expect(screen.getAllByRole('listitem')).toHaveLength(12);

    // Post-results moment reflection question still works
    await user.click(
      screen.getByRole('button', {
        name: /Sketching a fix and watching a user succeed/i,
      }),
    );
    expect(
      screen.getByText(/Volunteer to pair with a user on one recurring pain point/i),
    ).toBeInTheDocument();

    // Change Path C -> Baker and resubmit
    const wildInput = screen.getByDisplayValue('Pursue art');
    await user.clear(wildInput);
    await user.type(wildInput, 'Baker');

    await user.click(
      screen.getByRole('button', { name: /Reveal my three lives/i }),
    );

    await waitFor(() => {
      expect(startedCareers).toContainEqual({
        pathId: 'wildcard',
        career: 'Baker',
      });
    });
  });
});
