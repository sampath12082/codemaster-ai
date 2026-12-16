import type { APIRequestContext, Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, registerAndLogin, signInWithToken, startSomething, test, uniqueEmail, useTheme, type Question } from './helpers';

// Interview v2: presets, mixed technologies, weak areas, pause and resume, history with a trend chart, the review
// queue and activity feed, and the printable report. Everything the learner keeps lives in this browser's
// localStorage, so the tests read and write it the way a reload or a later visit would.

const roundTimer = (page: Page) => page.getByRole('timer', { name: 'Round time left', exact: true });
const timer = (page: Page) => page.getByRole('timer', { name: 'Time left', exact: true });
const progress = (page: Page) => page.locator('.interview-bar span').first();
const field = (page: Page, label: string) => page.locator('form.setup label', { hasText: label });

// Limits the question pool the interview draws from, by a test on the summary row.
async function limitPool(page: Page, keep: (row: unknown[], fields: string[]) => boolean) {
  await page.route('**/api/v1/questions/summaries', async (route) => {
    const response = await route.fetch();
    if (response.status() === 304) {
      await route.fulfill({ response });
      return;
    }
    const table: { fields: string[]; rows: unknown[][] } = await response.json();
    await route.fulfill({ response, json: { fields: table.fields, rows: table.rows.filter((r) => keep(r, table.fields)) } });
  });
}

const codeOnly = (row: unknown[], fields: string[]) => row[fields.indexOf('answerMode')] === 'CODE';

async function openSetup(page: Page) {
  await page.goto('/#/interview');
  // Going to the same hash does not leave a finished round's summary, so a reload gives the setup form.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Timed mock interview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start interview' })).toBeEnabled();
}

async function startPlain(page: Page, questions = 1) {
  await field(page, 'Level').locator('select').selectOption('EASY');
  await field(page, 'Questions').locator('input').fill(String(questions));
  await page.getByRole('button', { name: 'Start interview' }).click();
  await expect(progress(page)).toHaveText(`Question 1 of ${questions}`);
}

const seconds = (mmss: string) => {
  const [m, s] = mmss.split(':').map(Number);
  return m * 60 + s;
};

function wrongAnswer(q: Question, right: number | boolean): number | boolean {
  return q.type === 'TRUE_FALSE' ? !right : right === 0 ? 1 : 0;
}

async function rightAnswer(request: APIRequestContext, q: Question): Promise<number | boolean> {
  const probe = await registerAndLogin(request, uniqueEmail('probe'));
  const guesses: (number | boolean)[] = q.type === 'TRUE_FALSE' ? [true, false] : [0, 1, 2, 3];
  for (const answer of guesses) {
    const res = await request.post(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, {
      headers: { Authorization: `Bearer ${probe}` },
      data: { answer },
    });
    if (res.ok() && (await res.json()).correct === true) return answer;
  }
  throw new Error(`no right answer found for ${q.id}`);
}

const keys = (page: Page, prefix: string) => page.evaluate((p) => Object.keys(localStorage).filter((k) => k.startsWith(p)), prefix);
const stored = (page: Page, prefix: string) => page.evaluate((p) => {
  const key = Object.keys(localStorage).find((k) => k.startsWith(p));
  return key ? JSON.parse(localStorage.getItem(key) ?? 'null') : null;
}, prefix);

