import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SearchableSelect } from './components/SearchableSelect';
import {
  filterOptions,
  firstEnabled,
  groupOptions,
  lastEnabled,
  moveIndex,
  optionText,
  reduce,
  visibleOrder,
  type ComboState,
  type SelectOption,
} from './searchableSelect';

const skills: SelectOption[] = [
  { value: 'access-control', label: 'access-control', count: 4 },
  { value: 'acks', label: 'acks', count: 1 },
  { value: 'acl', label: 'acl', count: 0, disabled: true },
  { value: 'spring-security', label: 'spring-security', count: 12 },
  { value: 'security-groups', label: 'security-groups', count: 3 },
  { value: '3rd-party', label: '3rd-party', count: 2 },
];

describe('option text', () => {
  it('shows the count when there is one', () => {
    expect(optionText(skills[0])).toBe('access-control (4)');
    expect(optionText({ value: 'x', label: 'x' })).toBe('x');
  });
});

describe('filterOptions', () => {
  it('keeps everything for an empty query', () => {
    expect(filterOptions(skills, '  ')).toEqual(skills);
  });

  it('matches anywhere in the label, ignoring case', () => {
    expect(filterOptions(skills, 'ACL').map((o) => o.value)).toEqual(['acl']);
  });

  it('puts labels that start with the text first, then labels with a word that does, then the rest', () => {
    expect(filterOptions(skills, 'sec').map((o) => o.value)).toEqual(['security-groups', 'spring-security']);
    expect(filterOptions(skills, 'ac').map((o) => o.value)).toEqual(['access-control', 'acks', 'acl']);
    expect(filterOptions(skills, 'ontr').map((o) => o.value)).toEqual(['access-control']);
  });

  it('needs every typed word to match', () => {
    expect(filterOptions(skills, 'security spring').map((o) => o.value)).toEqual(['spring-security']);
    expect(filterOptions(skills, 'zzz')).toEqual([]);
  });
});

describe('groupOptions', () => {
  it('groups by first letter, with digits and symbols together at the end', () => {
    const groups = groupOptions(skills);
    expect(groups.map((g) => g.heading)).toEqual(['A', 'S', '#']);
    expect(groups[0].options.map((o) => o.value)).toEqual(['access-control', 'acks', 'acl']);
    expect(groups[2].options.map((o) => o.value)).toEqual(['3rd-party']);
  });
});

describe('visibleOrder', () => {
  it('lists letters when nothing is typed and one ranked list when something is', () => {
    expect(visibleOrder(skills, '').groups.length).toBe(3);
    const searched = visibleOrder(skills, 'sec');
    expect(searched.groups).toHaveLength(1);
    expect(searched.groups[0].heading).toBe('2 matches');
    expect(searched.flat).toEqual(searched.groups[0].options);
  });

  it('says "1 match" in the singular', () => {
    expect(visibleOrder(skills, 'acl').groups[0].heading).toBe('1 match');
  });
});

describe('moving through the list', () => {
  it('skips options that cannot be chosen and wraps at both ends', () => {
    const list = visibleOrder(skills, '').flat;
    const acl = list.findIndex((o) => o.value === 'acl');
    expect(moveIndex(list, acl - 1, 1)).toBe(acl + 1);
    expect(moveIndex(list, acl + 1, -1)).toBe(acl - 1);
    expect(moveIndex(list, list.length - 1, 1)).toBe(0);
    expect(moveIndex(list, 0, -1)).toBe(list.length - 1);
  });

  it('finds nothing in an empty or fully disabled list', () => {
    const disabled: SelectOption[] = [{ value: 'a', label: 'a', disabled: true }];
    expect(moveIndex([], -1, 1)).toBe(-1);
    expect(moveIndex(disabled, -1, 1)).toBe(-1);
    expect(firstEnabled(disabled)).toBe(-1);
    expect(lastEnabled(disabled)).toBe(-1);
  });

  it('finds the first and last option that can be chosen', () => {
    const list: SelectOption[] = [
      { value: 'a', label: 'a', disabled: true },
      { value: 'b', label: 'b' },
      { value: 'c', label: 'c' },
      { value: 'd', label: 'd', disabled: true },
    ];
    expect(firstEnabled(list)).toBe(1);
    expect(lastEnabled(list)).toBe(2);
  });
});

describe('keyboard state', () => {
  const list = (query: string) => visibleOrder(skills, query).flat;
  const closed: ComboState = { open: false, query: '', active: -1 };

  it('ArrowDown opens the list on the first option, ArrowUp on the last', () => {
    expect(reduce(closed, { type: 'move', step: 1 }, list)).toEqual({ open: true, query: '', active: 0 });
    expect(reduce(closed, { type: 'move', step: -1 }, list)).toEqual({ open: true, query: '', active: list('').length - 1 });
  });

  it('typing opens the list and highlights the best match', () => {
    const state = reduce(closed, { type: 'type', text: 'sec' }, list);
    expect(state.open).toBe(true);
    expect(state.query).toBe('sec');
    expect(list('sec')[state.active].value).toBe('security-groups');
  });

  it('typing something with no match highlights nothing', () => {
    expect(reduce(closed, { type: 'type', text: 'zzz' }, list).active).toBe(-1);
  });

  it('Home and End jump to the ends of an open list', () => {
    const open = reduce(closed, { type: 'open' }, list);
    expect(reduce(open, { type: 'last' }, list).active).toBe(list('').length - 1);
    expect(reduce(open, { type: 'first' }, list).active).toBe(0);
  });

  it('closing forgets the typed text', () => {
    const typed = reduce(closed, { type: 'type', text: 'sec' }, list);
    expect(reduce(typed, { type: 'close' }, list)).toEqual(closed);
  });
});

describe('SearchableSelect markup', () => {
  const html = (value: string) =>
    renderToStaticMarkup(createElement(SearchableSelect, { label: 'Skill', value, options: skills, allLabel: 'All skills (592)', onChange: () => {} }));

  it('is a labelled combobox that controls a closed listbox', () => {
    const out = html('');
    expect(out).toContain('<label for=');
    expect(out).toContain('role="combobox"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain('aria-autocomplete="list"');
    expect(out).toContain('role="listbox"');
    expect(out).toContain('hidden=""');
    expect(out).toContain('value="All skills (592)"');
  });

  it('shows the chosen option with its count when closed', () => {
    expect(html('spring-security')).toContain('value="spring-security (12)"');
  });

  it('keeps the option strings out of the page until the list is opened', () => {
    expect(html('')).not.toContain('role="option"');
  });
});
