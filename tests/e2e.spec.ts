import { test, expect, chromium, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { createInitialState, reduce, type AppState, type Action } from '../src/lib/model';

const storageKey = 'pomo-state';

async function readWebState(page: Page): Promise<AppState> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
}

async function seedWebState(page: Page, state: AppState) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, { key: storageKey, value: state });
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth > innerWidth + 1,
    containers: [...document.querySelectorAll('.app-shell,.main-content,.page-content,.focus-grid,.timer-panel,.tasks-panel,.today-strip,.settings-group,.history-panel,.chart-panel,.popup')]
      .filter(element => element.scrollWidth > element.clientWidth + 1)
      .map(element => ({ name: element.className, width: element.clientWidth, content: element.scrollWidth })),
  }));
  expect(overflow).toEqual({ document: false, containers: [] });
}

const stressTitles = [
  'Review the international platform accessibility audit with Aleksandra Wiśniewska-Kowalczyk before the quarterly launch plan'.slice(0, 120),
  'https://example.com/workspace/platform-infrastructure/project/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved',
  '王秀英と次のリリースのアクセシビリティを確認する 👩🏽‍💻',
  'Đặng Thị Ngọc Hân · Réviser les paramètres de confidentialité',
  'J',
  '<script>alert(1)</script> &amp; **literal task text**',
  'Prepare the launch notes 🧑🏾‍🚀 🌈 🫶🏽',
];

function worstCaseState(now = Date.now()): AppState {
  let state = reduce(createInitialState(now), { type: 'update-settings', settings: { focusMinutes: 120, longBreakEvery: 12, dailyGoal: 12 } }, now);
  for (let index = 0; index < 100; index++) {
    state = reduce(state, { type: 'add-task', title: index < stressTitles.length ? stressTitles[index] : `Review migration checklist item ${index + 1}` }, now + index);
  }
  state.sessions = Array.from({ length: 2000 }, (_, index) => ({
    id: `stress-session-${index}`,
    taskId: state.tasks[index % state.tasks.length].id,
    taskTitle: stressTitles[index % stressTitles.length],
    startedAt: now - (2000 - index) * 3 * 60_000,
    completedAt: now - (2000 - index) * 3 * 60_000 + 60_000,
    durationMs: 60_000,
  }));
  return state;
}

