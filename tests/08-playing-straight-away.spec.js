const { test, expect } = require('@playwright/test');
const { SONGS, link, openApp, button, addGenre, startGame, expectSnippet, played } = require('./helpers');

test('press Play before YouTube has loaded the song', async ({ page }) => {
  const ids = Object.keys(SONGS);
  const from = { [ids[0]]: 10, [ids[1]]: 10.2, [ids[2]]: 10.4 }; // close, so one song's clock could pass for another's
  await openApp(page, { openings: from });
  await addGenre(page, 'Mine', ids.map(link).join('\n'));
  await startGame(page, { songs: 3, seconds: 0.5 });
  // The very first song, on a player that has only just opened.
  const first = await expectSnippet(page, () => page.getByRole('button', { name: /^Play / }).press('Enter'), { seconds: 0.5 });
  expect(first.from).toBeCloseTo(from[first.id], 1);
  // The next one, in the same instant that it opens.
  const onAndPlay = () => button(page, 'They got it').evaluate((got) => {
    got.click();
    document.activeElement.click(); // Play has the focus
  });
  const second = await expectSnippet(page, onAndPlay, { seconds: 0.5 });
  expect(second.id).not.toBe(first.id);
  expect(second.from).toBeCloseTo(from[second.id], 1);
  // Stopping early, then playing again from the start.
  await button(page, 'Play 0.5 seconds').click();
  await button(page, 'Stop').click();
  await expect(button(page, 'Play 0.5 seconds')).toBeVisible();
  const count = (await played(page)).length;
  const again = await expectSnippet(page, () => button(page, 'Play 0.5 seconds').click(), { id: second.id, seconds: 0.5 });
  expect(again.from).toBeCloseTo(from[second.id], 1);
  expect((await played(page)).length).toBe(count + 1);
  // Moving on while a snippet is still playing.
  const third = ids.find((id) => id !== first.id && id !== second.id);
  await button(page, 'Add 0.5 seconds and play').click();
  await page.waitForTimeout(500);
  await onAndPlay();
  await expect.poll(async () => (await played(page)).at(-1).id, { message: 'the third song should play' }).toBe(third);
  const last = (await played(page)).at(-1);
  expect(last.from).toBeCloseTo(from[third], 1);
  expect(last.to - last.from).toBeGreaterThan(0.45);
  expect(last.to - last.from).toBeLessThan(0.75);
});
