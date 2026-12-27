/**
 * Arrivée depuis l'ancienne adresse (https://django184.github.io/guitar/), dont le passeur vit dans le
 * site utilisateur (ECOSYSTEME.md §7.4, D-015) :
 *   #/demenagement            la sauvegarde .zip vient d'être enregistrée là-bas : Réglages › Sauvegarde
 *                             s'ouvre pour l'importer ;
 *   #/demenagement/<export>   réglages seuls, dans l'enveloppe commune encodée en base64url : résumé,
 *                             puis « Importer » ; rien n'est remplacé.
 * Le lien n'est lu qu'au démarrage, puis remplacé par la bibliothèque : un rechargement ne le rejoue pas.
 */
export interface MoveRequest {
  /** Enveloppe décodée (réglages seuls), ou null : sauvegarde .zip à choisir. */
  payload: unknown;
  /** Lien abîmé (coupé, mal encodé) : rien à importer. */
  broken: boolean;
}

const MOVE = /^#\/demenagement(?:\/([A-Za-z0-9_-]*))?$/;

function fromBase64url(text: string): string {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** « #/demenagement… » → demande d'import ; tout autre lien → null. */
export function parseMove(hash: string): MoveRequest | null {
  const match = MOVE.exec(hash);
  if (!match) return null;
  const encoded = match[1];
  if (!encoded) return { payload: null, broken: false };
  try {
    return { payload: JSON.parse(fromBase64url(encoded)) as unknown, broken: false };
  } catch {
    return { payload: null, broken: true };
  }
}
