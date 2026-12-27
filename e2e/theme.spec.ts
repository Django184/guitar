/**
 * Thème (ECOSYSTEME.md §3.3, gain rapide G12) : celui du système par défaut, appliqué avant le premier
 * rendu ; un choix dans Réglages l'emporte et reste après un rechargement.
 */
import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test.describe('Thème', () => {
  test('suit le système par défaut, puis le choix de Réglages', async ({ browser, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== 'ordinateur', 'même réglage sur téléphone');
    for (const colorScheme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ baseURL, colorScheme });
      const page = await context.newPage();
      await openApp(page, 'accordeur');
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      await page.locator('#settings-btn').click();
      await expect(page.getByRole('radio', { name: 'Système' })).toHaveAttribute('aria-checked', 'true');
      await context.close();
    }

    const context = await browser.newContext({ baseURL, colorScheme: 'light' });
    const page = await context.newPage();
    await openApp(page, 'accordeur');
    await page.locator('#settings-btn').click();
    await page.getByRole('radio', { name: 'Sombre' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Retour à « Système » : le thème clair du système revient sans rechargement.
    await page.locator('#settings-btn').click();
    await page.getByRole('radio', { name: 'Système' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await context.close();
  });
});