test.describe('workspace', () => {
  test('runs, pauses, and restores the same timer after reload', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Pomodoro — Focus workspace');
    await expect(page.getByText('Pomodoro', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Start focus', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await expect(page).toHaveTitle(/ · Focus — Pomodoro$/);
    const running = await readWebState(page);
    expect(running.status).toBe('running');
    expect(running.endsAt).toBeGreaterThan(Date.now());
    await page.reload();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    expect((await readWebState(page)).endsAt).toBe(running.endsAt);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    const paused = await readWebState(page);
    expect(paused.status).toBe('paused');
    expect(paused.endsAt).toBeNull();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    expect((await readWebState(page)).remainingMs).toBe(paused.remainingMs);
  });

  test('stores a task and does not activate shortcuts while typing', async ({ page }) => {
    await page.goto('/');
    const input = page.getByRole('textbox', { name: 'Add a task', exact: true });
    await input.fill('Write the first draft');
    await input.press('Space');
    await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
    await input.press('Enter');
    await expect(page.getByText('Write the first draft', { exact: true }).first()).toBeVisible();
    const state = await readWebState(page);
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0].title).toBe('Write the first draft');
    await page.reload();
    await expect(page.getByText('Write the first draft', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Complete Write the first draft', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).tasks[0].completed).toBe(true);
    await page.getByRole('button', { name: '1 completed', exact: true }).click();
    await page.getByRole('button', { name: 'Uncomplete Write the first draft', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).tasks[0].completed).toBe(false);
    await page.getByRole('button', { name: 'Edit Write the first draft', exact: true }).click();
    await page.getByRole('textbox', { name: 'Edit task', exact: true }).fill('Revise the first draft');
    await page.getByRole('textbox', { name: 'Edit task', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Delete Revise the first draft', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).tasks.length).toBe(0);
  });

  test('switches break modes without recording unfinished focus work', async ({ page }) => {
    await page.goto('/');
    const modes = page.getByRole('group', { name: 'Timer mode' });
    await modes.getByRole('button', { name: 'Short break', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).mode).toBe('shortBreak');
    expect((await readWebState(page)).remainingMs).toBe(5 * 60_000);
    await modes.getByRole('button', { name: 'Long break', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).mode).toBe('longBreak');
    expect((await readWebState(page)).sessions).toHaveLength(0);
  });

  test('reconciles a completed session once and exposes it in activity', async ({ page }) => {
    const now = Date.now();
    const initial = reduce(createInitialState(now), { type: 'update-settings', settings: { focusMinutes: 1 } }, now);
    const started = reduce(initial, { type: 'start' }, now - 61_000);
    await seedWebState(page, started);
    await page.goto('/');
    await expect.poll(async () => (await readWebState(page)).sessions.length).toBe(1);
    const completed = await readWebState(page);
    expect(completed.mode).toBe('shortBreak');
    expect(completed.sessions[0].durationMs).toBe(60_000);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    expect((await readWebState(page)).sessions).toHaveLength(1);
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Activity', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('persists custom duration settings', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings', exact: true }).click();
    const duration = page.getByRole('spinbutton', { name: 'Focus duration', exact: true });
    await duration.fill('40');
    await duration.blur();
    await expect.poll(async () => (await readWebState(page)).settings.focusMinutes).toBe(40);
    await page.reload();
    expect((await readWebState(page)).settings.focusMinutes).toBe(40);
  });

  test('supports keyboard controls and dismisses shortcut help with Escape', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    await page.keyboard.press('Shift+R');
    await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
  });

  test('exports local data and confirms before clearing history', async ({ page }) => {
    const now = Date.now();
    let initial = reduce(createInitialState(now), { type: 'add-task', title: 'Keep this task' }, now);
    initial = reduce(initial, { type: 'start' }, now - 26 * 60_000);
    await seedWebState(page, initial);
    await page.goto('/');
    await expect.poll(async () => (await readWebState(page)).sessions.length).toBe(1);
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export data', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('pomodoro-data.json');
    const exported = JSON.parse(await readFile((await download.path())!, 'utf8'));
    expect(exported.tasks[0].title).toBe('Keep this task');
    expect(exported.sessions).toHaveLength(1);
    await page.getByRole('button', { name: 'Clear history', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Keep history', exact: true }).click();
    expect((await readWebState(page)).sessions).toHaveLength(1);
    await page.getByRole('button', { name: 'Clear history', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear history', exact: true }).click();
    await expect.poll(async () => (await readWebState(page)).sessions.length).toBe(0);
    expect((await readWebState(page)).tasks[0].title).toBe('Keep this task');
  });

  test('has accessible pages in light and dark themes', async ({ page }) => {
    await page.goto('/');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('button', { name: `${colorScheme === 'light' ? 'Light' : 'Dark'} theme`, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      for (const view of ['Focus', 'Activity', 'Settings']) {
        await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: view, exact: true }).click();
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        expect(results.violations, `${colorScheme} ${view}: ${JSON.stringify(results.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })))}`).toEqual([]);
      }
    }
  });

  test('fits narrow screens and the compact popup without horizontal overflow', async ({ page }) => {
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
      await expectNoOverflow(page);
    }
    await page.setViewportSize({ width: 400, height: 600 });
    await page.goto('/popup.html');
    await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
    await expectNoOverflow(page);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  });

  test('keeps schema-limit tasks and history usable at narrow and wide widths', async ({ page }, testInfo) => {
    await seedWebState(page, worstCaseState());
    for (const width of [320, 1440, 2560]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/');
      await expect(page.getByRole('timer')).toHaveText('120:00');
      await expect(page.getByRole('textbox', { name: 'Add a task', exact: true })).toBeDisabled();
      await expectNoOverflow(page);
      expect(await page.locator('.cycle-dots > span').count()).toBe(12);
      const firstDelete = page.getByRole('button', { name: `Delete ${stressTitles[0]}`, exact: true });
      await firstDelete.scrollIntoViewIfNeeded();
      const bounds = await firstDelete.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath(`stress-focus-${width}.png`) });
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Activity', exact: true }).click();
      await expect(page.locator('.history-row')).toHaveCount(30);
      await expectNoOverflow(page);
      expect((await readWebState(page)).sessions).toHaveLength(2000);
      const badText = await page.locator('body').innerText();
      expect(badText).not.toMatch(/NaN|undefined|�/);
      await page.screenshot({ path: testInfo.outputPath(`stress-activity-${width}.png`) });
    }
  });

  test('handles long task selection and the largest timer in the popup', async ({ page }, testInfo) => {
    await seedWebState(page, worstCaseState());
    await page.setViewportSize({ width: 400, height: 600 });
    await page.goto('/popup.html');
    await expect(page.getByRole('timer')).toHaveText('120:00');
    await expectNoOverflow(page);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    const task = page.getByRole('combobox', { name: 'Current task', exact: true });
    await expect(task.locator('option')).toHaveCount(101);
    const state = await readWebState(page);
    await task.selectOption(state.tasks[1].id);
    await expect.poll(async () => (await readWebState(page)).activeTaskId).toBe(state.tasks[1].id);
    await expectNoOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('stress-popup.png') });
  });

  test('reflows worst-case content at the equivalent of 200 percent browser zoom', async ({ browser }, testInfo) => {
    // 720 CSS pixels at device scale 2 is the layout available to a 1440-pixel
    // window at 200% browser zoom, without controlling a user's browser.
    const context = await browser.newContext({ viewport: { width: 720, height: 500 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
    const page = await context.newPage();
    try {
      await seedWebState(page, worstCaseState());
      await page.goto('http://127.0.0.1:4173/');
      for (const view of ['Focus', 'Activity', 'Settings']) {
        await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: view, exact: true }).click();
        await expectNoOverflow(page);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath(`stress-zoom-${view.toLowerCase()}.png`) });
      }
    } finally { await context.close(); }
  });

  test('does not make external network requests', async ({ page }) => {
    const external: string[] = [];
    page.on('request', request => {
      if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/)) external.push(request.url());
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start focus', exact: true }).click();
    for (const view of ['Activity', 'Settings']) {
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: view, exact: true }).click();
    }
    expect(external).toEqual([]);
  });
});

