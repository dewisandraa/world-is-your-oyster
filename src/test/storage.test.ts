import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_INPUTS } from '../../shared/constants.js';
import {
  clearSessionStorage,
  createDefaultSession,
  loadSession,
  saveSession,
} from '../storage/sessionStorage.js';
import {
  clearAllVideoBlobs,
  getVideoBlob,
  saveVideoBlob,
} from '../storage/videoDb.js';

describe('browser storage', () => {
  beforeEach(async () => {
    clearSessionStorage();
    await clearAllVideoBlobs();
  });

  it('defaults to the three demo paths and persists edits', () => {
    const defaults = loadSession();
    expect(defaults.inputs).toMatchObject(DEMO_INPUTS);

    const session = createDefaultSession();
    session.inputs.wildcard = 'Ceramics';
    saveSession(session);

    const loaded = loadSession();
    expect(loaded.inputs.wildcard).toBe('Ceramics');
  });

  it('stores and retrieves video blobs in IndexedDB keyed with forInput', async () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 4]);
    const blob = new Blob([bytes], { type: 'video/mp4' });
    await saveVideoBlob('expected', blob, 'software engineer');

    const record = await getVideoBlob('expected');
    expect(record).not.toBeNull();
    expect(record?.pathId).toBe('expected');
    expect(record?.forInput).toBe('software engineer');
    expect(record?.mimeType).toBe('video/mp4');
  });
});
