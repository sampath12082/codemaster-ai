import type { Page } from '@playwright/test';
import { answerOnce, axeViolations, expect, overflowsSideways, readTracks, signInWithToken, solveQuiz, test, useTheme } from './helpers';

// Tracks: the list with progress rings, a track page with Continue, and previous, next and the sidebar following
// the track the learner came from. The expected tracks come from the committed generated file and the API list.

const cards = (page: Page) => page.locator('a.track-card');
const sidebarTitle = (page: Page) => page.locator('.qside-title');

test.describe('Tracks', () => {
  test('the Tracks page lists every track with its progress, grouped by technology', async ({ page, token, questions }) => {
    const tracks = readTracks(questions);
    await signInWithToken(page, token);
    await page.goto('/#/tracks');

    await expect(page.getByRole('heading', { level: 1, name: 'Tracks' })).toBeVisible();
    await expect(cards(page)).toHaveCount(tracks.length);
    const first = tracks[0];
    const card = cards(page).filter({ hasText: first.title }).first();
    await expect(card).toHaveAttribute('href', `#/tracks/${first.id}`);
    await expect(card).toContainText(`0 of ${first.questions.length} solved`);
    await expect(card.getByRole('img', { name: `0 of ${first.questions.length} solved` })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Java' })).toBeVisible();
  });

  test('the main menu and the library lead to the Tracks page', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await page.getByRole('link', { name: 'Browse tracks' }).click();
    await expect(page).toHaveURL(/#\/tracks$/);
    await page.goto('/#/library');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tracks' }).click();
    await expect(page).toHaveURL(/#\/tracks$/);
  });

  test('a track page lists its questions in order and Start opens the first one inside the track', async ({ page, token, questions }) => {
    const track = readTracks(questions).find((t) => t.questions.length >= 3)!;
    const byId = new Map(questions.map((q) => [q.id, q]));
    await signInWithToken(page, token);
    await page.goto(`/#/tracks/${track.id}`);

    await expect(page.getByRole('heading', { level: 1, name: track.title })).toBeVisible();
    const rows = page.locator('.track-list a.track-row');
    await expect(rows).toHaveCount(track.questions.length);
    for (const [i, id] of track.questions.slice(0, 3).entries()) {
      await expect(rows.nth(i)).toHaveAttribute('href', `#/q/${id}?track=${track.id}`);
      await expect(rows.nth(i)).toContainText(byId.get(id)!.title);
    }

    const start = page.getByRole('link', { name: /^Start:/ });
    await expect(start).toHaveAttribute('href', `#/q/${track.questions[0]}?track=${track.id}`);
    await start.click();
    await expect(page.getByRole('heading', { level: 1, name: byId.get(track.questions[0])!.title })).toBeVisible();
  });

  test('Continue skips what is solved, and the ring counts solved and attempted', async ({ page, token, request, questions }) => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    const track = readTracks(questions).find((t) => {
      const [a, b] = t.questions.map((id) => byId.get(id)!);
      return t.questions.length >= 3 && (a.type === 'MCQ' || a.type === 'TRUE_FALSE') && b !== undefined;
    });
    test.skip(!track, 'needs a track that starts with a single-answer quiz');
    // Solve the first question, then answer the following ones once until one is left attempted. A lucky guess solves one.
    expect(await solveQuiz(request, token, byId.get(track!.questions[0])!)).toBe(true);
    const solved = new Set([track!.questions[0]]);
    let attemptedId: string | null = null;
    for (const id of track!.questions.slice(1)) {
      const outcome = await answerOnce(request, token, byId.get(id)!);
      if (outcome === 'solved') solved.add(id);
      if (outcome === 'attempted') {
        attemptedId = id;
        break;
      }
    }
    test.skip(attemptedId === null, 'no single-answer quiz in the track to leave attempted');
    const nextId = track!.questions.find((id) => !solved.has(id))!;

    await signInWithToken(page, token);
    await page.goto(`/#/tracks/${track!.id}`);

    const total = track!.questions.length;
    await expect(page.getByRole('img', { name: `${solved.size} of ${total} solved, 1 attempted` })).toBeVisible();
    const next = page.getByRole('link', { name: /^Continue:/ });
    await expect(next).toHaveAttribute('href', `#/q/${nextId}?track=${track!.id}`);
    await expect(page.locator('.track-row.solved')).toHaveCount(solved.size);
    await expect(page.locator('.track-row.attempted')).toHaveCount(1);

    await page.goto('/#/tracks');
    await expect(cards(page).filter({ hasText: track!.title }).first()).toContainText(`${solved.size} of ${total} solved`);
  });

  test('the sidebar and previous and next follow the track the question was opened from', async ({ page, token, questions }) => {
    const track = readTracks(questions).find((t) => t.questions.length >= 3)!;
    await signInWithToken(page, token);
    await page.goto(`/#/q/${track.questions[0]}?track=${track.id}`);

    await expect(sidebarTitle(page)).toContainText(track.title);
    await expect(page.locator('.qside-list .qside-row')).toHaveCount(track.questions.length);
    await expect(page.getByRole('navigation', { name: 'Question navigation' })).toContainText(`1 of ${track.questions.length} in track`);
    await expect(page.getByRole('link', { name: `← ${track.title}` })).toHaveAttribute('href', `#/tracks/${track.id}`);

    await page.getByRole('link', { name: 'Next ›' }).click();
    await expect(page).toHaveURL(new RegExp(`#/q/${track.questions[1]}\\?track=${track.id}$`));
    await expect(page.getByRole('navigation', { name: 'Question navigation' })).toContainText(`2 of ${track.questions.length} in track`);
    await expect(sidebarTitle(page)).toContainText(track.title);

    await page.getByRole('link', { name: '‹ Previous' }).click();
    await expect(page).toHaveURL(new RegExp(`#/q/${track.questions[0]}\\?track=${track.id}$`));
  });

  test('a question opened from the library keeps the library list, and an unknown track falls back to it', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${questions[0].id}`);
    await expect(sidebarTitle(page)).toContainText('Questions');
    await expect(page.getByRole('link', { name: '← All questions' })).toBeVisible();

    await page.goto(`/#/q/${questions[0].id}?track=no-such-track`);
    await expect(sidebarTitle(page)).toContainText('Questions');
    await expect(page.getByRole('link', { name: '← All questions' })).toBeVisible();
  });

  test('an unknown track shows a message and a way back', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/tracks/no-such-track');
    await expect(page.getByRole('heading', { name: 'Track not found' })).toBeVisible();
    await page.getByRole('link', { name: '← All tracks' }).click();
    await expect(page).toHaveURL(/#\/tracks$/);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations on the tracks pages (${theme})`, async ({ page, token, questions }) => {
      const track = readTracks(questions)[0];
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await page.goto('/#/tracks');
      await expect(cards(page).first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await page.goto(`/#/tracks/${track.id}`);
      await expect(page.locator('.track-list a.track-row').first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width without sideways scrolling', async ({ page, token, questions }) => {
    const track = readTracks(questions)[0];
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await page.goto('/#/tracks');
    await expect(cards(page).first()).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
    await page.goto(`/#/tracks/${track.id}`);
    await expect(page.locator('.track-list a.track-row').first()).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
    await page.goto(`/#/q/${track.questions[0]}?track=${track.id}`);
    await expect(page.locator('.qside-title, .qside-toggle').first()).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
  });
});
