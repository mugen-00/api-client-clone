const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

// Showcase run for video recording. Story: Dispatch talks to the REAL
// internet (GitHub's API), then remote-controls the kanban board from
// kill #2 — POST a card via the API, flip to the board, the card is there.

const BOARD_PORT = 3005;
const BOARD = `http://localhost:${BOARD_PORT}`;
const boardDir = path.join(__dirname, '..', '..', 'board-clone');
let boardProc;

function waitFor(url, tries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      http
        .get(url, (res) => { res.resume(); resolve(); })
        .on('error', () =>
          n > 0
            ? setTimeout(() => attempt(n - 1), 250)
            : reject(new Error('board server never came up')));
    };
    attempt(tries);
  });
}

test.beforeAll(async () => {
  fs.rmSync(path.join(boardDir, 'demo-cross.json'), { force: true });
  boardProc = spawn('node', ['server.js'], {
    cwd: boardDir,
    env: { ...process.env, PORT: String(BOARD_PORT), DATA_FILE: 'demo-cross.json' },
    stdio: 'ignore',
  });
  await waitFor(`${BOARD}/api/board`);
});

test.afterAll(() => {
  if (boardProc) boardProc.kill();
});

test('demo: real internet, then remote-controlling another app', async ({ page, request }) => {
  test.setTimeout(120_000);
  const type = { delay: 45 };

  await request.delete('/api/history');
  await page.goto('/');
  const origin = new URL(page.url()).origin;
  await page.waitForTimeout(1100); // opening beat: empty client

  // --- 1. the real internet: ask GitHub about the repo behind this kill ---
  await page.locator('#url').click();
  await page.locator('#url')
    .pressSequentially('https://api.github.com/repos/hoppscotch/hoppscotch', type);
  await page.waitForTimeout(500);
  await page.locator('#send').hover();
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1800); // live star count from the real API

  // --- 2. point it at the kanban board built yesterday: read its data ---
  await page.locator('#url').fill('');
  await page.locator('#url').pressSequentially(`${BOARD}/api/board`, type);
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toContainText('200');
  await expect(page.locator('#resp-body')).toContainText('To Do');
  await page.waitForTimeout(1500); // the whole board as JSON

  // --- 3. write to it: create a card on the board via raw API ---
  await page.locator('#method').selectOption('POST');
  await page.locator('#url').fill('');
  await page.locator('#url').pressSequentially(`${BOARD}/api/cards`, type);
  await page.locator('.header-row .header-key').click();
  await page.locator('.header-row .header-key').pressSequentially('Content-Type', type);
  await page.locator('.header-row .header-value').pressSequentially('application/json', type);
  await page.waitForTimeout(300);
  await page.locator('#tab-body').click();
  await page.locator('#body').click();
  await page.locator('#body').pressSequentially(
    '{"columnId": "todo", "title": "ship the api client demo"}',
    type
  );
  await page.waitForTimeout(500);
  await page.locator('#send').hover();
  await page.locator('#send').click();
  await expect(page.locator('#resp-status')).toContainText('201');
  await page.waitForTimeout(1400); // created

  // --- 4. the reveal: open the board, the card is just... there ---
  await page.goto(`${BOARD}/`);
  const newCard = page.locator('.card', { hasText: 'ship the api client demo' });
  await expect(newCard).toBeVisible();
  await page.waitForTimeout(800);
  await newCard.hover();
  await page.waitForTimeout(2000); // hold: one kill remote-controlled another

  // --- 5. back to Dispatch: the whole session is in history, and it survives ---
  await page.goto(origin + '/');
  await expect(page.locator('.history-item').first()).toBeVisible();
  await page.locator('.history-item', { hasText: 'api.github.com' }).first().hover();
  await page.waitForTimeout(1800); // hold the final frame
});
