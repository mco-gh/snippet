const { test, expect } = require('@playwright/test');
const { openApp, button, heading, startGame, message, expectSnippet } = require('./helpers');

test('take back a point given to the wrong player', async ({ page }) => {
  await openApp(page);
  const name = page.getByLabel('Players (optional)');
  for (const player of ['Ana', 'Ben']) { await name.fill(player); await name.press('Enter'); }
  await startGame(page, { songs: 2, seconds: 0.4 });
  const player = (who, points) => page.getByRole('button', { name: `${who} ${points}`, exact: true });
  const undo = page.getByRole('button', { name: /^Undo/ });
  await expect(undo).toBeHidden(); // nothing to undo yet

  const first = await expectSnippet(page, () => button(page, 'Play 0.4 seconds').click(), { seconds: 0.4 });
  await expectSnippet(page, () => button(page, 'Add 0.4 seconds and play').click(), { seconds: 0.8 });
  await player('Ana', '0 points').click();
  await expect(heading(page, 'Song 2 of 2')).toBeVisible();
  await button(page, 'Undo Ana’s point').click();

  // Back at the first song, as it was, with nothing scored.
  await expect(heading(page, 'Song 1 of 2')).toBeVisible();
  await expect(message(page, 'Undone. Who got')).toBeVisible();
  await expect(page.getByText('Heard 0.8 seconds so far')).toBeVisible();
  await expect(player('Ana', '0 points')).toBeEnabled();
  await expect(undo).toBeHidden();
  await expectSnippet(page, () => button(page, 'Play 0.8 seconds').click(), { id: first.id, seconds: 0.8 });
  await player('Ben', '0 points').click();

  // The last song's point can be undone from the scoreboard.
  await expect(player('Ben', '1 point')).toBeVisible();
  await expectSnippet(page, () => button(page, 'Play 0.4 seconds').click(), { seconds: 0.4 });
  await button(page, 'No one got it').click();
  await expect(heading(page, 'Ben wins!')).toBeVisible();
  await button(page, 'Undo “No one got it”').click();
  await expect(heading(page, 'Song 2 of 2')).toBeVisible();
  await player('Ana', '0 points').click();
  await expect(heading(page, 'Ana and Ben tie')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Scores' }).getByRole('listitem')).toHaveText(['1Ana1 point', '1Ben1 point']);
  await expect(page.getByText('Ben, 0.8 seconds')).toBeVisible();

  // A new game starts with nothing to undo.
  await button(page, 'New game').click();
  await startGame(page, { songs: 2, seconds: 0.4 });
  await expect(undo).toBeHidden();
});
