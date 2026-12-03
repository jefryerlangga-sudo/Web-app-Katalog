/** Sales-partner links. The code sticks to the account; a later link does not replace it. */
export const OWNER_SALES_CODE = 'jefry';
export const SALES_STORAGE_KEY = 'partshop-sales-code';
export const SHARE_ORIGIN = 'https://portaltech-katalog.vercel.app';

export interface SalesRep {
  code: string;
  name: string;
  waNumber: string;
  active: boolean;
}

const CODE = /^[a-z0-9_-]{1,32}$/;

export function normalizeSalesCode(value: string): string {
  const code = String(value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return CODE.test(code) ? code : '';
}

/** 0812… becomes 62812…. Already-international numbers stay digits only. */
export function normalizeWaNumber(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits;
}

export function salesCodeFromLocation(path: string, search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const fromQuery = normalizeSalesCode(params.get('sales') || '');
  if (fromQuery) return fromQuery;
  const clean = path.replace(/\/+$/, '') || '/';
  const match = clean.match(/^\/s\/([A-Za-z0-9_-]{1,32})(?:\/|$)/);
  return match ? normalizeSalesCode(match[1]) : '';
}

export function shareLinks(code: string, origin = SHARE_ORIGIN): { home: string; grosir: string; eceran: string } {
  const base = `${origin.replace(/\/+$/, '')}/s/${normalizeSalesCode(code)}`;
  return { home: base, grosir: `${base}/grosir`, eceran: `${base}/eceran` };
}

export function defaultSalesReps(ownerWa: string): SalesRep[] {
  return [
    { code: 'jefry', name: 'Jefry Erlangga', waNumber: normalizeWaNumber(ownerWa), active: true },
    { code: 'ketut', name: 'Ketut Wilase', waNumber: '6281272448312', active: true },
  ];
}

export function knownSalesName(code: string, name = ''): string {
  const clean = name.trim();
  if (clean) return clean.slice(0, 80);
  if (code === 'ketut') return 'Ketut Wilase';
  if (code === 'jefry' || !code) return 'Jefry Erlangga';
  return code;
}

export function storedSalesCode(): string {
  if (typeof localStorage === 'undefined') return '';
  return normalizeSalesCode(localStorage.getItem(SALES_STORAGE_KEY) || '');
}

/** First sales link wins. A later visit does not replace a code already stored. */
export function rememberSalesCode(path: string, search: string): string {
  const incoming = salesCodeFromLocation(path, search);
  const current = storedSalesCode();
  if (incoming && !current && typeof localStorage !== 'undefined') {
    localStorage.setItem(SALES_STORAGE_KEY, incoming);
    return incoming;
  }
  return current;
}
