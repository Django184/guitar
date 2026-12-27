/**
 * Réglages › Sauvegarde : export de la bibliothèque dans un fichier .zip, et import d'une sauvegarde
 * avec un résumé avant toute écriture. Rien n'est remplacé (voir scores/backup.ts).
 * Reçoit aussi l'arrivée depuis l'ancienne adresse (shell/demenagement.ts) : invitation à importer la
 * sauvegarde enregistrée là-bas, ou réglages seuls venus dans le lien.
 */
import {
  BackupError,
  EXPORTED_PREFS,
  PREF_LABELS,
  buildBackup,
  describePlan,
  planImport,
  readBackup,
  readEnvelope,
  type Backup,
  type ImportPlan,
} from '../scores/backup';
import { ScoreLibrary, requestPersistentStorage } from '../scores/library';
import { h } from '../ui/dom';
import type { MoveRequest } from './demenagement';
import { readPrefs, writePrefs } from './storage';

const NB = ' ';
const fr = (text: string): string => text.replace(/ ([:;!?»])/g, `${NB}$1`).replace(/« /g, `«${NB}`);

/** La bibliothèque a changé hors de l'écran Partitions (import d'une sauvegarde). */
export const LIBRARY_CHANGE = 'librarychange';

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: fileName, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  // Laisse au navigateur le temps de lire le fichier avant de libérer l'adresse.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const describe = (error: unknown): string =>
  error instanceof BackupError ? error.message : fr('La sauvegarde n’a pas pu être lue. Réessayez, ou choisissez un autre fichier.');

/** Arrivée depuis l'ancienne adresse, traitée par la rangée une fois construite (feuille Réglages ouverte). */
let moveHandler: ((move: MoveRequest) => void) | null = null;

export function receiveMove(move: MoveRequest): void {
  moveHandler?.(move);
}

const prefLabels = (preferences: Record<string, unknown>): string[] =>
  Object.keys(preferences).map((key) => PREF_LABELS[key as keyof typeof PREF_LABELS] ?? key);

