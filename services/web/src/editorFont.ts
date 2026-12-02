// Font size of the code editor. The learner picks one of a few steps; the choice is remembered on this device.

export const FONT_SIZES = [12, 13, 14, 15, 16, 18, 20] as const;
export const FONT_DEFAULT = 14;
const FONT_KEY = 'codemaster.editorFontSize';

export type FontChange = 'smaller' | 'larger' | 'reset';

/** The next size for a change. Steps stop at the smallest and largest size; reset goes back to the default. */
export function nextFontSize(current: number, change: FontChange): number {
  if (change === 'reset') return FONT_DEFAULT;
  const index = FONT_SIZES.indexOf(current as (typeof FONT_SIZES)[number]);
  const from = index === -1 ? FONT_SIZES.indexOf(FONT_DEFAULT as (typeof FONT_SIZES)[number]) : index;
  const to = change === 'smaller' ? from - 1 : from + 1;
  return FONT_SIZES[Math.min(FONT_SIZES.length - 1, Math.max(0, to))];
}

/** A stored value is used only when it is one of the steps. Anything else gives the default. */
export function parseFontSize(value: string | null): number {
  const n = Number(value);
  return (FONT_SIZES as readonly number[]).includes(n) ? n : FONT_DEFAULT;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadFontSize(store: Store | null = browserStore()): number {
  try {
    return parseFontSize(store ? store.getItem(FONT_KEY) : null);
  } catch {
    return FONT_DEFAULT;
  }
}

export function saveFontSize(size: number, store: Store | null = browserStore()): void {
  try {
    store?.setItem(FONT_KEY, String(size));
  } catch {
    // The size still applies to this visit.
  }
}
