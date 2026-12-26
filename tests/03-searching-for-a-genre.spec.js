const { test, expect } = require('@playwright/test');
const { openApp, button, genre, startGame, answer, message, expectSnippet } = require('./helpers');

test('find a genre by keywords, for this visit only', async ({ page }) => {
  const asked = await openApp(page, {
    search: (q) => ({
      'sea shanties': { songs: [{ id: 'sssssssssss', title: 'Haul Away', artist: 'The Deckhands' }] },
      'nothing at all': { songs: [] },
      'one too many': { status: 429 },
    })[q],
  });
  const search = page.getByLabel('Genre', { exact: true });
  await search.fill('Sea  Shanties');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await search.press('Enter');
  await expect(page.getByText('Found 1 “Sea Shanties” songs.')).toBeVisible();
  await expect(genre(page, 'Sea Shanties')).toBeChecked();
  expect(asked.searches).toEqual(['sea shanties']);

  await startGame(page, { songs: 5, seconds: 0.5 });
  await expect(message(page, 'Sea Shanties has 1 songs, so this game has 1.')).toBeVisible();
  await answer(page, 'Haul Away');
  await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { id: 'sssssssssss', seconds: 0.5 });

  await page.reload();
  await expect(genre(page, '80s')).toBeVisible();
  await expect(genre(page, 'Sea Shanties')).toHaveCount(0);

  await search.fill('nothing at all');
  await button(page, 'Find “nothing at all” songs').click();
  await expect(page.getByRole('alert').filter({ hasText: 'No songs found for “nothing at all”. Try other words.' })).toBeVisible();
  await search.fill('one too many');
  await search.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Today’s searches are used up.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Find playlists on YouTube' })).toBeVisible();
});
