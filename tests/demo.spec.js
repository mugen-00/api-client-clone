const { test, expect } = require('@playwright/test');

// Showcase run for video recording: a developer explores the team's user API
// before wiring it into the dashboard. Paced for a human viewer, not coverage.

test('demo: exploring the users API with Dispatch', async ({ page, request }) => {
  test.setTimeout(90_000);
  const type = { delay: 50 };

  await request.delete('/api/history');
  await page.goto('/');
  const origin = new URL(page.url()).origin;
  await page.waitForTimeout(1000); // opening beat: empty client

  // --- 1. first look: list the users ---
  await page.locator('#url').click();
  await page.locator('#url').pressSequentially(`${origin}/mock/users`, type);
  await page.waitForTimeout(600);
  await page.locator('#send').hover();
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toContainText('200');
  await page.waitForTimeout(1400); // green badge + colored JSON beat

  // peek at the response headers, then back
  await page.locator('#tab-resp-headers').hover();
  await page.locator('#tab-resp-headers').click();
  await page.waitForTimeout(900);
  await page.locator('#tab-resp-body').click();
  await page.waitForTimeout(500);

  // --- 2. drill into one user ---
  await page.locator('#url').fill('');
  await page.locator('#url').pressSequentially(`${origin}/mock/users/2`, type);
  await page.locator('#send').click();
  await expect(page.locator('#resp-body')).toContainText('Grace Hopper');
  await page.waitForTimeout(1200);

  // --- 3. try writing: POST a new signup to the echo endpoint ---
  await page.locator('#method').selectOption('POST');
  await page.locator('#url').fill('');
  await page.locator('#url').pressSequentially(`${origin}/mock/echo`, type);
  await page.locator('#tab-headers').hover();
  await page.locator('.header-row .header-key').click();
  await page.locator('.header-row .header-key').pressSequentially('Content-Type', type);
  await page.locator('.header-row .header-value').pressSequentially('application/json', type);
  await page.waitForTimeout(400);
  await page.locator('#tab-body').click();
  await page.locator('#body').click();
  await page.locator('#body').pressSequentially(
    '{"name": "Margaret Hamilton", "role": "flight-software"}',
    type
  );
  await page.waitForTimeout(500);
  await page.locator('#send').hover();
  await page.locator('#send').click();
  await expect(page.locator('#resp-body')).toContainText('Margaret Hamilton');
  await page.waitForTimeout(1400); // the API echoes the signup back

  // --- 4. a broken route: instant red badge ---
  await page.locator('#method').selectOption('GET');
  await page.locator('#url').fill('');
  await page.locator('#url').pressSequentially(`${origin}/mock/missing`, type);
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toContainText('404');
  await page.waitForTimeout(1300); // red badge beat

  // --- 5. back to work: restore the user list from history ---
  const firstCall = page.locator('.history-item', { hasText: '/mock/users' }).last();
  await firstCall.hover();
  await page.waitForTimeout(700);
  await firstCall.click();
  await page.waitForTimeout(800); // builder repopulates
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toContainText('200');
  await page.waitForTimeout(1200);

  // --- 6. session survives: reload, history intact ---
  await page.reload();
  await expect(page.locator('.history-item').first()).toBeVisible();
  await page.locator('.history-item').first().hover();
  await page.waitForTimeout(1800); // hold the final frame
});
