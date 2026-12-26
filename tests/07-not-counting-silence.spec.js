const { test, expect } = require('@playwright/test');
const { openApp, button, startGame, message, expectSnippet } = require('./helpers');

test('the seconds only run while there is sound', async ({ page }) => {
  await openApp(page, { silentUntil: 1.5 });
  await startGame(page, { songs: 1, seconds: 0.5 });
  const play = () => button(page, 'Play 0.5 seconds').click();
  await expectSnippet(page, play, { from: 0, seconds: 0.5 });
  await page.getByRole('main').getByText('Fix this song').click();
  await page.getByLabel('Don’t count silence').check();
  await expect(message(page, 'Silence won’t be counted from now on.')).toBeVisible();
  await expectSnippet(page, async () => {
    await play();
    await expect(message(page, 'Silence: not counting…')).toBeVisible();
  }, { from: 0, seconds: 2 }); // 1.5 silent, then 0.5 of music
  await page.getByLabel('Don’t count silence').uncheck();
  await expectSnippet(page, play, { from: 0, seconds: 0.5 });
});

test('carry on counting silence if the tab isn’t shared', async ({ page }) => {
  await openApp(page, { silentUntil: 'refused' });
  await startGame(page, { songs: 1, seconds: 0.5 });
  await page.getByRole('main').getByText('Fix this song').click();
  await page.getByLabel('Don’t count silence').click();
  await expect(message(page, 'The tab wasn’t shared, so silence still counts.')).toBeVisible();
  await expect(page.getByLabel('Don’t count silence')).not.toBeChecked();
  await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { from: 0, seconds: 0.5 });
});