type ExtensionFixture = { context: BrowserContext; page: Page; id: string };
const extensionTest = test.extend<{ extension: ExtensionFixture }>({
  extension: async ({}, use) => {
    const extensionPath = path.resolve('dist');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      viewport: { width: 400, height: 600 },
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    try {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      const id = new URL(worker.url()).hostname;
      const page = await context.newPage();
      await page.goto(`chrome-extension://${id}/popup.html`);
      await expect(page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
      await use({ context, page, id });
    } finally {
      await context.close();
    }
  },
});

async function getExtensionState(page: Page): Promise<AppState> {
  return page.evaluate(async () => {
    const response = await chrome.runtime.sendMessage({ type: 'POMO_GET_STATE' });
    if (!response.state) throw new Error(response.error ?? 'Missing extension state');
    return response.state;
  });
}

async function dispatchExtension(page: Page, action: Action): Promise<AppState> {
  return page.evaluate(async action => {
    const response = await chrome.runtime.sendMessage({ type: 'POMO_ACTION', action });
    if (!response.state) throw new Error(response.error ?? 'Missing extension state');
    return response.state;
  }, action);
}

extensionTest.describe('installed extension', () => {
  extensionTest('keeps a single timer across popup close and workspace open', async ({ extension }) => {
    const { page, context, id } = extension;
    await expect(page).toHaveTitle('Pomodoro — Focus timer');
    expect(await page.evaluate(() => chrome.runtime.getManifest().short_name)).toBe('Pomodoro');
    await expect(page.locator('.popup-header .brand-mark')).toHaveJSProperty('complete', true);
    expect(await page.locator('.popup-header .brand-mark').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const running = await dispatchExtension(page, { type: 'start' });
    expect(running.status).toBe('running');
    const alarm = await page.evaluate(() => chrome.alarms.get('pomo-deadline'));
    expect(alarm?.scheduledTime).toBe(running.endsAt);
    await page.close();
    const workspace = await context.newPage();
    await workspace.goto(`chrome-extension://${id}/index.html`);
    await expect(workspace.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    expect((await getExtensionState(workspace)).endsAt).toBe(running.endsAt);
    await dispatchExtension(workspace, { type: 'pause' });
    expect(await workspace.evaluate(() => chrome.alarms.get('pomo-deadline'))).toBeUndefined();
  });

  extensionTest('serializes simultaneous writes from extension surfaces', async ({ extension }) => {
    await Promise.all(Array.from({ length: 8 }, (_, index) => dispatchExtension(extension.page, { type: 'add-task', title: `Task ${index + 1}` })));
    const state = await getExtensionState(extension.page);
    expect(state.tasks).toHaveLength(8);
    expect(new Set(state.tasks.map(task => task.id)).size).toBe(8);
    expect(new Set(state.tasks.map(task => task.title)).size).toBe(8);
  });

  extensionTest('records expired focus once under concurrent reads', async ({ extension }) => {
    const now = Date.now();
    const initial = reduce(createInitialState(now), { type: 'update-settings', settings: { focusMinutes: 1 } }, now);
    const expired = reduce(initial, { type: 'start' }, now - 61_000);
    await extension.page.evaluate(async ({ key, value }) => chrome.storage.local.set({ [key]: value }), { key: storageKey, value: expired });
    await Promise.all(Array.from({ length: 5 }, () => getExtensionState(extension.page)));
    const state = await getExtensionState(extension.page);
    expect(state.sessions).toHaveLength(1);
    expect(state.mode).toBe('shortBreak');
    expect(state.sessions[0].durationMs).toBe(60_000);
    await extension.page.reload();
    expect((await getExtensionState(extension.page)).sessions).toHaveLength(1);
  });

  extensionTest('finishes through a real alarm with every interface closed', async ({ extension }) => {
    const now = Date.now();
    const initial = reduce(createInitialState(now), { type: 'update-settings', settings: { focusMinutes: 1 } }, now);
    const almostDone = reduce(initial, { type: 'start' }, now - 58_500);
    await extension.page.evaluate(async ({ key, value }) => chrome.storage.local.set({ [key]: value }), { key: storageKey, value: almostDone });
    await getExtensionState(extension.page);
    const worker = extension.context.serviceWorkers()[0];
    await Promise.all(extension.context.pages().map(page => page.close()));
    await expect.poll(async () => worker.evaluate(async key => {
      const stored = await chrome.storage.local.get(key);
      return (stored[key] as AppState).sessions.length;
    }, storageKey), { timeout: 10_000 }).toBe(1);
    const state = await worker.evaluate(async key => (await chrome.storage.local.get(key))[key] as AppState, storageKey);
    expect(state.mode).toBe('shortBreak');
    expect(state.status).toBe('idle');
  });

  extensionTest('rejects malformed actions without damaging saved state', async ({ extension }) => {
    const before = await getExtensionState(extension.page);
    const result = await extension.page.evaluate(() => chrome.runtime.sendMessage({ type: 'POMO_ACTION', action: { type: 'set-mode', mode: 'invalid' } }));
    expect(result.error).toBeTruthy();
    expect(await getExtensionState(extension.page)).toEqual(before);
  });

  extensionTest('recovers a running deadline after the service worker stops', async ({ extension }) => {
    const running = await dispatchExtension(extension.page, { type: 'start' });
    const session = await extension.context.newCDPSession(extension.page);
    await session.send('ServiceWorker.enable');
    await session.send('ServiceWorker.stopAllWorkers');
    const state = await getExtensionState(extension.page);
    expect(state.status).toBe('running');
    expect(state.endsAt).toBe(running.endsAt);
    expect((await extension.page.evaluate(() => chrome.alarms.get('pomo-deadline')))?.scheduledTime).toBe(running.endsAt);
    await session.detach();
  });

  extensionTest('loads the popup within its bounds without page errors', async ({ extension }) => {
    const errors: string[] = [];
    extension.page.on('pageerror', error => errors.push(error.message));
    await extension.page.reload();
    await expect(extension.page.getByRole('button', { name: 'Start focus', exact: true })).toBeVisible();
    await expectNoOverflow(extension.page);
    expect(await extension.page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    expect(errors).toEqual([]);
  });
});
