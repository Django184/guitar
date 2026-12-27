// Contrôle d'accessibilité automatique de base — version 1 (2026-12-27), ECOSYSTEME.md §8.1, chantier C.
// Copié tel quel dans chaque app (copies à garder d'accord, comme socle.css) ; le parcours Playwright
// évalue ce fichier dans la page et reçoit la liste des problèmes de l'écran affiché (vide : rien à
// signaler) : en Python, page.evaluate(texte) ; en Node, page.evaluate(`(${texte})()`) (une chaîne n'y est
// jamais appelée comme une fonction). Modèle : accessibilite() de test/e2e_pwa.py de Recoupe 0.16.0.
// Ce qui est vérifié (WCAG 2.2) : langue de la page en français (3.1.1) ; nom accessible de chaque
// contrôle visible, et rôle de tout élément rendu focalisable par tabindex (4.1.2) ; cible de 24 px au moins (2.5.8 : un lien dans le texte en est exempté,
// le libellé d'une case ou d'un bouton radio compte avec elle, et une cible plus petite passe si un cercle
// de 24 px centré sur elle ne touche aucune autre cible, exception d'espacement) ; alt des images (1.1.1) ; identifiants
// uniques (relations ARIA). Il ne remplace pas l'audit au clavier et au lecteur d'écran.
() => {
  const pb = [];
  const court = (e) => e.outerHTML.replace(/\s+/g, ' ').slice(0, 100);
  const masque = (e) => e.closest('[hidden], [inert], [aria-hidden="true"], details:not([open]) > :not(summary)');
  const visible = (e) => {
    if (masque(e)) return false;
    const r = e.getBoundingClientRect();
    const st = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden';
  };
  const texteDe = (id) => (document.getElementById(id)?.textContent || '').trim();
  const aUnNom = (e) => {
    if ((e.getAttribute('aria-label') || '').trim()) return true;
    const lb = e.getAttribute('aria-labelledby');
    if (lb && lb.split(/\s+/).some(texteDe)) return true;
    if ((e.getAttribute('title') || '').trim()) return true;
    if (e.matches('input, select, textarea')) {
      if (e.labels && [...e.labels].some((l) => l.textContent.trim())) return true;
      return e.matches('input[type=submit], input[type=button], input[type=reset]') && !!(e.value || '').trim();
    }
    if ((e.textContent || '').trim()) return true;
    return [...e.querySelectorAll('img[alt]')].some((i) => i.alt.trim());
  };
  const CIBLES = 'button, summary, [role=button], [role=tab], [role=switch], [role=radio], [role=checkbox], ' +
    '[role=menuitem], input[type=checkbox], input[type=radio], input[type=range], input[type=color], select, a[href]';
  const CONTROLES = CIBLES + ', input:not([type=hidden]), textarea';

  if (!/^fr(-[A-Z]{2})?$/.test(document.documentElement.lang)) pb.push(`langue de la page : « ${document.documentElement.lang} »`);
  // Fenêtre modale ouverte (<dialog> par showModal) : le reste de la page est inerte, seule elle compte.
  const racine = document.querySelector('dialog:modal') || document;
  const cibles = [];
  for (const e of racine.querySelectorAll(CONTROLES)) {
    if (!visible(e)) continue;
    if (!aUnNom(e)) pb.push(`sans nom accessible : ${court(e)}`);
    if (!e.matches(CIBLES)) continue;
    // Lien dans une phrase : exception « en ligne » de 2.5.8.
    if (e.matches('a[href]') && getComputedStyle(e).display === 'inline') continue;
    // Case ou bouton radio : son libellé fait partie de la cible (équivalent).
    const zone = e.matches('input[type=checkbox], input[type=radio]') && e.labels && e.labels[0] ? e.labels[0] : e;
    cibles.push({ e, zone, r: zone.getBoundingClientRect() });
  }
  const petite = (c) => c.r.width < 24 || c.r.height < 24;
  const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const versRect = ([x, y], r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  for (const c of cibles.filter(petite)) {
    const [x, y] = centre(c.r);
    const touche = cibles.some((o) => o !== c && !c.zone.contains(o.zone) && !o.zone.contains(c.zone) &&
      (petite(o) ? Math.hypot(x - centre(o.r)[0], y - centre(o.r)[1]) < 24 : versRect([x, y], o.r) < 12));
    if (touche) pb.push(`cible de ${Math.round(c.r.width)} × ${Math.round(c.r.height)} px trop près d'une autre : ${court(c.e)}`);
  }
  // Élément rendu focalisable (tabindex ≥ 0) qui n'est pas un contrôle natif : il lui faut un rôle (button, region…).
  const NATIFS = 'a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]';
  for (const e of racine.querySelectorAll('[tabindex]')) {
    if (e.tabIndex < 0 || e.matches(NATIFS) || !visible(e)) continue;
    if (!(e.getAttribute('role') || '').trim()) pb.push(`focalisable sans rôle : ${court(e)}`);
    else if (!aUnNom(e)) pb.push(`sans nom accessible : ${court(e)}`);
  }
  for (const i of document.querySelectorAll('img')) if (!i.hasAttribute('alt')) pb.push(`image sans alt : ${court(i)}`);
  for (const e of racine.querySelectorAll('[role=img]')) if (visible(e) && !aUnNom(e)) pb.push(`image sans nom : ${court(e)}`);
  const ids = new Map();
  for (const e of document.querySelectorAll('[id]')) ids.set(e.id, (ids.get(e.id) || 0) + 1);
  for (const [id, n] of ids) if (n > 1) pb.push(`identifiant en double (${n}) : ${id}`);
  return [...new Set(pb)];
}
