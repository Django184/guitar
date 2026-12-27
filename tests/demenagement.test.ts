import { describe, expect, it } from 'vitest';
import { readEnvelope } from '../src/scores/backup';
import { parseMove } from '../src/shell/demenagement';
import { resolveTheme } from '../src/shell/theme';

/** Encodage du passeur de l'ancienne adresse (site utilisateur, guitar/passeur.js). */
function base64url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const envelope = (data: unknown, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  format: 'ecosysteme.export',
  formatVersion: 1,
  app: 'pratique-guitare',
  appVersion: 'passeur',
  schemaVersion: 2,
  exportedAt: '2026-12-27T10:00:00.000Z',
  data,
  ...overrides,
});

describe('Arrivée depuis l’ancienne adresse', () => {
  it('« #/demenagement » seul : sauvegarde .zip à importer', () => {
    expect(parseMove('#/demenagement')).toEqual({ payload: null, broken: false });
  });

  it('réglages seuls dans le lien, accents compris', () => {
    const sent = envelope({ partitions: [], preferences: { bpm: 96, tuning: 'drop-d', note: 'é' } });
    expect(parseMove(`#/demenagement/${base64url(JSON.stringify(sent))}`)).toEqual({ payload: sent, broken: false });
  });

  it('lien abîmé : signalé, rien de lu', () => {
    expect(parseMove('#/demenagement/eyJmb3JtYXQ')).toEqual({ payload: null, broken: true });
  });

  it('tout autre lien : rien', () => {
    expect(parseMove('')).toBeNull();
    expect(parseMove('#/partitions/abc')).toBeNull();
    expect(parseMove('#/demenagements')).toBeNull();
    expect(parseMove('#/demenagement/a/b')).toBeNull();
  });

  it('enveloppe du lien relue comme une sauvegarde sans fichier', () => {
    const backup = readEnvelope(envelope({ partitions: [], preferences: { bpm: 96, youtubeKey: 'secret' } }), new Map());
    expect(backup.items).toEqual([]);
    expect(backup.preferences).toEqual({ bpm: 96 });
    expect(backup.unreadable).toBe(0);
    expect(backup.appVersion).toBe('passeur');
  });

  it('fiche sans son fichier : comptée illisible, jamais ajoutée', () => {
    const entry = { id: 'sans-fichier', fileName: 'a.gp5', title: 'A', artist: '', format: 'gp3-5', size: 1, addedAt: 1, openedAt: 1, settings: {} };
    const backup = readEnvelope(envelope({ partitions: [entry], preferences: {} }), new Map());
    expect(backup.items).toEqual([]);
    expect(backup.unreadable).toBe(1);
  });

  it('enveloppe d’une autre app ou d’une version plus récente : refusée', () => {
    expect(() => readEnvelope(envelope({}, { app: 'ma-journee' }), new Map())).toThrow(/autre app/);
    expect(() => readEnvelope(envelope({}, { schemaVersion: 99 }), new Map())).toThrow(/plus récente/);
    expect(() => readEnvelope(null, new Map())).toThrow(/format commun/);
  });
});

describe('Thème', () => {
  it('« Système » suit le système ; un choix explicite l’emporte', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });
});
