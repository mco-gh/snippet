const { test, expect } = require('@playwright/test');
const { openApp, button, genre, heading } = require('./helpers');

test.use({ serviceWorkers: 'allow' });

const OFFLINE = 'You’re offline. Snippet needs the internet to play songs.';

test('after one visit it opens without a network, and says that songs need one', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready); // the offline copy is saved
  await expect(page.getByText(OFFLINE)).toBeHidden();

  await context.setOffline(true);
  await page.route('https://www.youtube.com/**', (route) => route.abort());
  await page.reload();
  await expect(heading(page, 'How little of a song do you need?')).toBeVisible();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await genre(page, 'Rock').check();
  await button(page, 'Start the game').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t reach YouTube. Check your connection and try again.' })).toBeVisible();

  // A language never used before works too.
  await button(page, 'Settings').click();
  await page.getByLabel('Language').selectOption('Español');
  await button(page, 'Listo').click();
  await expect(page.getByText('No tienes conexión.')).toBeVisible();

  await context.setOffline(false); // it notices when the connection is back
  await expect(page.getByText('No tienes conexión.')).toBeHidden();
});
