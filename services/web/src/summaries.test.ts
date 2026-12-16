import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const items = [
  {
    id: 'a',
    technology: 'JAVA',
    type: 'MCQ',
    difficulty: 'EASY',
    title: 'A',
    skills: ['x'],
    answerMode: 'QUIZ',
    timeLimitMinutes: 2,
  },
];

function fakeStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => void values.set(k, v),
    removeItem: (k: string) => void values.delete(k),
  };
}

// A fresh module each time stands for a new visit: nothing is left in memory.
async function visit(questionSummaries: ReturnType<typeof vi.fn>) {
  vi.resetModules();
  vi.doMock('./api', async (original) => ({
    ...(await original<typeof import('./api')>()),
    api: { questionSummaries },
    signedInEmail: () => 'learner@example.test',
  }));
  return import('./summaries');
}

describe('the question list kept on the device', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('is there on the next visit, with its ETag, until sign-out', async () => {
    const first = await visit(vi.fn().mockResolvedValue({ changed: true, etag: 'W/"1"', items }));
    await first.refreshSummaries();

    const load = vi.fn().mockResolvedValue({ changed: false });
    const second = await visit(load);
    expect(second.cachedSummaries()).toEqual(items);
    expect(await second.refreshSummaries()).toEqual(items);
    expect(load).toHaveBeenCalledWith('W/"1"');

    second.clearSummaryCache();
    expect((await visit(load)).cachedSummaries()).toBeNull();
  });
});
