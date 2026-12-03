import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { optionText, reduce, visibleOrder, type ComboState, type SelectOption } from '../searchableSelect';
import '../combobox.css';

interface Props {
  label: string;
  value: string;
  options: SelectOption[];
  /** The text of the "no filter" choice that sits at the top of the list, e.g. "All skills (592)". */
  allLabel: string;
  onChange: (value: string) => void;
}

/**
 * A select with type-ahead, for lists too long to scroll. It follows the ARIA 1.2 editable combobox pattern with a
 * listbox popup: the input keeps focus, the arrow keys move a highlighted option (aria-activedescendant), Enter
 * chooses it, Escape closes the list without changing anything. Without typing, options are grouped by first letter.
 *
 * Intended keyboard behaviour (covered by e2e):
 * - Enter with an option highlighted chooses it and closes the list; with none highlighted it does nothing (the
 *   list stays open, and Enter never submits a surrounding form while the list is open).
 * - Tab closes the list and keeps the current value. Typed text that was not chosen is discarded, so the field
 *   never shows a value that is not applied to the filter. Focus then moves on as normal.
 * - Whenever the field shows its closed text while focused (focus arrives, or Escape/Enter closes the list), the
 *   whole text is selected, so the next typing replaces it. A mouse click opens the list with an empty query, so
 *   the caret is never needed inside the closed text.
 */
export function SearchableSelect({ label, value, options, allLabel, onChange }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const [state, setState] = useState<ComboState>({ open: false, query: '', active: -1 });
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const all: SelectOption = useMemo(() => ({ value: '', label: allLabel }), [allLabel]);
  // The flat list for a query: "all" first when nothing is typed, then the matches in the order they are shown.
  const flatFor = useMemo(() => (query: string): SelectOption[] => {
    const { flat } = visibleOrder(options, query);
    return query.trim() ? flat : [all, ...flat];
  }, [options, all]);

  const { groups } = useMemo(() => visibleOrder(options, state.query), [options, state.query]);
  const showAll = !state.query.trim();
  const flat = useMemo(() => flatFor(state.query), [flatFor, state.query]);
  const selected = options.find((o) => o.value === value);
  const closedText = selected ? optionText(selected) : allLabel;

  // Escape and Enter swap the typed query for the closed text, which moves the caret to the end. A later .focus() on
  // an input that already has focus fires no focus event, so select the text here instead.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !state.open && document.activeElement === input.current) input.current?.select();
    wasOpen.current = state.open;
  }, [state.open]);

  // Keeps the highlighted option in view as the arrow keys move through a long list.
  useEffect(() => {
    if (!state.open || state.active < 0) return;
    document.getElementById(`${id}-opt-${state.active}`)?.scrollIntoView({ block: 'nearest' });
  }, [state.open, state.active, id]);

  function dispatch(action: Parameters<typeof reduce>[1]) {
    setState((s) => reduce(s, action, flatFor));
  }

  function choose(option: SelectOption | undefined) {
    if (!option || option.disabled) return;
    onChange(option.value);
    setState({ open: false, query: '', active: -1 });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        dispatch({ type: 'move', step: 1 });
        break;
      case 'ArrowUp':
        e.preventDefault();
        dispatch({ type: 'move', step: -1 });
        break;
      case 'Home':
        if (state.open) {
          e.preventDefault();
          dispatch({ type: 'first' });
        }
        break;
      case 'End':
        if (state.open) {
          e.preventDefault();
          dispatch({ type: 'last' });
        }
        break;
      case 'Enter':
        if (state.open) {
          e.preventDefault();
          choose(flat[state.active]);
        }
        break;
      case 'Escape':
        if (state.open) {
          // The page's own Escape handlers (a sheet, the shortcuts dialog) must not also fire.
          e.preventDefault();
          e.stopPropagation();
          dispatch({ type: 'close' });
        }
        break;
      case 'Tab':
        dispatch({ type: 'close' });
        break;
      default:
    }
  }

  const activeId = state.open && state.active >= 0 ? `${id}-opt-${state.active}` : undefined;
  let counter = showAll ? 1 : 0; // index of the next option in the flat list; "all" is index 0 when shown

  const row = (option: SelectOption, index: number) => (
    <div
      key={option.value || '__all'}
      id={`${id}-opt-${index}`}
      role="option"
      aria-selected={option.value === value}
      aria-disabled={option.disabled || undefined}
      className={`combo-option${index === state.active ? ' active' : ''}${option.disabled ? ' disabled' : ''}${option.value === value ? ' selected' : ''}`}
      // The input keeps focus, so a click must not blur it before the choice is made.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => choose(option)}
      onMouseMove={() => state.active !== index && !option.disabled && setState((s) => ({ ...s, active: index }))}
    >
      {optionText(option)}
    </div>
  );

  return (
    <div className="combo">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="combo-field">
        <input
          id={`${id}-input`}
          ref={input}
          type="text"
          role="combobox"
          aria-expanded={state.open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          value={state.open ? state.query : closedText}
          placeholder={state.open ? `Type to search ${options.length} options` : undefined}
          onChange={(e) => dispatch({ type: 'type', text: e.target.value })}
          onFocus={(e) => e.currentTarget.select()}
          onClick={() => (state.open ? undefined : dispatch({ type: 'open' }))}
          onBlur={() => dispatch({ type: 'close' })}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="combo-toggle"
          tabIndex={-1}
          aria-label={`Show ${label.toLowerCase()} options`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current?.focus();
            dispatch(state.open ? { type: 'close' } : { type: 'open' });
          }}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div id={listId} ref={list} role="listbox" aria-label={label} className="combo-list" hidden={!state.open}>
          {state.open && showAll && row(all, 0)}
          {state.open && groups.map((group) => {
            const headingId = `${id}-g-${group.heading}`;
            return (
              <div key={group.heading} role="group" aria-labelledby={headingId}>
                <div id={headingId} className="combo-group" role="presentation">{group.heading}</div>
                {group.options.map((option) => row(option, counter++))}
              </div>
            );
          })}
          {state.open && flat.length === 0 && <div className="combo-empty" role="presentation">No {label.toLowerCase()} matches &ldquo;{state.query}&rdquo;</div>}
        </div>
      </div>
      <span className="visually-hidden" role="status">
        {state.open ? (flat.length === 0 ? 'No matches' : `${flat.length} ${flat.length === 1 ? 'option' : 'options'} available`) : ''}
      </span>
    </div>
  );
}
