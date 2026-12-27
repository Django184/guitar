/**
 * Contrôle d'accessibilité de base (ECOSYSTEME.md §8.1, chantier C) : e2e/accessibilite.js, script commun à
 * l'écosystème, passé sur chaque écran et chaque feuille, dans les deux profils (ordinateur, téléphone) :
 * nom accessible de chaque contrôle visible, rôle de tout élément rendu focalisable, cibles de 24 px (exception
 * d'espacement comprise), alt, langue, identifiants uniques. Il ne remplace pas l'audit au clavier et au lecteur
 * d'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eveningWalkAscii, musicXmlFile } from './fixtures';
import { importScore, openApp, waitForScore } from './helpers';

const A11Y = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'accessibilite.js'), 'utf8');

async function controle(page: Page, ecran: string, releves: string[]): Promise<void> {
  const problemes = await test.step(`contrôle : ${ecran}`, () => page.evaluate<string[]>(`(${A11Y})()`));
  for (const p of problemes) {
    releves.push(`${ecran} : ${p}`);
    console.log(`accessibilité, ${ecran} : ${p}`);
  }
}

test('chaque écran et chaque feuille passent le contrôle d’accessibilité de base', async ({ page }, testInfo) => {
  const releves: string[] = [];
  const profil = testInfo.project.name;
  // Une action qui n'aboutit pas échoue en 15 s, à l'étape qui l'attend, plutôt qu'au délai du test.
  page.setDefaultTimeout(15_000);

  await openApp(page, 'accordeur');
  await controle(page, 'accordeur', releves);
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await expect(page.getByTestId('note')).toBeVisible();
  await controle(page, 'accordeur en marche', releves);

  await openApp(page, 'metronome');
  await controle(page, 'métronome', releves);

  await openApp(page, 'partitions');
  await controle(page, 'bibliothèque vide', releves);
  await page.locator('#settings-btn').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await controle(page, 'réglages', releves);
  await page.keyboard.press('Escape');

  await importScore(page, musicXmlFile());
  await waitForScore(page, { sound: false });
  await controle(page, 'lecteur', releves);
  await page.getByTestId('score-options').click();
  await expect(page.getByTestId('score-options-sheet')).toBeVisible();
  await controle(page, 'options de la partition', releves);
  // Rythme et Enrichir ne s'appliquent qu'à une tablature lue dans un PDF : second test.
  await page.getByTestId('media-toggle').click();
  await expect(page.getByTestId('media-panel')).toBeVisible();
  await controle(page, 'panneau Vidéo de référence', releves);
  await page.getByTestId('media-panel').getByRole('button', { name: /^Fermer le panneau/ }).click();
  await expect(page.getByTestId('media-panel')).toBeHidden();

  await page.goto('./?e2e#/partitions');
  await expect(page.getByTestId('library').locator('li')).toHaveCount(1);
  await controle(page, 'bibliothèque', releves);

  for (const r of releves) console.log(`::error::[${profil}] accessibilité, ${r}`);
  expect(releves, releves.slice(0, 8).join('\n')).toEqual([]);
});

test.describe('tablature lue dans un PDF', () => {
  // Recherche de transcriptions simulée par la page de test (sans le service worker de l'app), comme scores.spec.ts.
  test.use({ serviceWorkers: 'block' });

  test('panneaux Rythme et Enrichir passent le contrôle d’accessibilité de base', async ({ page, context }, testInfo) => {
    const releves: string[] = [];
    page.setDefaultTimeout(15_000);
    await page.route('https://bitmidi.com/**', (route) =>
      route.fulfill({ json: { result: { results: [], total: 0, pageTotal: 1 } }, headers: { 'Access-Control-Allow-Origin': '*' } }),
    );
    const printer = await context.newPage();
    await printer.setContent(
      `<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family: sans-serif">` +
        `<h1 style="font-size: 24px">Promenade du soir</h1><pre style="font: 11px 'Courier New', monospace">${eveningWalkAscii().join('\n')}</pre></body></html>`,
      { waitUntil: 'load' },
    );
    const pdf = await printer.pdf({ format: 'A4' });
    await printer.close();
    await openApp(page);
    await importScore(page, { name: 'promenade.pdf', mimeType: 'application/pdf', buffer: pdf });
    await waitForScore(page, { sound: false });

    for (const [bouton, panneau, nom] of [
      ['rhythm-toggle', 'rhythm-panel', 'panneau Rythme'],
      ['embellish-toggle', 'embellish-panel', 'panneau Enrichir'],
    ] as const) {
      if (!(await page.getByTestId('score-options-sheet').isVisible())) await page.getByTestId('score-options').click();
      await page.getByTestId(bouton).click();
      await expect(page.getByTestId(panneau)).toBeVisible();
      await controle(page, nom, releves);
      await page.getByTestId(panneau).getByRole('button', { name: /^Fermer le panneau/ }).click();
      await expect(page.getByTestId(panneau)).toBeHidden();
    }

    for (const r of releves) console.log(`::error::[${testInfo.project.name}] accessibilité, ${r}`);
    expect(releves, releves.slice(0, 8).join('\n')).toEqual([]);
  });
});
