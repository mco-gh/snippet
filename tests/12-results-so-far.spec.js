const { test, expect } = require('@playwright/test');
const { openApp, button, heading, startGame, expectSnippet } = require('./helpers');

const soFar = (page) => page.getByRole('region', { name: 'So far' });
const play = (page) => expectSnippet(page, () => button(page, 'Play 0.4 seconds').click(), { seconds: 0.4 });
const title = async (page) => (await page.getByText('Only you should see this').locator('..').locator('b').textContent());

test('see how the songs have gone so far', async ({ page }) => {
  await openApp(page);
  await startGame(page, { songs: 3, seconds: 0.4 });
  await expect(soFar(page)).toBeHidden(); // nothing has happened yet
  const first = await title(page);
  await play(page);
  await button(page, 'They got it').click();
  await expect(soFar(page)).toContainText(`1 of 1 guessed. Quickest: ${first}, in 0.4 seconds.`);
  const second = await title(page);
  await play(page);
  await button(page, 'They gave up').click();
  await expect(soFar(page)).toContainText('1 of 2 guessed.');
  await expect(soFar(page).getByRole('list', { name: 'Scores so far' })).toBeHidden(); // no players, no scores
  await soFar(page).getByText('Songs played').click();
  const songs = soFar(page).getByRole('list', { name: 'Songs played' }).getByRole('listitem');
  await expect(songs).toHaveCount(2);
  await expect(songs.nth(0)).toContainText(first);
  await expect(songs.nth(0)).toContainText('0.4 seconds');
  await expect(songs.nth(1)).toContainText(second);
  await expect(songs.nth(1)).toContainText('Not guessed');

  // The next game starts with an empty one.
  await button(page, 'End game').click();
  await expect(heading(page, '1 of 2 guessed')).toBeVisible();
  await button(page, 'New game').click();
  await startGame(page, { songs: 1, seconds: 0.4 });
  await expect(soFar(page)).toBeHidden();
});

test('see the players’ scores so far', async ({ page }) => {
  await openApp(page);
  const name = page.getByLabel('Players (optional)');
  for (const player of ['Ana', 'Ben']) { await name.fill(player); await name.press('Enter'); }
  await startGame(page, { songs: 3, seconds: 0.4 });
  const scores = soFar(page).getByRole('list', { name: 'Scores so far' }).getByRole('listitem');
  await play(page);
  await page.getByRole('button', { name: 'Ben 0 points' }).click();
  await expect(scores).toHaveText(['1Ben1 point', '2Ana0 points']);
  await play(page);
  await page.getByRole('button', { name: 'Ana 0 points' }).click();
  await expect(scores).toHaveText(['1Ana1 point', '1Ben1 point']);
  await expect(soFar(page)).toContainText('2 of 2 guessed.');
  await button(page, 'Undo Ana’s point').click();
  await expect(scores).toHaveText(['1Ben1 point', '2Ana0 points']);
  await expect(soFar(page)).toContainText('1 of 1 guessed.');
});
