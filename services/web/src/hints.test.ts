import { describe, expect, it } from 'vitest';
import { copy } from './copy';
import { clampShown, hintLabel, hintPanel, loadShown, revealNext, saveShown, type HintState } from './hints';

const state = (over: Partial<HintState> = {}): HintState => ({
  questionId: 'java-001-sum-of-digits',
  totalHints: 3,
  released: 1,
  hints: ['Think about the remainder.'],
  ...over,
});

function fakeStore(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => { data[k] = v; },
  };
}

describe('hint reveal state', () => {
  it('reveals one hint per press and never past the released count', () => {
    expect(revealNext(0, 2)).toBe(1);
    expect(revealNext(1, 2)).toBe(2);
    expect(revealNext(2, 2)).toBe(2);
    expect(revealNext(0, 0)).toBe(0);
  });

  it('clamps a stored count to what is released, and treats bad values as zero', () => {
    expect(clampShown('2', 3)).toBe(2);
    expect(clampShown('9', 3)).toBe(3);
    expect(clampShown('-1', 3)).toBe(0);
    expect(clampShown('1.5', 3)).toBe(0);
    expect(clampShown('abc', 3)).toBe(0);
    expect(clampShown(null, 3)).toBe(0);
  });

  it('remembers the shown count per question in the tab, and survives a blocked store', () => {
    const store = fakeStore();
    saveShown('q1', 2, store);
    expect(store.data['codemaster.hints.q1']).toBe('2');
    expect(loadShown('q1', 3, store)).toBe(2);
    expect(loadShown('q2', 3, store)).toBe(0);
    expect(loadShown('q1', 1, store)).toBe(1);
    expect(loadShown('q1', 3, null)).toBe(0);
    expect(() => saveShown('q1', 1, null)).not.toThrow();
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadShown('q1', 3, broken)).toBe(0);
    expect(() => saveShown('q1', 1, broken)).not.toThrow();
  });

  it('labels hints by position out of the total', () => {
    expect(hintLabel(1, 3)).toBe('Hint 1 of 3');
  });
});

describe('hintPanel', () => {
  it('shows nothing until a hint is revealed, and offers the first released hint', () => {
    const panel = hintPanel(state(), 0);
    expect(panel.visible).toEqual([]);
    expect(panel.canReveal).toBe(true);
  });

  it('shows the revealed hints with their labels', () => {
    const panel = hintPanel(state({ totalHints: 3, released: 3, hints: ['First.', 'Second.', 'Third.'] }), 2);
    expect(panel.visible).toEqual([
      { label: 'Hint 1 of 3', text: 'First.' },
      { label: 'Hint 2 of 3', text: 'Second.' },
    ]);
    expect(panel.canReveal).toBe(true);
  });

  it('shows everything once all hints are revealed, with nothing left to reveal', () => {
    const panel = hintPanel(state({ released: 3, hints: ['a', 'b', 'c'] }), 3);
    expect(panel.visible.map((h) => h.label)).toEqual(['Hint 1 of 3', 'Hint 2 of 3', 'Hint 3 of 3']);
    expect(panel.canReveal).toBe(false);
  });

  it('never shows more hints than the server released, even if the stored count is larger', () => {
    const panel = hintPanel(state({ released: 1, hints: ['only one'] }), 5);
    expect(panel.visible).toHaveLength(1);
    expect(panel.canReveal).toBe(false);
  });
});

describe('hint copy', () => {
  it('names the next hint and the total, without mentioning failed attempts', () => {
    expect(copy.hints.ready(hintLabel(2, 5))).toBe('Hint 2 of 5 is ready.');
    expect(copy.hints.allShown(5)).toBe('All 5 hints shown.');
    expect(copy.hints.allShown(1)).toBe('All 1 hint shown.');
    expect(JSON.stringify(copy.hints)).not.toMatch(/attempt|fail/i);
  });

  it('has a hint panel that reveals up to five hints one press at a time', () => {
    const five = state({ totalHints: 5, released: 5, hints: ['1', '2', '3', '4', '5'] });
    let shown = 0;
    for (let i = 0; i < 9; i++) shown = revealNext(shown, five.released);
    expect(shown).toBe(5);
    expect(hintPanel(five, shown).visible).toHaveLength(5);
  });
});
