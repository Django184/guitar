import { isOneOf, loadPref, onPrefChange, savePref } from './storage';

export type Theme = 'dark' | 'light';

/**
 * Choix de l'utilisateur : un thème, ou celui du système (par défaut depuis 1.4.0, ECOSYSTEME.md §3.3).
 * Mémorisé par appareil (« pg.theme ») ; le thème est aussi posé avant le premier rendu par le petit
 * script de index.html, qui suit la même règle.
 */
export type ThemeChoice = Theme | 'system';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'dark', 'light'];

const THEME_COLORS: Record<Theme, string> = {
  dark: '#1a1311',
  light: '#eceee9',
};

const LIGHT_QUERY = '(prefers-color-scheme: light)';

const systemIsLight = (): boolean => typeof matchMedia === 'function' && matchMedia(LIGHT_QUERY).matches;

/** Thème affiché pour un choix ; « system » : clair seulement si le système le demande, sombre sinon. */
export function resolveTheme(choice: ThemeChoice, light = systemIsLight()): Theme {
  return choice === 'system' ? (light ? 'light' : 'dark') : choice;
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Choix mémorisé (« system » s'il n'y en a pas, ou s'il est illisible). */
export function themeChoice(): ThemeChoice {
  return loadPref<ThemeChoice>('theme', 'system', isOneOf(THEME_CHOICES));
}

/** Affiche un thème et prévient les écrans qui dessinent eux-mêmes (partition) via « themechange ». */
function show(theme: Theme): void {
  const changed = document.documentElement.dataset.theme !== theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  if (changed) document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
}

/** Choix fait dans Réglages : mémorisé, puis appliqué. */
export function chooseTheme(choice: ThemeChoice): void {
  savePref('theme', choice);
  show(resolveTheme(choice));
}

/** Au démarrage : thème du choix mémorisé ; ensuite, il suit le système et un réglage importé. */
export function initTheme(): void {
  show(resolveTheme(themeChoice()));
  if (typeof matchMedia === 'function') {
    matchMedia(LIGHT_QUERY).addEventListener('change', () => {
      if (themeChoice() === 'system') show(resolveTheme('system'));
    });
  }
  onPrefChange('theme', () => show(resolveTheme(themeChoice())));
}
