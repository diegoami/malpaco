import {expect, test} from '@playwright/test';

test('a demo URL starts play directly and exiting restores the launcher URL', async ({page}) => {
  await page.goto('/?demo&seed=7');
  await expect(page.locator('.demo-caption')).toContainText('Archipelago · Defender wins ties');
  await page.getByRole('button', {name: 'Exit demo'}).click();
  await expect(page.getByRole('button', {name: 'Watch demo'})).toBeVisible();
  await expect(page).toHaveURL(/\/\?seed=7$/);
  await page.reload();
  await expect(page.getByRole('button', {name: 'Watch demo'})).toBeVisible();
});

test('watch an AI match, switch the recording caption, and return to the saved game', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?seed=7');
  await page.getByRole('button', {name: 'Start game', exact: true}).click();
  const provinces = page.locator('#geographic-game svg [data-country]');
  await expect(provinces).toHaveCount(46);
  await page.reload();
  await expect(page.getByRole('button', {name: 'Resume saved game'})).toBeVisible();
  const records = () => page.evaluate(() => Object.entries(localStorage)
    .filter(([key]) => key.startsWith('malpaco:seed-game:') || key.startsWith('malpaco:scoreboard')).sort());
  const saved = await records();
  expect(saved.length).toBeGreaterThan(0);

  await page.getByRole('button', {name: 'Watch demo'}).click();
  const caption = page.locator('.demo-caption');
  await expect(caption).toContainText('Archipelago · Defender wins ties · Attacker keeps its country');
  await expect(provinces).toHaveCount(46);
  const captionBox = await caption.boundingBox();
  const boardBox = await page.locator('#geographic-game > .board').boundingBox();
  expect(boardBox!.y + boardBox!.height).toBeLessThanOrEqual(captionBox!.y);

  const board = () => provinces.evaluateAll(nodes => nodes.map(node => node.textContent).join('|'));
  const before = await board();
  await expect.poll(board, {timeout: 15_000}).not.toBe(before);

  await page.getByRole('button', {name: 'Next match'}).click();
  await expect(caption).toContainText('Continents · Reroll ties · Attacker keeps its country');
  await page.getByRole('button', {name: 'Next match'}).click();
  await expect(caption).toContainText('Pangea (Atlantis) · Defender wins ties · Attacker loses it (original)');
  await page.getByRole('button', {name: 'Exit demo'}).click();
  await expect(page.getByRole('button', {name: 'Resume saved game'})).toBeVisible();
  expect(await records()).toEqual(saved);
});
