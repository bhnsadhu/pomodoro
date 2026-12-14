import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import type { AppState } from '../src/lib/model';

test.use({ baseURL: 'http://127.0.0.1:4181' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function savedState(page: Page): Promise<AppState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('pomo-state')!));
}

async function closeDialog(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
}

test.describe('static previews', () => {
  test.use({ javaScriptEnabled: false });

  test('publishes a complete share card without JavaScript', async ({ page, request }) => {
    const canonical = 'https://pomodoro.bhanusadhu.com/';
    const image = new URL('pomodoro-alpenglow.jpg', canonical);
    await page.goto('/');
    await expect(page).toHaveTitle(/^Pomodoro\b/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
    const tags = {
      'og:url': canonical, 'og:type': 'website', 'og:title': /^Pomodoro\b/, 'og:description': /\S/,
      'og:image': image.href, 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630',
      'og:image:alt': /\S/, 'twitter:card': 'summary_large_image', 'twitter:image': image.href,
      'twitter:title': /^Pomodoro\b/, 'twitter:description': /\S/, 'twitter:image:alt': /\S/,
    };
    for (const [key, value] of Object.entries(tags)) {
      const attribute = key.startsWith('og:') ? 'property' : 'name';
      await expect(page.locator(`meta[${attribute}="${key}"]`)).toHaveAttribute('content', value);
    }
    const card = await request.get(image.pathname);
    await expect(card).toBeOK();
    expect(card.headers()['content-type']).toContain('image/jpeg');
    expect(await sharp(await card.body()).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
  });

  test('serves local browser and home screen icons at their advertised sizes', async ({ page, request }) => {
    await page.goto('/');
    for (const [rel, file] of [['icon', 'favicon.svg'], ['icon', 'favicon.ico'], ['icon', 'favicon-32.png'],
      ['apple-touch-icon', 'apple-touch-icon.png'], ['manifest', 'site.webmanifest']]) {
      await expect(page.locator(`link[rel~="${rel}"][href$="/${file}"]`)).toHaveJSProperty('href', new URL(file, page.url()).href);
    }
    const svg = await request.get('/favicon.svg');
    expect(svg.headers()['content-type']).toContain('image/svg+xml');
    const ico = await request.get('/favicon.ico');
    expect((await ico.body()).subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));
    const manifest = await (await request.get('/site.webmanifest')).json();
    expect(manifest.name).toBe('Pomodoro');
    const icons: [string, number][] = [['/favicon-32.png', 32], ['/apple-touch-icon.png', 180]];
    for (const size of [192, 512]) {
      const icon = manifest.icons.find((item: { sizes: string }) => item.sizes === `${size}x${size}`);
      expect(icon).toMatchObject({ type: 'image/png' });
      const url = new URL(icon.src, page.url());
      expect(url.origin).toBe(new URL(page.url()).origin);
      icons.push([url.pathname, size]);
    }
    for (const [path, size] of icons) {
      const response = await request.get(path);
      await expect(response).toBeOK();
      expect(await sharp(await response.body()).metadata(), path).toMatchObject({ format: 'png', width: size, height: size });
    }
  });
});

test('keyboard controls and reload preserve elapsed time until reset', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText('25:00');
  await page.keyboard.press('Space');
  await expect(button(page, 'Pause')).toBeVisible();
  const deadline = (await savedState(page)).endsAt;
  await page.clock.fastForward(10_000);
  await page.reload();
  await expect(timer).toHaveText(/^24:\d\d$/);
  expect((await savedState(page)).endsAt).toBe(deadline);
  await page.keyboard.press('Space');
  await expect(button(page, 'Resume')).toBeVisible();
  const paused = await timer.innerText();
  await page.clock.fastForward(60_000);
  await page.reload();
  await expect(timer).toHaveText(paused);
  await button(page, 'Resume').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.keyboard.press('Shift+R');
  await expect(button(page, 'Start focus')).toBeVisible();
  await expect(timer).toHaveText('25:00');
});

test('timer changes sync across tabs and skipping does not log focus', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([page.goto('/'), other.goto('/')]);
  await expect(button(other, 'Start focus')).toBeVisible();
  await button(page, 'Start focus').click();
  await button(other, 'Pause').click();
  await expect(button(page, 'Resume')).toBeVisible();
  await button(page, 'Skip session').click();
  await expect(button(other, 'Start break')).toBeVisible();
  await expect(other.getByRole('timer')).toHaveText(/^0?5:00$/);
  await button(other, 'Long break').click();
  await expect(page.getByRole('timer')).toHaveText('15:00');
  await button(page, 'Start break').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await button(page, 'Reset timer').click();
  await expect(button(page, 'Start break')).toBeVisible();
  await button(page, 'Short break').click();
  await expect(page.getByRole('timer')).toHaveText(/^0?5:00$/);
  await button(page, 'Focus').click();
  await expect(other.getByRole('timer')).toHaveText('25:00');
  expect((await savedState(other)).sessions).toEqual([]);
});

