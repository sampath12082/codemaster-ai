// The logic of the searchable select, kept apart from React so it can be tested without a browser. The skill filter
// has about 300 options; this narrows them as the learner types and groups them under a letter.

export interface SelectOption {
  value: string;
  label: string;
  /** How many items the option would show. Shown beside the label. */
  count?: number;
  disabled?: boolean;
}

export interface OptionGroup {
  heading: string;
  options: SelectOption[];
}

/** The text the combobox shows for an option: "access-control (4)". */
export function optionText(option: SelectOption): string {
  return option.count === undefined ? option.label : `${option.label} (${option.count})`;
}

/**
 * Options whose label contains every typed word, best matches first: a label that starts with the text, then one
 * with a word that starts with it, then the rest in their given order. An empty query keeps every option.
 */
export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const ranked: Array<{ option: SelectOption; rank: number; index: number }> = [];
  options.forEach((option, index) => {
    const label = option.label.toLowerCase();
    if (!words.every((w) => label.includes(w))) return;
    const first = words[0];
    const rank = label.startsWith(first) ? 0 : label.split(/[^a-z0-9]+/).some((part) => part.startsWith(first)) ? 1 : 2;
    ranked.push({ option, rank, index });
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map((r) => r.option);
}

/** Groups by first letter ("A", "B", ...) and keeps digits and symbols together under "#". Order inside a group is kept. */
export function groupOptions(options: SelectOption[]): OptionGroup[] {
  const groups = new Map<string, SelectOption[]>();
  for (const option of options) {
    const first = option.label.charAt(0).toUpperCase();
    const heading = /[A-Z]/.test(first) ? first : '#';
    groups.set(heading, [...(groups.get(heading) ?? []), option]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([heading, items]) => ({ heading, options: items }));
}

/**
 * The options in the order they are listed on screen. A search result is one flat list in match order, so a
 * best match is not buried under its letter; the full list is grouped by letter.
 */
export function visibleOrder(options: SelectOption[], query: string): { groups: OptionGroup[]; flat: SelectOption[] } {
  const matches = filterOptions(options, query);
  const groups = query.trim() ? [{ heading: `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`, options: matches }] : groupOptions(matches);
  return { groups, flat: groups.flatMap((g) => g.options) };
}

/** The next enabled index when moving through a list, wrapping at both ends. Returns -1 when nothing can be chosen. */
export function moveIndex(list: SelectOption[], from: number, step: 1 | -1): number {
  if (list.length === 0 || list.every((o) => o.disabled)) return -1;
  let index = from;
  for (let i = 0; i < list.length; i += 1) {
    index = (index + step + list.length) % list.length;
    if (!list[index].disabled) return index;
  }
  return -1;
}

export function firstEnabled(list: SelectOption[]): number {
  return list.findIndex((o) => !o.disabled);
}

export function lastEnabled(list: SelectOption[]): number {
  for (let i = list.length - 1; i >= 0; i -= 1) if (!list[i].disabled) return i;
  return -1;
}

export type ComboAction =
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'move'; step: 1 | -1 }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'type'; text: string };

export interface ComboState {
  open: boolean;
  query: string;
  /** Index into the visible (flat) list, or -1. */
  active: number;
}

/** Updates the state for one key or edit. The list is the flat visible list for the state's own query. */
export function reduce(state: ComboState, action: ComboAction, list: (query: string) => SelectOption[]): ComboState {
  switch (action.type) {
    case 'open':
      return state.open ? state : { ...state, open: true, active: firstEnabled(list(state.query)) };
    case 'close':
      return { open: false, query: '', active: -1 };
    case 'type': {
      const next = list(action.text);
      return { open: true, query: action.text, active: firstEnabled(next) };
    }
    case 'move': {
      const items = list(state.query);
      const from = state.open ? state.active : step0(action.step, items.length);
      return { ...state, open: true, active: moveIndex(items, from, action.step) };
    }
    case 'first':
      return { ...state, open: true, active: firstEnabled(list(state.query)) };
    case 'last':
      return { ...state, open: true, active: lastEnabled(list(state.query)) };
  }
}

// Opening with the arrow keys starts before the first item (down) or after the last (up).
function step0(step: 1 | -1, length: number): number {
  return step === 1 ? -1 : length;
}