export function backupRows(): HTMLElement {
  const exportBtn = h('button', { type: 'button', class: 'btn btn--small', 'data-testid': 'backup-export' }, 'Exporter');
  const importBtn = h('button', { type: 'button', class: 'btn btn--small', 'data-testid': 'backup-import' }, 'Importer');
  const input = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, 'data-testid': 'backup-file' });
  const status = h('p', { class: 'row__hint', role: 'status', 'data-testid': 'backup-status' });
  const confirm = h('button', { type: 'button', class: 'btn btn--small btn--primary', 'data-testid': 'backup-confirm' }, 'Importer');
  const cancel = h('button', { type: 'button', class: 'btn btn--small' }, 'Annuler');
  const confirmLine = h('div', { class: 'field-line', hidden: true }, confirm, cancel);
  let pending: ImportPlan | null = null;

  const setStatus = (text: string, alert = false): void => {
    status.setAttribute('role', alert ? 'alert' : 'status');
    status.textContent = text;
  };
  const busy = (on: boolean): void => {
    exportBtn.disabled = on;
    importBtn.disabled = on;
    confirm.disabled = on;
  };
  const reset = (): void => {
    pending = null;
    confirmLine.hidden = true;
  };
  /** Résumé montré avant d'écrire, et « Importer » pour confirmer. */
  const offer = (plan: ImportPlan, text: string): void => {
    pending = plan;
    setStatus(fr(text));
    confirmLine.hidden = false;
    busy(false); // un bouton désactivé ne prend pas le focus
    confirm.focus();
  };
  /** Ce que l'import ajouterait (bibliothèque lue seulement s'il y a des partitions à comparer). */
  const planFor = async (backup: Backup): Promise<ImportPlan> => {
    const existing = backup.items.length ? await (await ScoreLibrary.open()).list() : [];
    return planImport(backup, existing, readPrefs(EXPORTED_PREFS));
  };

  exportBtn.addEventListener('click', () => {
    void (async () => {
      reset();
      busy(true);
      setStatus('Préparation de la sauvegarde…');
      try {
        const library = await ScoreLibrary.open();
        const entries = await library.list();
        const { blob, fileName, count } = await buildBackup({
          entries,
          files: (id) => library.getFiles(id),
          preferences: readPrefs(EXPORTED_PREFS),
          appVersion: __APP_SEMVER__,
        });
        download(blob, fileName);
        setStatus(fr(`${count}${NB}partition${count > 1 ? 's' : ''} exportée${count > 1 ? 's' : ''} dans « ${fileName} ».`));
      } catch {
        setStatus(fr('L’export a échoué : la bibliothèque n’est pas disponible dans ce navigateur.'), true);
      } finally {
        busy(false);
      }
    })();
  });

  importBtn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void (async () => {
      reset();
      busy(true);
      setStatus('Lecture de la sauvegarde…');
      try {
        const backup = await readBackup(new Uint8Array(await file.arrayBuffer()));
        const next = await planFor(backup);
        if (!next.add.length && !Object.keys(next.preferences).length) {
          setStatus(fr(`${describePlan(next)} Rien à importer.`));
          return;
        }
        offer(next, describePlan(next));
      } catch (error) {
        setStatus(describe(error), true);
      } finally {
        busy(false);
      }
    })();
  });

  cancel.addEventListener('click', () => {
    reset();
    setStatus('Import annulé.');
  });

  confirm.addEventListener('click', () => {
    const plan = pending;
    if (!plan) return;
    void (async () => {
      busy(true);
      setStatus('Import en cours…');
      let added = 0;
      try {
        const library = await ScoreLibrary.open();
        for (const item of plan.add) {
          await library.add(item.entry, item.bytes, item.media);
          added += 1;
        }
        writePrefs(plan.preferences);
        if (added) void requestPersistentStorage();
        const prefs = prefLabels(plan.preferences);
        setStatus(
          fr(
            added || !prefs.length
              ? `Import terminé : ${added}${NB}partition${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}.`
              : `Import terminé : réglages repris (${prefs.join(', ')}).`,
          ),
        );
      } catch {
        setStatus(fr(`Import interrompu après ${added}${NB}partition${added > 1 ? 's' : ''} : plus de place ou stockage indisponible.`), true);
      } finally {
        reset();
        busy(false);
        document.dispatchEvent(new CustomEvent(LIBRARY_CHANGE));
      }
    })();
  });

  moveHandler = (move) => {
    reset();
    if (move.broken) {
      setStatus(fr('Le lien venu de l’ancienne adresse est incomplet : rien n’a été importé. Rouvrez l’ancienne adresse, ou importez une sauvegarde.'), true);
      return;
    }
    if (move.payload === null) {
      setStatus(fr('Importez ici la sauvegarde enregistrée à l’ancienne adresse : « Importer », puis le fichier « pratique-guitare-export-….zip » (dans Téléchargements).'));
      importBtn.focus();
      return;
    }
    void (async () => {
      busy(true);
      try {
        const next = await planFor(readEnvelope(move.payload, new Map()));
        const prefs = prefLabels(next.preferences);
        if (next.add.length || next.unreadable) offer(next, describePlan(next));
        else if (prefs.length) offer(next, `Réglages de l’ancienne adresse à reprendre : ${prefs.join(', ')}.`);
        else setStatus(fr('Les réglages de l’ancienne adresse sont déjà réglés ici : rien à importer.'));
      } catch (error) {
        setStatus(describe(error), true);
      } finally {
        busy(false);
      }
    })();
  };

  return h(
    'div',
    { class: 'row row--stacked', 'data-testid': 'backup' },
    h(
      'span',
      { class: 'row__text' },
      h('span', { class: 'row__label' }, 'Sauvegarde'),
      h(
        'span',
        { class: 'row__hint' },
        fr('Partitions, réglages, doigtés et enregistrements dans un fichier .zip, pour un autre appareil ou une nouvelle adresse. La clé YouTube n’en fait pas partie. L’import ne remplace rien.'),
      ),
    ),
    h('div', { class: 'field-line' }, exportBtn, importBtn, input),
    status,
    confirmLine,
  );
}
