const { test, expect } = require('@playwright/test');
const { openApp, button, startGame, expectSnippet } = require('./helpers');

test('start with part of a second, and step by the same amount', async ({ page }) => {
  await openApp(page);
  await startGame(page, { songs: 1, seconds: 0.4 });
  await expect(button(page, 'Take off 0.4 seconds')).toBeDisabled();
  await expectSnippet(page, () => button(page, 'Play 0.4 seconds').click(), { seconds: 0.4 });
  await expectSnippet(page, () => button(page, 'Add 0.4 seconds and play').click(), { seconds: 0.8 });
  await expectSnippet(page, () => button(page, 'Add 0.4 seconds and play').click(), { seconds: 1.2 });
  await button(page, 'Take off 0.4 seconds').click();
  await expectSnippet(page, () => button(page, 'Play 0.8 seconds').click(), { seconds: 0.8 });
  await expect(page.getByText('Heard 1.2 seconds so far')).toBeVisible(); // the most they've heard

  // The numbers are kept for next time.
  await page.reload();
  await expect(page.getByLabel('Seconds to start with')).toHaveValue('0.4');
  await expect(page.getByLabel('Number of songs')).toHaveValue('1');
});
