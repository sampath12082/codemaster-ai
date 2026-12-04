/**
 * Every line of interface copy for the shell, the library, tracks, progress, review and the interview setup lives
 * here. Voice: direct, calm, encouraging. Short sentences. No exclamation marks. Each message names the next action.
 * Tests in copy.test.ts keep the voice rules (no exclamation marks, no filler).
 */
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const copy = {
  brand: { name: 'CodeMaster AI', tagline: 'Ship the answer.' },

  nav: {
    label: 'Main',
    questions: 'Questions',
    tracks: 'Tracks',
    review: 'Review',
    interview: 'Mock interview',
    resume: 'Resume interview',
    progress: 'My progress',
    account: 'Account',
    signOut: 'Sign out',
    menu: 'Menu',
    darkMode: 'Dark mode',
    darkOnHint: 'Dark mode is on. Switch to light.',
    darkOffHint: 'Switch to dark mode',
    loading: 'Loading…',
  },

  library: {
    title: 'Questions',
    blurb: 'Pick one, write the answer, ship it. Every question is tagged by technology version.',
    count: (shown: number, total: number) => `${shown} of ${total} questions`,
    totals: (solved: number, total: number) => `${solved} of ${total} solved`,
    dailyHeading: 'Daily challenge',
    dailyCta: 'Start today’s challenge',
    dailyDone: 'Nothing left to try. Every question is solved. Come back when new ones are added.',
    reviewLink: (due: number) => (due === 0 ? 'Nothing due for review' : `${plural(due, 'question')} due for review`),
    reviewHint: (due: number) => (due === 0 ? 'Missed and flagged questions come back here.' : 'Back after 1, 3, 7 and 14 days.'),
    sortBy: 'Sort by',
    viewGroup: 'View',
    compact: 'Compact list',
    saved: (n: number) => `Saved (${n})`,
    browseTracks: 'Browse tracks',
    loadError: (why: string) => `Could not load questions: ${why}`,
    loading: 'Loading questions…',
    emptySavedTitle: 'No saved questions',
    emptySaved: 'Nothing saved yet. Press the star on a question to keep it here.',
    emptySavedAction: 'Show all questions',
    emptyMatchTitle: 'No matching questions',
    emptyMatch: 'No questions match these filters. Clear them to see everything.',
    emptyMatchAction: 'Clear filters',
  },

  tracks: {
    title: 'Tracks',
    blurb: 'Each track is one topic from the concept map, easiest question first. Pick one and keep going.',
    browseAll: 'Browse all questions',
    loading: 'Loading tracks…',
    loadError: (why: string) => `Could not load tracks: ${why}`,
    fraction: (solved: number, total: number) => `${solved}/${total}`,
    progressLabel: (title: string, solved: number, total: number) => `${title}: ${solved} of ${total} solved`,
    continue: 'Continue',
    start: 'Start',
    done: 'Done',
    otherDomain: 'More topics',
  },

  progress: {
    title: 'My progress',
    loading: 'Loading your progress…',
    loadError: (why: string) => `Could not load your progress: ${why}`,
    line: (solved: number, streak: number) =>
      solved === 0
        ? 'Nothing solved yet. Open a question and make the first one count.'
        : `${solved} solved. ${streak === 0 ? 'Start a streak today.' : `${streak}-day streak. Keep the run going.`}`,
    solved: 'Solved',
    attempted: 'Attempted, not solved',
    streak: 'Current streak',
    longest: 'Longest streak',
  },

  review: {
    title: 'Review',
    emptyTitle: 'Nothing to review',
    empty: 'Missed questions will land here.',
    emptyAction: 'Browse questions',
    nothingDue: 'Nothing is due today. Your next review is below.',
  },

  interview: {
    title: 'Mock interview',
    blurb: 'A timed round, scored at the end. Start with a preset, or set it up yourself.',
    quickStart: 'Quick start',
    configure: 'Set it up',
    start: 'Start interview',
    historyTitle: 'Interview history',
    historyEmptyTitle: 'No sessions yet',
    historyEmpty: 'No sessions yet. Run your first 45-minute backend round.',
    historyEmptyAction: 'Pick a preset above and start.',
  },

  solve: {
    solvedNext: (next: string) => `Solved. Next: ${next}.`,
    solved: 'Solved.',
    next: 'Next question',
    skip: 'Skip to next question',
  },

  hints: {
    first: 'Need a hint?',
    next: 'Show next hint',
    ready: (label: string) => `${label} is ready.`,
    allShown: (total: number) => `All ${plural(total, 'hint')} shown.`,
  },
} as const;
