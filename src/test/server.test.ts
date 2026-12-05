import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { buildVeoPrompt } from '../../server/veoService.js';
import { DEMO_INPUTS } from '../../shared/constants.js';

describe('server API', () => {
  const unconfiguredApp = createApp({ geminiApiKey: '' });

  it('GET /api/config reports unconfigured state without leaking secrets', async () => {
    const res = await request(unconfiguredApp).get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.geminiConfigured).toBe(false);
    expect(res.body.omniConfigured).toBe(false);
    expect(res.body.unavailableReason).toContain('GEMINI_API_KEY');
    expect(res.body.geminiApiKey).toBeUndefined();
  });

  it('POST /api/paths returns 400 for incomplete path inputs', async () => {
    const res = await request(unconfiguredApp).post('/api/paths').send({
      expected: 'Software Engineer',
      alternative: '',
      wildcard: 'Art',
    });
    expect(res.status).toBe(400);
  });

  it('POST /api/paths returns clear 503 when GEMINI_API_KEY is missing', async () => {
    const res = await request(unconfiguredApp)
      .post('/api/paths')
      .send(DEMO_INPUTS);
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('GEMINI_API_KEY');
  });

  it('GET /api/demo-videos/:pathId serves existing demo MP4 clips', async () => {
    const res = await request(unconfiguredApp).get('/api/demo-videos/expected');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('video/mp4');
    expect(Number(res.headers['content-length'])).toBeGreaterThan(1000);
  });

  it('POST /api/videos returns clear 503 when GEMINI_API_KEY is missing', async () => {
    const res = await request(unconfiguredApp).post('/api/videos').send({
      pathId: 'expected',
      career: 'Software Engineer',
      videoPrompt:
        'A character sketches a fix on a whiteboard at a client site.',
    });
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('GEMINI_API_KEY');
  });

  it('rejects invalid operationName on status and content endpoints', async () => {
    const statusRes = await request(unconfiguredApp)
      .get('/api/videos/status')
      .query({ operationName: 'https://evil.example.com/op' });
    expect(statusRes.status).toBe(400);

    const contentRes = await request(unconfiguredApp)
      .get('/api/videos/content')
      .query({ operationName: '../../etc/passwd' });
    expect(contentRes.status).toBe(400);
  });

  it('buildVeoPrompt structures a 30-second Year 1-5 progression with distinct accent colors per path', () => {
    const expectedPrompt = buildVeoPrompt(
      'expected',
      'Software Engineer',
      'Year 1: ... Year 5: ...',
    );
    const altPrompt = buildVeoPrompt(
      'alternative',
      'Data Science',
      'Year 1: ... Year 5: ...',
    );
    const wildPrompt = buildVeoPrompt(
      'wildcard',
      'Art',
      'Year 1: ... Year 5: ...',
    );

    expect(expectedPrompt).toContain('30 seconds maximum');
    expect(expectedPrompt).toContain('Year 1');
    expect(expectedPrompt).toContain('Year 5');
    expect(expectedPrompt).toContain('6 seconds per year');
    expect(expectedPrompt).toContain('Never show the word "Stage"');
    expect(expectedPrompt).toContain('50/50');

    expect(expectedPrompt).toContain('Software Engineer');
    expect(altPrompt).toContain('Data Science');
    expect(wildPrompt).toContain('Art');

    expect(expectedPrompt).toContain('soft pond blue');
    expect(altPrompt).toContain('soft lily green');
    expect(wildPrompt).toContain('soft lavender');
  });
});