test.describe('Interview v2: presets, mixes and weak areas', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
  });

  test('the four presets are offered, and a preset sets a mixed whole-round setup', async ({ page }) => {
    await openSetup(page);
    for (const name of ['Java backend 45 min', 'Spring + AWS 60 min', 'Distributed systems 45 min', 'Quick 20-minute warm-up']) {
      await expect(page.getByRole('button', { name })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Practise my weak areas' })).toBeVisible();

    await page.getByRole('button', { name: 'Spring + AWS 60 min' }).click();
    await expect(page.getByRole('button', { name: 'Spring + AWS 60 min' })).toHaveAttribute('aria-pressed', 'true');
    await expect(field(page, 'Technology').locator('select')).toHaveValue('__mixed');
    await expect(field(page, 'Timing').locator('select')).toHaveValue('wholeRound');
    await expect(page.locator('.preset-note')).toContainText('Spring Boot, AWS');
    await expect(page.locator('.preset-note')).toContainText('about 60 minutes');
    await expect(page.locator('.total-time')).toContainText('Total time:');

    // Choosing a single technology again leaves the preset.
    await field(page, 'Technology').locator('select').selectOption('JAVA');
    await expect(page.getByRole('button', { name: 'Spring + AWS 60 min' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.preset-note')).toHaveCount(0);
  });

  test('a preset draws within its time and uses one shared clock', async ({ page }) => {
    await openSetup(page);
    await page.getByRole('button', { name: 'Quick 20-minute warm-up' }).click();
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(roundTimer(page)).toBeVisible();
    const left = seconds(await roundTimer(page).innerText());
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(20 * 60);
    await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
  });

  test('mixed technologies draw from more than one technology', async ({ page, questions }) => {
    await openSetup(page);
    await field(page, 'Technology').locator('select').selectOption('__mixed');
    await field(page, 'Questions').locator('input').fill('6');
    await field(page, 'Timing').locator('select').selectOption('wholeRound');
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(progress(page)).toHaveText('Question 1 of 6');
    const titles = await page.locator('.qside-row').allInnerTexts();
    expect(titles).toHaveLength(6);
    const technologies = new Set(
      questions.filter((q) => titles.some((t) => t.includes(q.title))).map((q) => q.technology),
    );
    expect(technologies.size).toBeGreaterThan(1);
  });

  test('practise my weak areas says so when nothing was tried yet', async ({ page }) => {
    await openSetup(page);
    await page.getByRole('button', { name: 'Practise my weak areas' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Nothing to practise yet' })).toBeVisible();
  });

  test('practise my weak areas draws a question the learner missed', async ({ page, request, token, questions }) => {
    const missed = await startSomething(request, token, questions);
    await openSetup(page);
    await page.getByRole('button', { name: 'Practise my weak areas' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^Practising \d+ questions/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Practise my weak areas' })).toHaveAttribute('aria-pressed', 'true');
    await expect(field(page, 'Technology').locator('select')).toBeDisabled();
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(progress(page)).toContainText('Question 1 of');
    await expect(page.locator('.qside-row', { hasText: missed.title })).toBeVisible();
  });
});

test.describe('Interview v2: pause and resume', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await limitPool(page, codeOnly);
    await openSetup(page);
  });

  test('pausing stops the clock, and the round survives a reload', async ({ page }) => {
    await startPlain(page, 2);
    await expect.poll(async () => seconds(await timer(page).innerText()), { timeout: 5_000 }).toBeLessThan(600);
    await page.getByRole('button', { name: 'Pause' }).click();

    await expect(page.getByRole('heading', { name: 'Interview paused' })).toBeVisible();
    await expect(timer(page)).toHaveCount(0);
    const text = await page.locator('.paused-card p').first().innerText();
    const frozen = seconds(/with (\d\d:\d\d) left/.exec(text)![1]);
    expect(await keys(page, 'codemaster.interview-paused.')).toHaveLength(1);

    // Time passes while paused and across the reload. None of it is charged.
    await page.waitForTimeout(2_500);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Interview paused' })).toBeVisible();
    await page.getByRole('button', { name: 'Resume interview' }).click();
    await expect(progress(page)).toHaveText('Question 1 of 2');
    const resumed = seconds(await timer(page).innerText());
    expect(resumed).toBeLessThanOrEqual(frozen);
    expect(resumed).toBeGreaterThanOrEqual(frozen - 2);
  });

  test('typed answers come back after a pause and a reload', async ({ page }) => {
    await startPlain(page, 1);
    const q = page.locator('section.interview h2').first();
    await expect(q).not.toHaveText('');
    await page.locator('.cm-editor').first().waitFor();
    await page.getByRole('textbox', { name: 'Answer' }).click();
    await page.keyboard.insertText('// my pause marker');
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Resume interview' }).click();
    await expect(page.locator('.cm-editor').first()).toContainText('my pause marker');
  });

  test('leaving the page while a round runs pauses it', async ({ page }) => {
    await startPlain(page, 1);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Interview paused' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume interview' })).toBeVisible();
  });

  test('discarding a paused round returns to the setup form and forgets it', async ({ page }) => {
    await startPlain(page, 1);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Discard and start over' }).click();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
    expect(await stored(page, 'codemaster.interview-paused.')).toBeNull();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Timed mock interview' })).toBeVisible();
  });

  test('a paused round keeps no question text or tests on the device', async ({ page }) => {
    await startPlain(page, 1);
    await page.getByRole('button', { name: 'Pause' }).click();
    const saved = JSON.stringify(await stored(page, 'codemaster.interview-paused.'));
    expect(saved).not.toMatch(/statement|hiddenTests|referenceSolution/i);
  });
});

test.describe('Interview v2: history, review feed and report', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await limitPool(page, codeOnly);
  });

  async function finishRound(page: Page) {
    await openSetup(page);
    await startPlain(page, 1);
    await page.getByRole('button', { name: 'End and score' }).click();
    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
  }

  test('a finished interview joins the history with a chart and a table', async ({ page }) => {
    await openSetup(page);
    await expect(page.getByText('No interviews yet.')).toBeVisible();
    await finishRound(page);
    await finishRound(page);

    const history = page.locator('.interview-history');
    await expect(history.getByRole('heading', { name: 'Interview history' })).toBeVisible();
    await expect(history).toContainText('2 interviews');
    const chart = history.getByRole('img', { name: 'Interview score trend' });
    await expect(chart).toBeVisible();
    await expect(chart).toHaveAccessibleDescription(/Scores of your last 2 interviews/);
    await history.getByText('Show scores as a table').click();
    await expect(history.locator('tbody tr')).toHaveCount(2);
    expect(await stored(page, 'codemaster.interview-history.')).toHaveLength(2);

    // The history is also on the setup form, and survives a reload.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Timed mock interview' })).toBeVisible();
    await expect(page.locator('.interview-history')).toContainText('2 interviews');
  });

  test('a quiz answered wrongly in the interview joins the review queue and the activity log', async ({ page, request, questions }) => {
    const q = questions.find((x) => x.answerMode === 'QUIZ' && (x.type === 'TRUE_FALSE' || x.type === 'MCQ'))!;
    const right = await rightAnswer(request, q);
    const wrong = wrongAnswer(q, right);
    // Only this question is in the pool, so the draw is certain.
    await page.unroute('**/api/v1/questions/summaries');
    await limitPool(page, (row, fields) => row[fields.indexOf('id')] === q.id);
    await openSetup(page);
    await field(page, 'Technology').locator('select').selectOption(q.technology);
    await field(page, 'Level').locator('select').selectOption('');
    await field(page, 'Questions').locator('input').fill('1');
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(progress(page)).toHaveText('Question 1 of 1');
    if (q.type === 'TRUE_FALSE') await page.getByRole('radio', { name: wrong ? 'True' : 'False' }).check();
    else await page.locator(`.choice input[data-option="${wrong as number}"]`).check();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();

    const review = await stored(page, 'codemaster.review.');
    expect(Object.keys(review.items)).toEqual([q.id]);
    expect(review.items[q.id]).toMatchObject({ stage: 0, reason: 'failed' });
    const activity = await stored(page, 'codemaster.activity.');
    expect(Object.values(activity)).toEqual([1]);
  });

  test('the report has a Download PDF button and a print layout without the site chrome', async ({ page }) => {
    await finishRound(page);
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => { (window as unknown as { printed: number }).printed += 1; };
    });
    await page.getByRole('button', { name: 'Download PDF' }).click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('header.topbar')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Download PDF' })).toBeHidden();
    await expect(page.locator('.interview-history')).toBeHidden();
    await expect(page.locator('.print-head')).toBeVisible();
    await expect(page.locator('.print-head')).toContainText('interview report');
    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
    await expect(page.locator('ul.report > li')).toHaveCount(1);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe('rgb(255, 255, 255)');
  });
});

