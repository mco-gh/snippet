const { test, expect } = require('@playwright/test');
const { link, openApp, button, genre, heading, addGenre, startGame, answer, expectSnippet } = require('./helpers');

test('add a genre from a playlist and keep it', async ({ page }) => {
  await openApp(page, { playlists: { PLfamilysongs: ['aaaaaaaaaa1'] } });
  await addGenre(page, 'Family', 'my favourite songs');
  await expect(page.getByRole('alert').filter({ hasText: 'No YouTube links found.' })).toBeVisible();
  await page.getByLabel('YouTube links').fill('https://www.youtube.com/playlist?list=PLfamilysongs');
  await button(page, 'Save genre').click();
  await expect(genre(page, 'Family')).toBeChecked();

  await page.reload();
  await genre(page, 'Family').check();
  await startGame(page, { songs: 1, seconds: 0.5 });
  await answer(page, 'First Tune'); // looked up, as a playlist has no titles
  await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { id: 'aaaaaaaaaa1', seconds: 0.5 });
  await button(page, 'They got it').click();
  await expect(heading(page, '1 of 1 guessed')).toBeVisible();
  await button(page, 'New game').click();

  // A playlist YouTube won't open says so, back on the first screen.
  await addGenre(page, 'Private', 'https://www.youtube.com/playlist?list=PLprivatelist');
  await button(page, 'Start the game').click();
  await expect(page.getByRole('alert').filter({ hasText: 'It needs to be public or unlisted.' })).toBeVisible();

  // Separate song links work too, and a genre can be removed.
  await addGenre(page, 'Two songs', `${link('aaaaaaaaaa2')}\nhttps://youtu.be/aaaaaaaaaa3`);
  await expect(page.getByText('Two songs2 songs')).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await button(page, 'Remove Family').click();
  await expect(genre(page, 'Family')).toHaveCount(0);
  await page.reload();
  await expect(genre(page, 'Two songs')).toBeVisible();
  await expect(genre(page, 'Family')).toHaveCount(0);
});
