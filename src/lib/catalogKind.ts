import { Product } from '../types/product';

export const BATTERY_CATEGORY = 'Baterai';

export type CatalogMode = 'aksesoris' | 'baterai';

export const PHONE_BRANDS = [
  'iPhone',
  'Samsung',
  'Infinix',
  'Oppo',
  'Vivo',
  'Xiaomi/Redmi/Poco',
  'Realme',
  'Asus',
  'Itel',
  'Tecno',
  'Lainnya',
] as const;

export const BATTERY_MAKES = ['OG', 'HX', 'LF'] as const;

export function isBatteryProduct(product: Pick<Product, 'category'>): boolean {
  return product.category === BATTERY_CATEGORY;
}

/** Two columns on phones. Four from lg, five from xl. Mobile classes stay first. */
export const productGridClass = 'grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3 xl:grid-cols-5';

export function catalogModeFromPath(path: string): CatalogMode {
  const clean = path.replace(/\/+$/, '') || '/';
  if (clean === '/baterai' || clean.endsWith('/baterai')) return 'baterai';
  return 'aksesoris';
}

/** Signup links. Prices still follow the approved role, not this hint. */
export function requestedTierFromPath(path: string): 'grosir' | 'end_user' | '' {
  const clean = path.replace(/\/+$/, '') || '/';
  if (clean === '/grosir' || clean.endsWith('/grosir')) return 'grosir';
  if (clean === '/eceran' || clean.endsWith('/eceran')) return 'end_user';
  return '';
}
