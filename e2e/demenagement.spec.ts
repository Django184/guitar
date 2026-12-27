/**
 * Changement d'adresse de bout en bout (ECOSYSTEME.md §7.4, chantier B, étape 3) : le vrai passeur de
 * l'ancienne adresse, pris dans le site utilisateur (Django184/django184.github.io, sa seule source,
 * D-015), servi sur une autre origine que l'app ; l'app reçoit la sauvegarde ou les réglages.
 * La CI clone le site utilisateur dans e2e/fixtures/site-utilisateur (SITE_UTILISATEUR pour un autre
 * dossier) ; sans lui, ces tests sont ignorés. Le passeur seul est testé dans le site utilisateur.
 */
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { guitarMusicXml } from './fixtures';
import { FIXTURES_DIR } from './paths';
import { waitForScore } from './helpers';

const SITE = process.env.SITE_UTILISATEUR ?? path.join(FIXTURES_DIR, 'site-utilisateur');
const ADRESSE_PUBLIEE = 'https://pratique-guitare.pages.dev/';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

let ancienne = '';
let serveur: http.Server | null = null;

test.skip(!fs.existsSync(path.join(SITE, 'guitar', 'passeur.js')), 'site utilisateur absent (cloné par la CI)');

test.beforeAll(async ({}, workerInfo) => {
  // L'ancienne origine (comme django184.github.io) : 127.0.0.1, quand l'app est sur localhost.
  const cible = `${workerInfo.project.use.baseURL ?? 'http://localhost:4173/'}?e2e`;
  serveur = http.createServer((req, res) => {
    let chemin = new URL(req.url ?? '/', 'http://x').pathname;
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = path.join(SITE, path.normalize(chemin).replace(/^(\.\.[/\\])+/, ''));
    fs.readFile(fichier, (error, corps) => {
      if (error) {
        res.writeHead(404).end();
        return;
      }
      const texte = fichier.endsWith('index.html') ? Buffer.from(corps.toString('utf8').replaceAll(ADRESSE_PUBLIEE, cible)) : corps;
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(texte);
    });
  });
  await new Promise<void>((resolve) => serveur!.listen(0, '127.0.0.1', resolve));
  ancienne = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  serveur?.close();
});

/** Données de l'app 1.1.0 restées à l'ancienne adresse (base de version 2, réglages « pg. »). */
async function laisserDonnees(page: Page, options: { partition: boolean; reglages: Record<string, unknown> }): Promise<void> {
  await page.goto(`${ancienne}/passeurs.json`);
  await page.evaluate(
    async ({ partition, reglages, xml }) => {
      for (const [cle, valeur] of Object.entries(reglages)) localStorage.setItem(`pg.${cle}`, JSON.stringify(valeur));
      localStorage.setItem('pg.youtubeKey', 'cle-youtube-factice');
      if (!partition) return;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('pratique-guitare', 2);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('entries', { keyPath: 'id' });
          req.result.createObjectStore('files');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const octets = new TextEncoder().encode(xml);
      const tx = db.transaction(['entries', 'files'], 'readwrite');
      tx.objectStore('entries').put({
        id: 'partition-demenagee',
        fileName: 'promenade.musicxml',
        title: 'Promenade déménagée',
        artist: '',
        format: 'musicxml',
        size: octets.length,
        addedAt: 1,
        openedAt: 2,
        settings: { trackIndex: 0, speed: 0.6, loop: true, wholeBars: true, selection: null },
      });
      tx.objectStore('files').put(octets.slice().buffer, 'partition-demenagee');
      await new Promise((resolve) => {
        tx.oncomplete = resolve;
      });
      db.close();
    },
    { ...options, xml: guitarMusicXml('Promenade déménagée') },
  );
}

test.describe('Changement d’adresse (passeur du site utilisateur)', () => {
  test('partitions : sauvegarde enregistrée à l’ancienne adresse, importée à la nouvelle', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'ordinateur', 'parcours de stockage, identique sur téléphone');
    await laisserDonnees(page, { partition: true, reglages: { a4: 442 } });
    await page.goto(`${ancienne}/guitar/`);
    await expect(page.locator('#etapes')).toBeVisible();
    await expect(page.locator('#etat')).toContainText('partition est encore sur cet appareil');

    const telechargement = page.waitForEvent('download');
    await page.locator('#enregistrer').click();
    const archive = await telechargement;
    const chemin = testInfo.outputPath(archive.suggestedFilename());
    await archive.saveAs(chemin);
    expect(archive.suggestedFilename()).toMatch(/^pratique-guitare-export-\d{4}-\d{2}-\d{2}\.zip$/);

    // « Ouvrir Pratique Guitare à sa nouvelle adresse » : Réglages › Sauvegarde, invitation à importer.
    await page.locator('#ouvrir').click();
    await expect(page.getByTestId('settings')).toBeVisible();
    await expect(page.getByTestId('backup-status')).toContainText('Importez ici la sauvegarde');
    await expect(page.getByTestId('backup-import')).toBeFocused();
    expect(new URL(page.url()).hash).toBe('#/partitions');
    await page.getByTestId('backup-file').setInputFiles(chemin);
    await expect(page.getByTestId('backup-status')).toContainText('1 partition à ajouter');
    await expect(page.getByTestId('backup-status')).toContainText('diapason');
    await page.getByTestId('backup-confirm').click();
    await expect(page.getByTestId('backup-status')).toContainText('Import terminé');
    await page.keyboard.press('Escape');
    const bibliotheque = page.getByTestId('library').locator('li');
    await expect(bibliotheque).toHaveCount(1);
    await expect(bibliotheque.first()).toContainText('Promenade déménagée');
    expect(await page.evaluate(() => [localStorage.getItem('pg.a4'), localStorage.getItem('pg.youtubeKey')])).toEqual(['442', null]);
    await page.getByTestId('library').locator('a').first().click();
    await waitForScore(page, { sound: false });

    // Rechargement : le lien n'est pas rejoué (la partition se rouvre, aucune feuille ouverte d'office ;
    // dans le lecteur, la barre du haut s'efface).
    await page.reload();
    await waitForScore(page, { sound: false });
    await expect(page.getByTestId('settings')).toBeHidden();
  });

  test('réglages seuls : transmis dans le lien, repris après confirmation', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'ordinateur', 'parcours de stockage, identique sur téléphone');
    await laisserDonnees(page, { partition: false, reglages: { bpm: 96, tuning: 'drop-d' } });
    await page.goto(`${ancienne}/guitar/`);
    await expect(page.getByTestId('settings')).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#/partitions');
    await expect(page.getByTestId('backup-status')).toContainText('tempo du métronome');
    await expect(page.getByTestId('backup-status')).toContainText('accordage');
    await expect(page.getByTestId('backup-confirm')).toBeFocused();
    await page.getByTestId('backup-confirm').click();
    await expect(page.getByTestId('backup-status')).toContainText('réglages repris');
    expect(await page.evaluate(() => [localStorage.getItem('pg.bpm'), localStorage.getItem('pg.tuning')])).toEqual(['96', '"drop-d"']);
  });
});