test('a timed task appears once in activity and its automatic break ends on focus', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 15, 12) });
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await button(page, 'Settings').click();
  for (const [name, value] of [['Focus duration', '1'], ['Short break duration', '2']]) {
    const field = dialog.getByRole('spinbutton', { name, exact: true });
    await field.fill(value);
    await field.blur();
  }
  const auto = dialog.getByRole('switch', { name: 'Automatically start breaks' });
  await auto.click();
  await expect(auto).toBeChecked();
  await closeDialog(page);

  await button(page, 'Tasks').click();
  const input = dialog.getByRole('textbox', { name: 'Add a task' });
  const title = 'Plan tomorrow’s hike';
  await input.pressSequentially(title);
  await input.press('Enter');
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  await closeDialog(page);
  await page.reload();
  await expect(page.getByRole('timer')).toHaveText(/^0?1:00$/);
  await button(page, 'Start focus').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect.poll(() => savedState(page)).toMatchObject({
    mode: 'shortBreak', status: 'running', totalMs: 120_000,
    sessions: [{ taskTitle: title, durationMs: 60_000 }],
  });
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward(121_000);
  await expect(button(page, 'Start focus')).toBeVisible();
  await page.reload();
  await button(page, 'Activity').click();
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  expect((await savedState(page)).sessions).toHaveLength(1);
});

test('scenes wrap and persist, and sound controls work without external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== baseURL) external.push(url.href);
  });
  await page.goto('/');
  await expect(page.getByText('Mont Blanc')).toBeVisible();
  await button(page, 'Next scene').click();
  await expect(page.getByText('Olympic Forest')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Olympic Forest')).toBeVisible();
  await button(page, 'Previous scene').click();
  await expect(page.getByText('Mont Blanc')).toBeVisible();
  await button(page, 'Previous scene').click();
  await expect(page.getByText('Pacific Coast')).toBeVisible();

  await button(page, 'Soundscapes').click();
  const wind = button(page, 'Mountain wind');
  await wind.click();
  await expect(wind).toHaveAttribute('aria-pressed', 'true');
  const volume = page.getByRole('slider', { name: 'Volume' });
  await volume.press('End');
  const maximum = Number(await volume.inputValue());
  await volume.press('ArrowLeft');
  expect(Number(await volume.inputValue())).toBeLessThan(maximum);
  await wind.click();
  await expect(wind).toHaveAttribute('aria-pressed', 'false');
  await closeDialog(page);
  expect(external).toEqual([]);
});

test('timer and controls fit phone, tablet and desktop screens', async ({ page }) => {
  for (const [width, height] of [[360, 640], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('timer')).toBeInViewport({ ratio: 0.99 });
    for (const name of ['Start focus', 'Settings', 'Next scene']) {
      await expect(button(page, name)).toBeInViewport({ ratio: 0.99 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('panels pass accessibility checks and the keyboard stays inside open dialogs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('timer')).toBeVisible();
  for (const view of ['Timer', 'Settings', 'Tasks', 'Activity', 'Soundscapes']) {
    if (view !== 'Timer') {
      await button(page, view).click();
      await expect(page.getByRole('dialog', { name: view })).toBeVisible();
      await expect(button(page, 'Close dialog')).toBeFocused();
      await page.keyboard.press('Tab');
      // When Close is the only control, Chromium tabs through the browser toolbar.
      if (await page.evaluate(() => !document.hasFocus())) await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
    }
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map(v => ({ id: v.id, elements: v.nodes.map(n => n.target) })), view).toEqual([]);
    if (view !== 'Timer') await closeDialog(page);
  }
});

test('the longest time fits a small phone and changing scenes keeps the arrows in place', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await button(page, 'Settings').click();
  const duration = page.getByRole('spinbutton', { name: 'Focus duration' });
  await duration.fill('120');
  await duration.press('Enter');
  await closeDialog(page);
  await expect(page.getByRole('timer')).toHaveText('120:00');
  await expect(page.getByRole('timer')).toBeInViewport({ ratio: 0.99 });
  const next = button(page, 'Next scene');
  const position = await next.boundingBox();
  for (const name of ['Olympic Forest', 'Pacific Coast', 'Mont Blanc']) {
    await next.click();
    await expect(page.getByText(name)).toBeVisible();
    expect(await next.boundingBox()).toEqual(position);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
