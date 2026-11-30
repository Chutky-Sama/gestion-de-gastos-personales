export interface HogarCategoryDef {
  id: string;
  name: string;
  iconKey: string;
  color: string;
  isCustom?: boolean;
}

/**
 * Catálogo de categorías para Gastos del Hogar estructurado tomando como referencia
 * directa la cuadrícula visual de "Mis Gastos" (Money Manager · com.freeman.moneymanager),
 * más servicios esenciales del hogar.
 */
export const DEFAULT_HOGAR_CATEGORIES: HogarCategoryDef[] = [
  { id: 'compras', name: 'Compras', iconKey: 'ShoppingCart', color: 'var(--neon-cyan)' },
  { id: 'alimentos', name: 'Alimentos', iconKey: 'Utensils', color: 'var(--neon-emerald)' },
  { id: 'telefono', name: 'Teléfono', iconKey: 'Smartphone', color: 'var(--neon-cyan)' },
  { id: 'entretenimiento', name: 'Entretenimiento', iconKey: 'Gamepad2', color: 'var(--neon-violet)' },
  { id: 'educacion', name: 'Educación', iconKey: 'GraduationCap', color: 'var(--neon-violet)' },
  { id: 'belleza', name: 'Belleza', iconKey: 'Scissors', color: 'var(--neon-magenta)' },
  { id: 'deportes', name: 'Deportes', iconKey: 'Dumbbell', color: 'var(--neon-emerald)' },
  { id: 'social', name: 'Social', iconKey: 'Users', color: 'var(--neon-cyan)' },
  { id: 'transporte', name: 'Transporte', iconKey: 'Bus', color: 'var(--neon-amber)' },
  { id: 'ropa', name: 'Ropa', iconKey: 'Shirt', color: 'var(--neon-violet)' },
  { id: 'auto', name: 'Auto', iconKey: 'Car', color: 'var(--neon-orange)' },
  { id: 'bebidas', name: 'Bebidas', iconKey: 'Wine', color: 'var(--neon-magenta)' },
  { id: 'cigarrillos', name: 'Cigarrillos', iconKey: 'Flame', color: 'var(--text-secondary)' },
  { id: 'electronica', name: 'Electrónica', iconKey: 'Monitor', color: 'var(--neon-cyan)' },
  { id: 'viajes', name: 'Viajes', iconKey: 'Plane', color: 'var(--neon-cyan)' },
  { id: 'salud', name: 'Salud', iconKey: 'HeartPulse', color: 'var(--neon-magenta)' },
  { id: 'mascotas', name: 'Mascotas', iconKey: 'PawPrint', color: 'var(--neon-amber)' },
  { id: 'reparaciones', name: 'Reparaciones', iconKey: 'Wrench', color: 'var(--neon-orange)' },
  { id: 'vivienda', name: 'Vivienda', iconKey: 'Home', color: 'var(--neon-cyan)' },
  { id: 'hogar_muebles', name: 'Hogar', iconKey: 'Armchair', color: 'var(--neon-emerald)' },
  { id: 'regalos', name: 'Regalos', iconKey: 'Gift', color: 'var(--neon-magenta)' },
  { id: 'donaciones', name: 'Donaciones', iconKey: 'HeartHandshake', color: 'var(--neon-magenta)' },
  { id: 'loteria', name: 'Lotería', iconKey: 'Dices', color: 'var(--neon-violet)' },
  { id: 'snacks', name: 'Snacks', iconKey: 'Cookie', color: 'var(--neon-amber)' },
  { id: 'hijos', name: 'Hijos', iconKey: 'Baby', color: 'var(--neon-cyan)' },
  { id: 'verduras', name: 'Verduras', iconKey: 'Carrot', color: 'var(--neon-emerald)' },
  { id: 'frutas', name: 'Frutas', iconKey: 'Cherry', color: 'var(--neon-magenta)' },
  { id: 'electricidad', name: 'Electricidad', iconKey: 'Zap', color: 'var(--neon-amber)' },
  { id: 'internet', name: 'Internet / Datos', iconKey: 'Wifi', color: 'var(--neon-cyan)' },
  { id: 'agua_gas', name: 'Agua y Gas', iconKey: 'Droplets', color: 'var(--neon-cyan)' },
];

export function getAllHogarCategories(
  custom: HogarCategoryDef[] = []
): HogarCategoryDef[] {
  return [...DEFAULT_HOGAR_CATEGORIES, ...custom];
}

export function findHogarCategory(
  id: string | undefined,
  custom: HogarCategoryDef[] = []
): HogarCategoryDef | undefined {
  if (!id) return undefined;
  return getAllHogarCategories(custom).find((c) => c.id === id);
}