for (const theme of ['light', 'dark'] as const) {
  test.describe(`Interview v2 accessibility and phone layout (${theme})`, () => {
    test.beforeEach(async ({ page, token }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await limitPool(page, codeOnly);
    });

    test('setup, paused and summary pages have no axe violations', async ({ page }) => {
      await openSetup(page);
      await page.getByRole('button', { name: 'Quick 20-minute warm-up' }).click();
      expect(await axeViolations(page)).toEqual([]);

      await page.getByRole('button', { name: 'Start interview' }).click();
      await expect(roundTimer(page)).toBeVisible();
      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByRole('heading', { name: 'Interview paused' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await page.getByRole('button', { name: 'Resume interview' }).click();
      await page.getByRole('button', { name: 'End and score' }).click();
      await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
      await page.locator('.interview-history summary').click();
      expect(await axeViolations(page)).toEqual([]);
    });

    test('nothing scrolls sideways at 390px wide', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 800 });
      await openSetup(page);
      expect(await overflowsSideways(page)).toBe(false);
      await startPlain(page, 1);
      await page.getByRole('button', { name: 'Pause' }).click();
      expect(await overflowsSideways(page)).toBe(false);
      await page.getByRole('button', { name: 'Resume interview' }).click();
      await page.getByRole('button', { name: 'End and score' }).click();
      await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
      await page.locator('.interview-history summary').click();
      expect(await overflowsSideways(page)).toBe(false);
    });
  });
}
