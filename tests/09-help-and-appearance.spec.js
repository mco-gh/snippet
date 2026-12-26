const { test, expect } = require('@playwright/test');
const { openApp, button } = require('./helpers');

test('read how to play, and keep a dark screen', async ({ page }) => {
  await openApp(page);
  await button(page, 'How to play').click();
  const help = page.getByRole('dialog', { name: 'How to play' });
  await expect(help.getByText('Turn the host’s screen away from the players')).toBeVisible();
  await expect(help.getByRole('link', { name: 'sponsor.ajay.app' })).toBeVisible(); // its licence asks for a credit
  await help.getByRole('button', { name: 'Close' }).click();
  await expect(help).toBeHidden();

  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();
  await button(page, 'Settings').click();
  await page.getByRole('radio', { name: 'Dark' }).check({ force: true }); // its label covers it
  await button(page, 'Done').click();
  await expect.poll(background).not.toBe(light);
  const dark = await background();
  await page.reload();
  await expect.poll(background).toBe(dark);
  await button(page, 'Settings').click();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
});
