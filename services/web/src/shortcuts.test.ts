import { describe, expect, it } from 'vitest';
import { choiceIndexForKey, codeAction, isHelpKey, isTypingTarget } from './shortcuts';

describe('codeAction: run and submit keys', () => {
  it('Ctrl+Enter and Cmd+Enter run the sample tests', () => {
    expect(codeAction({ key: 'Enter', ctrlKey: true })).toBe('run');
    expect(codeAction({ key: 'Enter', metaKey: true })).toBe('run');
  });

  it('Ctrl+Shift+Enter submits', () => {
    expect(codeAction({ key: 'Enter', ctrlKey: true, shiftKey: true })).toBe('submit');
    expect(codeAction({ key: 'Enter', metaKey: true, shiftKey: true })).toBe('submit');
  });

  it('plain Enter, other keys and Alt combinations do nothing', () => {
    expect(codeAction({ key: 'Enter' })).toBeNull();
    expect(codeAction({ key: 'Enter', shiftKey: true })).toBeNull();
    expect(codeAction({ key: 'Enter', ctrlKey: true, altKey: true })).toBeNull();
    expect(codeAction({ key: 'r', ctrlKey: true })).toBeNull();
  });
});

describe('choiceIndexForKey: quiz option keys', () => {
  it('maps 1 to 4 and A to D to option indexes', () => {
    expect(choiceIndexForKey('1', 4)).toBe(0);
    expect(choiceIndexForKey('4', 4)).toBe(3);
    expect(choiceIndexForKey('a', 4)).toBe(0);
    expect(choiceIndexForKey('D', 4)).toBe(3);
  });

  it('ignores keys beyond the number of options and other keys', () => {
    expect(choiceIndexForKey('3', 2)).toBeNull();
    expect(choiceIndexForKey('c', 2)).toBeNull();
    expect(choiceIndexForKey('5', 9)).toBeNull();
    expect(choiceIndexForKey('Enter', 4)).toBeNull();
    expect(choiceIndexForKey('0', 4)).toBeNull();
  });
});

describe('isHelpKey and isTypingTarget', () => {
  it('opens help on a question mark, with or without Shift', () => {
    expect(isHelpKey({ key: '?', shiftKey: true })).toBe(true);
    expect(isHelpKey({ key: '?' })).toBe(true);
    expect(isHelpKey({ key: '/', shiftKey: true })).toBe(false);
    expect(isHelpKey({ key: '?', ctrlKey: true })).toBe(false);
  });

  it('recognises inputs, text areas, selects and the code editor as typing places', () => {
    expect(isTypingTarget({ tagName: 'input' })).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTypingTarget({ tagName: 'select' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', closest: (s: string) => (s === '.cm-editor' ? {} : null) })).toBe(true);
  });

  it('lets buttons, choices and plain page elements receive single-key shortcuts', () => {
    expect(isTypingTarget({ tagName: 'BUTTON', closest: () => null })).toBe(false);
    expect(isTypingTarget({ tagName: 'INPUT', type: 'radio' })).toBe(false);
    expect(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);
    expect(isTypingTarget({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget(null)).toBe(false);
  });
});
