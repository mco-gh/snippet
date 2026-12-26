const { test, expect } = require('@playwright/test');
const { SONGS, link, openApp, addGenre, button, genre, heading, startGame, expectSnippet } = require('./helpers');

const press = (page, name) => button(page, name).click();

test('the host changes language in the middle of a game, and it stays changed', async ({ page }) => {
  await openApp(page);
  await addGenre(page, 'Mine', Object.keys(SONGS).slice(0, 2).map(link).join('\n'));
  await page.getByLabel('Players (optional)').fill('Ana');
  await startGame(page, { songs: 2, seconds: 0.5 });
  await expectSnippet(page, () => press(page, 'Play 0.5 seconds'), { seconds: 0.5 });

  await press(page, 'Settings');
  await page.getByLabel('Language').selectOption('Français');
  await press(page, 'Terminé');
  await expect(heading(page, 'Chanson 1 sur 2')).toBeVisible();
  await expect(page.getByText('0,5 seconde d’écoute pour l’instant')).toBeVisible();
  await expect(button(page, 'Passer 0,5 seconde de plus')).toBeVisible();

  // The game carries on where it was, in French.
  await press(page, 'Ana 0 point');
  await expect(page.getByRole('status')).toHaveText(/\s: Ana a trouvé en 0,5 seconde\.$/);
  await expect(page.getByText(/^1 sur 1 trouvées\. La plus rapide\s: /)).toBeVisible();
  await button(page, 'Passer 0,5 seconde').click();
  await press(page, 'Personne');
  await expect(heading(page, 'Victoire : Ana !')).toBeVisible();

  // The results on screen change too, and the next visit starts in the last language chosen.
  await press(page, 'Réglages');
  await page.getByLabel('Langue').selectOption('Deutsch');
  await press(page, 'Fertig');
  await expect(heading(page, 'Ana gewinnt!')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Wie wenig Song brauchst du?')).toBeVisible();
  await expect(genre(page, '80er')).toBeVisible();
});

test.describe('in a Spanish browser', () => {
  test.use({ locale: 'es-MX' });

  test('the first visit is in Spanish, and genres can be found by their Spanish or English names', async ({ page }) => {
    const asked = await openApp(page);
    await expect(page).toHaveTitle('Snippet: adivina la canción en unos segundos');
    for (const typed of ['años 70', '70s']) {
      await page.getByLabel('Género', { exact: true }).fill(typed);
      await expect(page.getByRole('radio')).toHaveCount(1);
      await expect(genre(page, 'Años 70')).toBeChecked();
    }
    await press(page, 'Empezar a jugar');
    await expect(page.getByRole('heading', { level: 1, name: /^Canción 1 de / })).toBeVisible();
    expect(asked.searches).toEqual([]); // 70s is built in, so there was nothing to search for
  });
});
