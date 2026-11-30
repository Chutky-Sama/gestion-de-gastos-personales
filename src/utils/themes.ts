import { AppThemeId } from '../../shared/types';

export interface ThemeDefinition {
  id: AppThemeId;
  name: string;
  subtitle: string;
  group: 'default' | 'classic' | 'popular';
  mode: 'dark' | 'light' | 'mixed';
  swatches: [string, string, string, string]; // [bg, surface, accent1, accent2]
}

export const APP_THEMES: ThemeDefinition[] = [
  {
    id: 'neon',
    name: 'Neon Kakeibo',
    subtitle: 'Predeterminado · Pizarra oscura suave con acentos neón',
    group: 'default',
    mode: 'dark',
    swatches: ['#0b0f19', '#111827', '#38bdf8', '#34d399'],
  },
  {
    id: 'classic-light',
    name: 'Clásico Claro',
    subtitle: 'Papel nítido · Ideal con mucha luz natural o de día',
    group: 'classic',
    mode: 'light',
    swatches: ['#f1f5f9', '#ffffff', '#0284c7', '#059669'],
  },
  {
    id: 'classic-dark',
    name: 'Clásico Oscuro',
    subtitle: 'Carbón mate · Gris grafito suave sin brillos neón',
    group: 'classic',
    mode: 'dark',
    swatches: ['#131416', '#1b1d20', '#6d96b8', '#5f9e7d'],
  },
  {
    id: 'executive-mix',
    name: 'Oscuro / Claro (Mixto)',
    subtitle: 'Ejecutivo · Menú lateral mate + área de trabajo clara',
    group: 'classic',
    mode: 'mixed',
    swatches: ['#0f172a', '#ffffff', '#0369a1', '#6d28d9'],
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    subtitle: 'Oscuro pastel mate · Descanso visual sin colores chillones',
    group: 'popular',
    mode: 'dark',
    swatches: ['#181825', '#1e1e2e', '#729fcf', '#9e84c9'],
  },
  {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    subtitle: 'Claro crema suave · Cálido sin encandilar la vista',
    group: 'popular',
    mode: 'light',
    swatches: ['#e6e9ef', '#eff1f5', '#2a7ab0', '#7952b3'],
  },
  {
    id: 'dracula',
    name: 'Dracula',
    subtitle: 'Púrpura nocturno mate · Tonos suaves y reposados',
    group: 'popular',
    mode: 'dark',
    swatches: ['#1d1e26', '#252732', '#6d9fb5', '#937ec2'],
  },
  {
    id: 'nord',
    name: 'Nord',
    subtitle: 'Ártico minimalista · Azul pizarra y salvia mate',
    group: 'popular',
    mode: 'dark',
    swatches: ['#242933', '#2e3440', '#76a3b5', '#83a372'],
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    subtitle: 'Azul noche japonés · Acentos mate sin reflejos',
    group: 'popular',
    mode: 'dark',
    swatches: ['#16161e', '#1b1c27', '#6796bd', '#917cc2'],
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    subtitle: 'Tierra cálido apagado · Ocre y oliva suaves',
    group: 'popular',
    mode: 'dark',
    swatches: ['#1d2021', '#262524', '#729688', '#c2933a'],
  },
];

const THEME_STORAGE_KEY = 'neon_kakeibo_theme_v1';

export function getThemeDefinition(themeId?: string | null): ThemeDefinition {
  const found = APP_THEMES.find((t) => t.id === themeId);
  return found || APP_THEMES[0];
}

export function getInitialStoredTheme(): AppThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && APP_THEMES.some((t) => t.id === raw)) {
      return raw as AppThemeId;
    }
  } catch {
    // ignore
  }
  return 'neon';
}

export function applyDocumentTheme(themeId?: string | null): ThemeDefinition {
  const def = getThemeDefinition(themeId);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', def.id);
    document.documentElement.setAttribute('data-theme-mode', def.mode);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, def.id);
  } catch {
    // ignore
  }
  return def;
}
