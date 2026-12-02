import { axeViolations, expect, overflowsSideways, PASSWORD, signInWithToken, test, uniqueEmail, useTheme } from './helpers';
import type { APIRequestContext, Page } from '@playwright/test';
import {
  eicarPdf,
  executableNamedPdf,
  makeDocx,
  makePdf,
  macroDocx,
  pdfWithOpenActionJavaScript,
  portalHeaders,
} from './resume-fixtures';

// The portal credentials are set for the throwaway backend in playwright.react.config.ts.
const PORTAL_KEY = process.env.CM_PORTAL_KEY ?? '';
const PORTAL_SECRET = process.env.CM_PORTAL_SECRET ?? '';

const PDF_TYPE = 'application/pdf';
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const status = (page: Page) => page.getByRole('status').filter({ hasText: /./ });
const alert = (page: Page) => page.getByRole('alert');

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await page.getByLabel('Resume (.pdf or .docx, up to 5 MB)').setInputFiles({ name, mimeType, buffer });
  await page.getByRole('button', { name: 'Upload and scan' }).click();
}

async function expectNoViolations(page: Page) {
  expect(await axeViolations(page)).toEqual([]);
}

async function portalUpload(request: APIRequestContext, file: Buffer, name: string, mimeType: string, candidate: string) {
  return request.post('/api/v1/resumes/ingest', {
    headers: portalHeaders(file, candidate, PORTAL_KEY, PORTAL_SECRET),
    multipart: { file: { name, mimeType, buffer: file } },
  });
}

test.describe('Resume-based interview (learner upload)', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/resume-interview');
  });

  test('the upload page is accessible and says which files are accepted', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Resume-based interview' })).toBeVisible();
    await expect(page.getByLabel('Resume (.pdf or .docx, up to 5 MB)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload and scan' })).toBeVisible();
    await expectNoViolations(page);
  });

  test('the upload page is accessible in dark mode and has no sideways scroll on a phone', async ({ page }) => {
    await useTheme(page, 'dark');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Upload and scan' })).toBeVisible();
    await expectNoViolations(page);
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await overflowsSideways(page)).toBe(false);
  });

  test('a clean PDF is scanned, verified and turned into a tailored interview', async ({ page }) => {
    // Hold the response a moment so the scanning state can be seen.
    await page.route('**/api/v1/resumes/ingest', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.continue();
    });
    await choose(page, 'asha-verma.pdf', PDF_TYPE, makePdf());

    await expect(status(page)).toHaveText('Scanning Resume...');
    await expectNoViolations(page);

    await expect(page.getByRole('heading', { level: 2, name: 'Your stack' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Built from your resume:/)).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your stack' }).getByText('Spring Boot', { exact: true })).toBeVisible();
    await expect(page.getByText('Ledger Reconciliation Service').first()).toBeVisible();
    await expectNoViolations(page);

    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(page.locator('.interview-bar span').first()).toHaveText(/^Question 1 of \d+$/);
  });

  test('a clean DOCX is verified too', async ({ page }) => {
    await choose(page, 'asha-verma.docx', DOCX_TYPE, makeDocx());
    await expect(page.getByRole('heading', { level: 2, name: 'Your stack' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('list', { name: 'Your stack' }).getByText('Kafka', { exact: true })).toBeVisible();
  });

  const hostile: Array<[string, string, string, () => Buffer, RegExp]> = [
    ['an executable renamed to .pdf', 'resume.pdf', PDF_TYPE, executableNamedPdf, /not a real PDF/],
    ['a macro-enabled document renamed to .docx', 'resume.docx', DOCX_TYPE, macroDocx, /VBA macro/],
    ['a PDF that runs JavaScript when opened', 'resume.pdf', PDF_TYPE, pdfWithOpenActionJavaScript, /active content/],
    ['a file carrying the EICAR antivirus test string', 'resume.pdf', PDF_TYPE, eicarPdf, /Malware detected/],
  ];
  for (const [title, name, type, build, reason] of hostile) {
    test(`${title} fails the security check with its reason`, async ({ page }) => {
      await choose(page, name, type, build());

      await expect(alert(page)).toContainText('Security Check Failed:', { timeout: 30_000 });
      await expect(alert(page)).toContainText(reason);
      await expect(page.getByRole('heading', { level: 2, name: 'Your stack' })).toHaveCount(0);
      // The learner can try another file straight away.
      await expect(page.getByRole('button', { name: 'Upload and scan' })).toBeVisible();
      await expectNoViolations(page);
    });
  }

  test('other file types are refused before anything is sent', async ({ page }) => {
    let uploads = 0;
    await page.route('**/api/v1/resumes/ingest', (route) => {
      uploads += 1;
      return route.continue();
    });
    for (const name of ['resume.exe', 'resume.txt', 'resume.doc', 'resume.rtf', 'bundle.zip']) {
      await choose(page, name, 'application/octet-stream', Buffer.from('hello'));
      await expect(alert(page)).toHaveText('Security Check Failed: Only .pdf and .docx resumes are accepted.');
    }
    expect(uploads).toBe(0);
    await expectNoViolations(page);
  });

  test('a file over 5 MB is refused', async ({ page }) => {
    await choose(page, 'big.pdf', PDF_TYPE, Buffer.concat([makePdf(), Buffer.alloc(5 * 1024 * 1024)]));
    await expect(alert(page)).toHaveText('Security Check Failed: The resume is larger than 5 MB.');
  });

  test('submitting without a file asks for one', async ({ page }) => {
    await page.getByRole('button', { name: 'Upload and scan' }).click();
    await expect(alert(page)).toHaveText('Security Check Failed: Choose a .pdf or .docx resume first.');
  });
});

