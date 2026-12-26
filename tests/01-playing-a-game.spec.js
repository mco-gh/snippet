const { test, expect } = require('@playwright/test');
const { openApp, button, genre, heading, startGame, expectSnippet } = require('./helpers');

test('host a game from start to results', async ({ page }) => {
  await openApp(page);
  await genre(page, '90s').check();
  await startGame(page, { songs: 3, seconds: 1 });
  const got = button(page, 'They got it');
  await expect(got).toBeDisabled(); // nobody has heard anything yet

  // The first song is guessed on the second try.
  await expectSnippet(page, () => button(page, 'Play 1 second').click(), { seconds: 1 });
  await expect(page.getByText('Heard 1 second so far')).toBeVisible();
  await expectSnippet(page, () => button(page, 'Add 1 second and play').click(), { seconds: 2 });
  await got.click();
  // Straight on to the next, back at one second.
  await expect(heading(page, 'Song 2 of 3')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(/: got it in 2 seconds\.$/);
  const first = (await page.getByRole('status').textContent()).replace(/: got it in.*/, '');

  await expectSnippet(page, () => button(page, 'Play 1 second').click(), { seconds: 1 });
  await button(page, 'They gave up').click();
  await expect(page.getByRole('status')).toHaveText(/: not guessed after 1 second\.$/);

  await expectSnippet(page, () => button(page, 'Play 1 second').click(), { seconds: 1 });
  await got.click();
  await expect(heading(page, '2 of 3 guessed')).toBeVisible();
  await expect(page.getByText(/^Quickest: .+, in 1 second\.$/)).toBeVisible();
  const rows = page.getByRole('main').getByRole('listitem');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(first);
  await expect(rows.nth(0)).toContainText('2 seconds');
  await expect(rows.nth(1)).toContainText('Not guessed');
  await expect(rows.nth(2)).toContainText('1 second');

  await button(page, 'New game').click();
  await expect(genre(page, '90s')).toBeChecked();
});
