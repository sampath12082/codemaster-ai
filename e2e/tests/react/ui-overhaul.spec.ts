import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { answerOnce, axeViolations, expect, overflowsSideways, readTracks, signInWithToken, startSomething, test, useTheme } from './helpers';

// The glass UI overhaul: the searchable skill filter, the theme button, masked email, loading and empty states,
// track "Continue" cues, focus rings, touch-target sizes, and accessibility in both themes at three widths.

const skillBox = (page: Page) => page.getByRole('combobox', { name: 'Skill' });
const count = (page: Page) => page.locator('.filter-foot span');

test.describe('Searchable skill filter', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(skillBox(page)).toBeVisible();
  });

  test('is a labelled combobox with a closed listbox, and opens grouped by letter with counts', async ({ page }) => {
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(skillBox(page)).toHaveAttribute('aria-autocomplete', 'list');
    await skillBox(page).click();
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'true');
    const list = page.getByRole('listbox', { name: 'Skill' });
    await expect(list).toBeVisible();
    expect(await list.getByRole('group').count()).toBeGreaterThan(5);
    await expect(list.getByRole('option').first()).toHaveText(/^All skills \(\d+\)$/);
    await expect(list.getByRole('option').nth(1)).toHaveText(/^.+ \(\d+\)$/);
  });

  test('typing narrows the list and Enter picks the best match, which filters the library', async ({ page, questions }) => {
    const skill = questions.find((q) => q.technology === 'JAVA')!.skills[0];
    const expected = questions.filter((q) => q.skills.includes(skill));
    await skillBox(page).click();
    await skillBox(page).fill(skill);
    const options = page.getByRole('listbox', { name: 'Skill' }).getByRole('option');
    expect(await options.count()).toBeLessThan(40);
    await expect(options.first()).toContainText(skill);
    await page.keyboard.press('Enter');

    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(skillBox(page)).toHaveValue(new RegExp(`^${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(`));
    await expect(count(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    // The choice is kept in the address, as the old select did.
    expect(decodeURIComponent(page.url())).toContain(`skill=${skill}`);
  });

  test('arrow keys move the highlight, Home and End jump, and Escape closes without changing the filter', async ({ page, questions }) => {
    await skillBox(page).focus();
    await page.keyboard.press('ArrowDown');
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'true');
    const first = await skillBox(page).getAttribute('aria-activedescendant');
    expect(first).toBeTruthy();
    await page.keyboard.press('ArrowDown');
    expect(await skillBox(page).getAttribute('aria-activedescendant')).not.toBe(first);
    await page.keyboard.press('End');
    const last = await skillBox(page).getAttribute('aria-activedescendant');
    await page.keyboard.press('Home');
    expect(await skillBox(page).getAttribute('aria-activedescendant')).toBe(first);
    expect(last).not.toBe(first);

    await page.keyboard.press('Escape');
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(count(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
  });

  test('a search with no match says so, and choosing All skills clears the filter', async ({ page, questions }) => {
    await skillBox(page).click();
    await skillBox(page).fill('zz-no-such-skill-zz');
    await expect(page.getByRole('listbox', { name: 'Skill' })).toContainText('No skill matches');

    await skillBox(page).fill('');
    await page.getByRole('listbox', { name: 'Skill' }).getByRole('option').nth(1).click();
    await expect(count(page)).not.toHaveText(`${questions.length} of ${questions.length} questions`);
    await skillBox(page).click();
    await page.getByRole('option', { name: /^All skills/ }).click();
    await expect(count(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
  });

  test('has no axe violations while open, in both themes', async ({ page }) => {
    await skillBox(page).click();
    expect(await axeViolations(page)).toEqual([]);
    await useTheme(page, 'dark');
    await page.reload();
    await skillBox(page).click();
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe('Header and account', () => {
  test('the theme button is an icon button with a label and a pressed state', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const button = page.getByRole('button', { name: 'Dark mode' });
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(button).toHaveText('');
    await expect(button.locator('svg')).toBeVisible();
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  test('the progress page shows a masked email and keeps the full one for screen readers', async ({ page, token }) => {
    const email = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).email as string;
    await signInWithToken(page, token);
    await page.goto('/#/progress');
    await expect(page.getByRole('heading', { level: 1, name: 'My progress' })).toBeVisible();
    const masked = page.locator('header p [aria-hidden="true"]');
    await expect(masked).toHaveText(/^.\*\*\*.@example\.com$/);
    await expect(masked).not.toHaveText(email);
    await expect(page.locator('header p .visually-hidden')).toHaveText(email);
  });

  test('keyboard focus shows a visible ring on links and buttons', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    // Tab through the page; every link, button and field that takes focus must show a ring.
    let checked = 0;
    for (let i = 0; i < 14 && checked < 6; i += 1) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const style = getComputedStyle(el);
        return { tag: el.tagName, width: parseFloat(style.outlineWidth), style: style.outlineStyle };
      });
      if (!['A', 'BUTTON', 'INPUT', 'SELECT'].includes(focused.tag)) continue;
      const ring = focused.style !== 'none' && focused.width >= 2;
      expect(ring, `${focused.tag} has a focus ring`).toBe(true);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(6);
  });

  test('the main controls are at least 44px tall', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(skillBox(page)).toBeVisible();
    const sizes = await page.evaluate(() => {
      const pick = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ what: `${el.tagName} ${el.textContent?.trim().slice(0, 20) ?? ''}`, h: el.getBoundingClientRect().height }));
      return [...pick('.topbar nav a'), ...pick('.filters select'), ...pick('.filters input'), ...pick('.library-toolbar button'), ...pick('.theme-switch')];
    });
    expect(sizes.length).toBeGreaterThan(8);
    for (const s of sizes) expect(s.h, s.what).toBeGreaterThanOrEqual(43.5);
  });
});

