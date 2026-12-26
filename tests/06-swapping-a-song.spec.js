const { test, expect } = require('@playwright/test');
const { SONGS, link, openApp, button, heading, addGenre, startGame, answer, message, expectSnippet } = require('./helpers');

test('a song that YouTube won’t play is swapped for another', async ({ page }) => {
  const ids = Object.keys(SONGS);
  await openApp(page, { blocked: [ids[0], ids[1]] });
  await addGenre(page, 'Mine', ids.map(link).join('\n'));
  await page.getByLabel('Number of songs').fill('1');
  await page.getByLabel('Seconds to start with').fill('0.5');
  await button(page, 'Start the game').click();
  // Whichever song came first, the only one that plays is the one left.
  await answer(page, 'Third Tune');
  await expect(heading(page, 'Song 1 of 1')).toBeVisible();
  await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { id: ids[2], seconds: 0.5 });
});

test('swap a song by hand', async ({ page }) => {
  const [one, two] = Object.keys(SONGS);
  await openApp(page);
  await addGenre(page, 'Mine', `${link(one)} ${link(two)}`);
  await startGame(page, { songs: 1, seconds: 0.5 });
  const { id } = await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { seconds: 0.5 });
  const other = id === one ? two : one;
  await page.getByRole('main').getByText('Fix this song').click();
  await button(page, 'Swap for another song').click();
  await expect(message(page, 'Swapped for another song.')).toBeVisible();
  await answer(page, SONGS[other]);
  await expect(page.getByText('Nothing heard yet')).toBeVisible();
  await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { id: other, seconds: 0.5 });
});
