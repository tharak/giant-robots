// Two browsers play a round with each other on the published game: one hosts, the other joins with the link. It shows that the
// meeting point (web/js/net/config.js) answers and that browsers connect. Needs playwright-core and a browser.
// Usage: node tools/check-live.mjs https://tharak.github.io/giant-robots/game.html

import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.argv[2] ?? 'https://tharak.github.io/giant-robots/game.html';
const WAIT = { timeout: 45_000 };

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
try {
  const open = async (at) => {
    const page = await (await browser.newContext()).newPage();
    page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
    await page.goto(at, WAIT);
    return page;
  };
  const has = (page, id, text) => page.waitForFunction(([i, t]) => document.getElementById(i).textContent.includes(t), [id, text], WAIT);

  const host = await open(url);
  await host.click('#to-friends');
  await host.fill('#friends-name', 'Host');
  await host.click('#friends-host');
  await host.waitForFunction(() => document.getElementById('friends-link').value && !document.getElementById('friends-note').textContent, null, WAIT);
  console.log('hosting');

  const friend = await open(await host.inputValue('#friends-link'));
  await friend.fill('#friends-name', 'Friend');
  await friend.click('#friends-join');
  await has(host, 'friends-people', 'Friend');
  console.log('joined');

  await host.click('#friends-start');
  // Each ends the turns of their units until the second round.
  const inRound2 = (page) => page.evaluate(() => document.getElementById('header').textContent.includes('Round 2'));
  const until = Date.now() + 120_000;
  while (!(await inRound2(host)) || !(await inRound2(friend))) {
    if (Date.now() > until) throw new Error('no second round within two minutes');
    for (const page of [host, friend]) if (!(await inRound2(page)) && await page.isEnabled('#act-end')) await page.click('#act-end', { timeout: 2000 }).catch(() => {});
    await host.waitForTimeout(100);
  }
  console.log('played a round together');
} finally {
  await browser.close();
}
