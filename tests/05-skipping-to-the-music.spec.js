const { test, expect } = require('@playwright/test');
const { link, openApp, button, genre, addGenre, startGame, answer, expectSnippet } = require('./helpers');

test('skip the talking at the start, or set the start yourself', async ({ page }) => {
  const id = 'aaaaaaaaaa1';
  const asked = await openApp(page, { openings: { [id]: 21.8 } });
  await addGenre(page, 'Mine', link(id));
  await startGame(page, { songs: 1, seconds: 0.5 });
  await answer(page, 'First Tune');
  const play = () => button(page, 'Play 0.5 seconds').click();
  await expectSnippet(page, play, { id, from: 21.8, seconds: 0.5 });
  // SponsorBlock is only told the start of a code, not which video it is.
  expect(asked.sponsorBlock).toHaveLength(1);
  expect(asked.sponsorBlock[0]).toMatch(/\/api\/skipSegments\/[0-9a-f]{5}\?category=music_offtopic$/);

  await page.getByRole('main').getByText('Fix this song').click();
  await expect(page.getByText('This song’s music starts at 0:21.8.')).toBeVisible();
  const skip = page.getByLabel('Skip to the music');
  await skip.uncheck();
  await expectSnippet(page, play, { from: 0, seconds: 0.5 });
  await skip.check();

  // The host's own start wins, and is remembered.
  await button(page, 'Start 5 seconds later').click();
  await button(page, 'Start 1 second earlier').click();
  await expect(page.getByLabel('The snippet starts at')).toHaveText('0:25.8');
  await expect(page.getByText('Nothing heard yet')).toBeVisible();
  await expectSnippet(page, play, { from: 25.8, seconds: 0.5 });
  await page.reload();
  await genre(page, 'Mine').check();
  await startGame(page, { songs: 1, seconds: 0.5 });
  await expectSnippet(page, play, { from: 25.8, seconds: 0.5 });
  await page.getByRole('main').getByText('Fix this song').click();
  await button(page, 'Reset').click();
  await expect(page.getByLabel('The snippet starts at')).toHaveText('0:21.8');
  await expectSnippet(page, play, { from: 21.8, seconds: 0.5 });
});
