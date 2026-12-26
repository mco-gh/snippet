const { test, expect } = require('@playwright/test');
const { openApp, button, heading, startGame, message, expectSnippet } = require('./helpers');

test('compete by name, and see who won', async ({ page }) => {
  await openApp(page);
  const name = page.getByLabel('Players (optional)');
  await name.fill('Ana');
  await name.press('Enter');
  await name.fill('Ben');
  await button(page, 'Add player').click();
  await page.reload(); // names last, even before a game starts
  await name.fill('ana');
  await button(page, 'Add player').click();
  await expect(page.getByRole('alert').filter({ hasText: 'ana is already playing. Use another name.' })).toBeVisible();
  await name.fill('Cleo'); // typed but not added: starting the game adds it
  await startGame(page, { songs: 4, seconds: 0.4 });

  const player = (who, points) => page.getByRole('button', { name: `${who} ${points}`, exact: true });
  await expect(player('Ben', '0 points')).toBeDisabled(); // nobody has heard anything yet
  await expect(button(page, 'They got it')).toBeHidden();
  const play = () => expectSnippet(page, () => button(page, 'Play 0.4 seconds').click(), { seconds: 0.4 });

  await play();
  await player('Ben', '0 points').click();
  await expect(message(page, ': Ben got it in 0.4 seconds.')).toBeVisible();
  await play();
  await player('Ben', '1 point').click();
  await play();
  await button(page, 'No one got it').click();
  await expect(message(page, ': not guessed after 0.4 seconds.')).toBeVisible();
  await expect(player('Ben', '2 points')).toBeVisible();
  await play();
  await player('Cleo', '0 points').click();

  await expect(heading(page, 'Ben wins!')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Scores' }).getByRole('listitem')).toHaveText(['1Ben2 points', '2Cleo1 point', '3Ana0 points']);
  await expect(page.getByText('Ben, 0.4 seconds')).toHaveCount(2);
  await expect(page.getByText('Not guessed', { exact: true })).toHaveCount(1);

  // The names are kept for the next game, which starts from nothing. This one ends in a tie.
  await page.reload();
  await expect(page.getByRole('list', { name: 'Players' }).getByRole('listitem')).toHaveCount(3);
  await button(page, 'Remove Ana').click();
  await startGame(page, { songs: 2, seconds: 0.4 });
  await play();
  await player('Ben', '0 points').click();
  await play();
  await player('Cleo', '0 points').click();
  await expect(heading(page, 'Ben and Cleo tie')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Scores' }).getByRole('listitem')).toHaveText(['1Ben1 point', '1Cleo1 point']);

  // With no players, it's back to the game without scores.
  await button(page, 'New game').click();
  await button(page, 'Remove Ben').click();
  await button(page, 'Remove Cleo').click();
  await startGame(page, { songs: 1, seconds: 0.4 });
  await play();
  await button(page, 'They got it').click();
  await expect(heading(page, '1 of 1 guessed')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Scores' })).toBeHidden();
});
