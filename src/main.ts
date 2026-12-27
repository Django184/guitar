import './socle.css';
import './styles.css';
import { Metronome } from './metronome/metronome';
import { createMetronomeView } from './metronome/metronomeView';
import { DEFAULT_BPM, METERS, type Meter } from './metronome/scheduler';
import { createScoresView } from './scores/scoresView';
import { parseMove } from './shell/demenagement';
import { arriveScreen, enterScreen, keyOf, onTabClick, setupNavigation } from './shell/navigation';
import { setupPwa } from './shell/pwa';
import { type RouteId, startRouter } from './shell/router';
import { isNumber, isOneOf, loadPref } from './shell/storage';
import { openMove, setupSettingsButton } from './shell/settings';
import { initTheme } from './shell/theme';
import type { View } from './shell/view';
import { createTunerView } from './tuner/tunerView';
import { byId } from './ui/dom';

const metronome = new Metronome(
  loadPref('bpm', DEFAULT_BPM, isNumber),
  loadPref<Meter>('meter', '4/4', isOneOf(METERS)),
);

const scores = createScoresView();

const views: Record<RouteId, View> = {
  // Le micro capterait les clics et la partition : on coupe tout avant d'accorder.
  accordeur: createTunerView({
    beforeStart: () => {
      metronome.stop();
      scores.pause();
    },
  }),
  metronome: createMetronomeView(metronome),
  partitions: scores,
};

const main = byId('main');
const title = byId('view-title');
const navItems = document.querySelectorAll<HTMLAnchorElement>('.nav__item');

for (const view of Object.values(views)) {
  view.element.hidden = true;
  main.append(view.element);
}

let current: View | null = null;

setupNavigation();

// Arrivée depuis l'ancienne adresse (passeur) : lien lu une fois, puis remplacé par la bibliothèque,
// où les partitions importées apparaîtront (un rechargement ne rejoue pas l'import).
const move = parseMove(location.hash);
if (move) history.replaceState(history.state, '', `${location.pathname}${location.search}#/partitions`);

startRouter(({ route, param }, initial) => {
  // Position de l'écran quitté, marque de l'entrée d'historique (retour au bon endroit : shell/navigation.ts).
  enterScreen(keyOf({ route, param }));
  const next = views[route];
  if (current === next) {
    next.update?.(param);
    arriveScreen();
    return;
  }
  current?.leave();
  if (current) current.element.hidden = true;

  next.element.hidden = false;
  next.enter(param);
  current = next;

  title.textContent = next.title;
  document.title = `${next.title} · Pratique Guitare`;
  navItems.forEach((item) => {
    if (item.dataset.route === route) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  // Lecteurs d'écran et clavier : le focus suit le changement d'écran (sauf s'il revient sur l'élément quitté).
  if (!arriveScreen() && !initial) title.focus({ preventScroll: true });
});

// Onglet de l'écran affiché : retour en haut ; onglet de l'écran d'où l'on vient : retour dans l'historique.
navItems.forEach((item) => {
  item.addEventListener('click', (event) => {
    const route = item.dataset.route;
    if (route === 'accordeur' || route === 'metronome' || route === 'partitions') onTabClick(event, route);
  });
});

// Retour au premier plan, ou tout nouveau toucher : relance l'audio si iOS l'a suspendu.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') metronome.resumeIfInterrupted();
});
document.addEventListener('pointerdown', () => metronome.resumeIfInterrupted(), { capture: true });

initTheme();
setupSettingsButton(byId<HTMLButtonElement>('settings-btn'));
setupPwa();
if (move) openMove(move);