test.describe('Resume ingestion API', () => {
  test('the server refuses oversized files with 413 and wrong extensions and names with 400', async ({ request, token }) => {
    const headers = { Authorization: `Bearer ${token}` };
    const huge = await request.post('/api/v1/resumes/ingest', {
      headers,
      multipart: { file: { name: 'big.pdf', mimeType: PDF_TYPE, buffer: Buffer.concat([makePdf(), Buffer.alloc(5 * 1024 * 1024 + 1)]) } },
    });
    expect(huge.status()).toBe(413);

    for (const name of ['resume.exe', 'resume.doc', 'resume.txt', 'resume.rtf', 'bundle.zip']) {
      const res = await request.post('/api/v1/resumes/ingest', {
        headers,
        multipart: { file: { name, mimeType: 'application/octet-stream', buffer: makePdf() } },
      });
      expect(res.status(), name).toBe(400);
      expect((await res.json()).code).toBe('UNSUPPORTED_FILE_TYPE');
    }

    const traversal = await request.post('/api/v1/resumes/ingest', {
      headers,
      multipart: { file: { name: '../../malicious.pdf', mimeType: PDF_TYPE, buffer: makePdf() } },
    });
    expect(traversal.status()).toBe(400);
    expect((await traversal.json()).code).toBe('INVALID_FILENAME');
  });

  test('an upload without a sign-in is refused', async ({ request }) => {
    const res = await request.post('/api/v1/resumes/ingest', {
      multipart: { file: { name: 'resume.pdf', mimeType: PDF_TYPE, buffer: makePdf() } },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('Resume interview launched from the external portal', () => {
  test.skip(!PORTAL_KEY || !PORTAL_SECRET, 'the portal credentials are not set for this run');

  test('a verified portal upload opens the tailored interview from its link, once', async ({ page, request, token }) => {
    const res = await portalUpload(request, makePdf(), 'candidate.pdf', PDF_TYPE, `cand-${Date.now()}`);
    expect(res.status()).toBe(201);
    const { launchToken } = await res.json();
    expect(launchToken).toBeTruthy();

    await signInWithToken(page, token);
    await page.goto(`/#/resume-interview?token=${launchToken}`);
    await expect(page.getByRole('heading', { level: 2, name: 'Your stack' })).toBeVisible({ timeout: 30_000 });
    // The token is not left in the address bar.
    expect(page.url()).not.toContain(launchToken);
    await expectNoViolations(page);

    // A second learner cannot use the same link.
    const other = await request.post('/api/v1/auth/register', {
      data: { email: uniqueEmail('thief'), displayName: 'Other', password: PASSWORD },
    });
    expect(other.status()).toBe(201);
    const claimAgain = await request.post('/api/v1/resumes/claim', {
      headers: { Authorization: `Bearer ${token}` },
      data: { token: launchToken },
    });
    expect(claimAgain.status()).toBe(404);
  });

  test('a signed-out candidate who follows the link signs in and lands on the interview', async ({ page, request }) => {
    const res = await portalUpload(request, makeDocx(), 'candidate.docx', DOCX_TYPE, `cand-${Date.now()}-b`);
    const { launchToken } = await res.json();

    const email = uniqueEmail('portal');
    const reg = await request.post('/api/v1/auth/register', { data: { email, displayName: 'Portal Candidate', password: PASSWORD } });
    expect(reg.status()).toBe(201);

    await page.goto(`/#/resume-interview?token=${launchToken}`);
    await expect(page).toHaveURL(/#\/login$/);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password (12 to 72 characters)').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/#\/resume-interview$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Your stack' })).toBeVisible({ timeout: 30_000 });
  });

  test('a link for a used or made-up token explains itself', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/resume-interview?token=not-a-real-token');
    await expect(alert(page)).toHaveText('This interview link is invalid, expired or already used.');
    await expectNoViolations(page);
  });

  test('the portal is refused when its key, signature, clock or file hash is wrong, and a hostile file gets no link', async ({ request }) => {
    const file = makePdf();
    const good = portalHeaders(file, 'cand-bad', PORTAL_KEY, PORTAL_SECRET);
    const attempt = (headers: Record<string, string>, buffer = file) =>
      request.post('/api/v1/resumes/ingest', { headers, multipart: { file: { name: 'a.pdf', mimeType: PDF_TYPE, buffer } } });

    expect((await attempt({ ...good, 'X-Portal-Key': 'wrong' })).status()).toBe(401);
    expect((await attempt({ ...good, 'X-Portal-Signature': '0'.repeat(64) })).status()).toBe(401);
    expect((await attempt(portalHeaders(file, 'cand-old', PORTAL_KEY, PORTAL_SECRET, Math.floor(Date.now() / 1000) - 3600))).status()).toBe(401);
    expect((await attempt(good, makeDocx())).status()).toBe(401);

    const hostile = await portalUpload(request, executableNamedPdf(), 'evil.pdf', PDF_TYPE, 'cand-evil');
    expect(hostile.status()).toBe(422);
    const body = await hostile.json();
    expect(body.code).toBe('SCAN_REJECTED');
    expect(body.launchToken).toBeUndefined();
  });
});