test.describe('Loading and empty states', () => {
  test('the library shows a busy placeholder while the list loads', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.route('**/api/v1/questions/summaries', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto('/#/library');
    const busy = page.locator('[role="status"][aria-busy="true"]');
    await expect(busy).toBeVisible();
    await expect(busy).toContainText('Loading questions…');
    await expect(page.locator('.skeleton').first()).toBeVisible();
    await expect(skillBox(page)).toBeVisible({ timeout: 15_000 });
    await expect(busy).toHaveCount(0);
  });

  test('the skeleton does not animate when the system asks for reduced motion', async ({ page, token }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signInWithToken(page, token);
    await page.route('**/api/v1/questions/summaries', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto('/#/library');
    await expect(page.locator('.skeleton').first()).toBeVisible();
    expect(await page.locator('.skeleton').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  });

  test('review, saved and interview history each say what to do next', async ({ page, token }) => {
    await signInWithToken(page, token);

    await page.goto('/#/review');
    const review = page.locator('.empty-state');
    await expect(review).toContainText('Missed questions will land here.');
    await expect(review.getByRole('link', { name: 'Browse questions' })).toHaveAttribute('href', '#/library');

    await page.goto('/#/library');
    await page.getByRole('button', { name: /^Saved \(0\)/ }).click();
    const saved = page.locator('.empty-state');
    await expect(saved).toContainText('Nothing saved yet. Press the star on a question to keep it here.');
    await saved.getByRole('button', { name: 'Show all questions' }).click();
    await expect(page.locator('section.grid a.card').first()).toBeVisible();

    await page.getByRole('searchbox', { name: 'Search questions' }).fill('zz-no-such-question-zz');
    await expect(page.locator('.empty-state')).toContainText('No questions match these filters.');
    await page.locator('.empty-state').getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.locator('section.grid a.card').first()).toBeVisible();

    await page.goto('/#/interview');
    await expect(page.locator('.empty-state')).toContainText('No sessions yet.');
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe('Tracks and progress', () => {
  test('a track that is under way says Continue, and a track not started does not', async ({ page, request, token, questions }) => {
    // Answer one quiz question that belongs to a track, so that track is under way.
    const tracks = readTracks(questions);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const under = tracks.find((t) => t.questions.length > 1 && t.questions.some((id) => ['MCQ', 'TRUE_FALSE'].includes(byId.get(id)?.type ?? '')))!;
    const started = byId.get(under.questions.find((id) => ['MCQ', 'TRUE_FALSE'].includes(byId.get(id)?.type ?? ''))!)!;
    await answerOnce(request, token, started);
    const untouched = tracks.find((t) => !t.questions.includes(started.id))!;
    await signInWithToken(page, token);
    await page.goto('/#/tracks');
    await expect(page.locator('a.track-card').filter({ hasText: under.title }).first()).toContainText('Continue');
    await expect(page.locator('a.track-card').filter({ hasText: untouched.title }).first()).not.toContainText('Continue');
  });

  test('the activity calendar has a visible legend and large squares', async ({ page, request, token, questions }) => {
    await startSomething(request, token, questions);
    await signInWithToken(page, token);
    await page.goto('/#/progress');
    await expect(page.getByText(/darker square means more submissions/)).toBeVisible();
    await expect(page.locator('.cal-legend')).toContainText('Less');
    const cell = await page.locator('.cal li[data-count]').first().boundingBox();
    expect(cell!.width).toBeGreaterThanOrEqual(24);
  });
});

const ROUTES: Array<[string, string]> = [
  ['library', '#/library'],
  ['tracks', '#/tracks'],
  ['progress', '#/progress'],
  ['review', '#/review'],
  ['interview', '#/interview'],
  ['resume interview', '#/resume-interview'],
];

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 768, 1280]) {
    test.describe(`Every route, ${theme} theme, ${width}px wide`, () => {
      test('has no axe violations and no sideways scroll', async ({ page, token, request, questions }) => {
        await startSomething(request, token, questions);
        await page.setViewportSize({ width, height: 900 });
        await signInWithToken(page, token);
        await useTheme(page, theme);
        for (const [name, hash] of ROUTES) {
          await page.goto(`/${hash}`);
          await expect(page.locator('main')).not.toBeEmpty();
          await page.waitForLoadState('networkidle');
          expect(await axeViolations(page), `${name} (${theme}, ${width}px)`).toEqual([]);
          expect(await overflowsSideways(page), `${name} sideways (${theme}, ${width}px)`).toBe(false);
        }
      });
    });
  }
}

test('the glass surfaces blur what is behind them', async ({ page, token }) => {
  await signInWithToken(page, token);
  await page.goto('/#/library');
  const blur = await page.locator('.topbar').evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(blur).toContain('blur(16px)');
});

test.describe('Skill filter keyboard behaviour', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(skillBox(page)).toBeVisible();
  });

  const selection = (page: Page) => skillBox(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd, el.value.length]);

  test('Escape leaves the closed text selected, so a later focus call and typing replace it', async ({ page }) => {
    await skillBox(page).click();
    await page.keyboard.press('Escape');
    const [start, end, length] = await selection(page);
    expect([start, end]).toEqual([0, length]);
    await skillBox(page).evaluate((el: HTMLInputElement) => el.focus());
    await page.keyboard.type('zzqx');
    await expect(skillBox(page)).toHaveValue('zzqx');
  });

  test('Enter chooses the highlighted option, closes the list and selects the text; with no match it does nothing', async ({ page }) => {
    await skillBox(page).click();
    await page.keyboard.type('zzqx');
    await page.keyboard.press('Enter');
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(skillBox(page)).toHaveValue('zzqx');

    await skillBox(page).fill('spring');
    await page.keyboard.press('ArrowDown');
    const chosen = (await page.locator('.combo-option.active').textContent())!;
    await page.keyboard.press('Enter');
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(skillBox(page)).toHaveValue(chosen);
    const [start, end, length] = await selection(page);
    expect([start, end]).toEqual([0, length]);
  });

  test('Tab closes the list, keeps the current value, drops unchosen typing and moves focus on', async ({ page }) => {
    await skillBox(page).click();
    await page.keyboard.type('jpa');
    await page.keyboard.press('Tab');
    await expect(skillBox(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(skillBox(page)).toHaveValue(/^All skills \(\d+\)$/);
    await expect(skillBox(page)).not.toBeFocused();
  });
});

test.describe('Landmarks and best-practice accessibility on every route, both themes', () => {
  // axeViolations() checks WCAG tags only. landmark-unique is a best-practice rule, so it needs its own sweep.
  for (const theme of ['light', 'dark'] as const) {
    test(`no axe violations of any impact (${theme})`, async ({ page, token }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      for (const route of ['library', 'tracks', 'review', 'interview', 'progress', 'account', 'brand-preview']) {
        await page.goto(`/#/${route}`);
        await expect(page.locator('main h1').first()).toBeVisible();
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        expect(result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), `${route} (${theme})`).toEqual([]);
      }
    });
  }

  test('the library hero and the results grid have different landmark names', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('region', { name: 'Questions', exact: true })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Question results' })).toHaveCount(1);
  });
});

test('the library review link is a 44px touch target at tablet width', async ({ page, token }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await signInWithToken(page, token);
  await page.goto('/#/library');
  const box = await page.locator('a.hero-review').boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
});
