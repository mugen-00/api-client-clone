const { test, expect } = require('@playwright/test');

test('core flow: send, echo, 404, restore from history, persist across reload', async ({ page, request }) => {
  // 1. fresh start: history is empty
  await request.delete('/api/history');
  await page.goto('/');
  const origin = new URL(page.url()).origin;
  await expect(page.locator('#history-empty')).toBeVisible();
  await expect(page.locator('.history-item')).toHaveCount(0);

  // 2. GET a mock URL: green 200 badge, pretty JSON, response time
  await page.fill('#url', `${origin}/mock/users`);
  await page.click('#send');
  await expect(page.locator('#resp-status')).toHaveClass(/ok/);
  await expect(page.locator('#resp-status')).toContainText('200');
  await expect(page.locator('#resp-time')).toContainText('ms');
  await expect(page.locator('#resp-body')).toContainText('Ada Lovelace');
  await expect(page.locator('#resp-body .j-key').first()).toBeVisible(); // syntax coloring
  await expect(page.locator('.history-item')).toHaveCount(1);

  // response headers tab renders
  await page.click('#tab-resp-headers');
  await expect(page.locator('#resp-headers')).toContainText('content-type');
  await page.click('#tab-resp-body');

  // 3. POST a JSON body to the echo endpoint
  await page.selectOption('#method', 'POST');
  await page.fill('#url', `${origin}/mock/echo`);
  await page.click('#tab-body');
  await page.fill('#body', '{"project": "dispatch", "seats": 5}');
  await page.click('#tab-headers');
  await page.fill('.header-row .header-key', 'Content-Type');
  await page.fill('.header-row .header-value', 'application/json');
  await page.click('#send');
  await expect(page.locator('#resp-status')).toHaveClass(/ok/);
  await expect(page.locator('#resp-body')).toContainText('"echoed"');
  await expect(page.locator('#resp-body')).toContainText('dispatch');

  // 4. hit the 404 endpoint: red badge
  await page.selectOption('#method', 'GET');
  await page.fill('#url', `${origin}/mock/missing`);
  await page.click('#send');
  await expect(page.locator('#resp-status')).toHaveClass(/error/);
  await expect(page.locator('#resp-status')).toContainText('404');
  await expect(page.locator('.history-item')).toHaveCount(3);

  // 5. click the earliest history entry: full request restores, send again works
  await page.locator('.history-item', { hasText: '/mock/users' }).last().click();
  await expect(page.locator('#url')).toHaveValue(`${origin}/mock/users`);
  await expect(page.locator('#method')).toHaveValue('GET');
  await page.click('#send');
  await expect(page.locator('#resp-status')).toHaveClass(/ok/);
  await expect(page.locator('.history-item')).toHaveCount(4);

  // restoring the POST brings back its body too
  await page.locator('.history-item', { hasText: '/mock/echo' }).last().click();
  await expect(page.locator('#method')).toHaveValue('POST');
  await page.click('#tab-body');
  await expect(page.locator('#body')).toHaveValue('{"project": "dispatch", "seats": 5}');

  // 6. reload: history is still there
  await page.reload();
  await expect(page.locator('.history-item')).toHaveCount(4);

  // clear history works
  await page.click('#clear-history');
  await expect(page.locator('.history-item')).toHaveCount(0);
  await expect(page.locator('#history-empty')).toBeVisible();
});

test('response viewer survives non-JSON and network errors', async ({ page, request }) => {
  await request.delete('/api/history');
  await page.goto('/');
  const origin = new URL(page.url()).origin;

  // non-JSON response falls back to plain text
  await page.fill('#url', `${origin}/style.css`);
  await page.click('#send');
  await expect(page.locator('#resp-status')).toHaveClass(/ok/);
  await expect(page.locator('#resp-body')).toContainText('box-sizing');

  // unreachable host shows a failure badge, app stays usable
  await page.fill('#url', 'http://localhost:1/nope');
  await page.click('#send');
  await expect(page.locator('#resp-status')).toContainText('Request failed');
  await page.fill('#url', `${origin}/mock/users/2`);
  await page.click('#send');
  await expect(page.locator('#resp-status')).toContainText('200');
  await expect(page.locator('#resp-body')).toContainText('Grace Hopper');
});
