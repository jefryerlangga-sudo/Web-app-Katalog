import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from './config';

export type BannerTier = 'grosir' | 'end_user';

export interface PromoBanner {
  id: string;
  url: string;
  path: string;
  tier: BannerTier;
}

const DOC = doc(db, 'promoBanners', 'live');
const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_BANNERS = 12;

export function parseBannerTier(value: unknown): BannerTier {
  return value === 'end_user' ? 'end_user' : 'grosir';
}

export function parseBanners(data: Record<string, unknown> | undefined): PromoBanner[] {
  const items = Array.isArray(data?.items) ? data.items : [];
  return items
    .map((item) => {
      const row = item as Partial<PromoBanner>;
      const id = String(row.id || '').trim();
      const url = String(row.url || '').trim();
      const path = String(row.path || '').trim();
      if (!id || !url) return null;
      return { id, url, path, tier: parseBannerTier(row.tier) };
    })
    .filter((item): item is PromoBanner => item != null)
    .slice(0, MAX_TOTAL_BANNERS);
}

export function filterBannersByTier(
  banners: PromoBanner[],
  tier: BannerTier | null | undefined
): PromoBanner[] {
  if (!tier) return [];
  return banners.filter((banner) => parseBannerTier(banner.tier) === tier);
}

export function replaceTierBanners(
  allBanners: PromoBanner[],
  tier: BannerTier,
  nextTierBanners: PromoBanner[]
): PromoBanner[] {
  const normalizedNext = nextTierBanners.map((banner) => ({
    ...banner,
    tier,
  }));
  const otherBanners = allBanners.filter((banner) => parseBannerTier(banner.tier) !== tier);
  const combined =
    tier === 'grosir'
      ? [...normalizedNext, ...otherBanners]
      : [...otherBanners, ...normalizedNext];
  return combined.slice(0, MAX_TOTAL_BANNERS);
}

export function subscribeBanners(
  onData: (banners: PromoBanner[]) => void,
  onError: () => void
): () => void {
  return onSnapshot(DOC, (snap) => onData(parseBanners(snap.data() as Record<string, unknown> | undefined)), onError);
}

export async function saveBanners(items: PromoBanner[]): Promise<void> {
  await setDoc(DOC, {
    items: items.slice(0, MAX_TOTAL_BANNERS).map((item) => ({
      id: item.id,
      url: item.url,
      path: item.path,
      tier: parseBannerTier(item.tier),
    })),
  });
}

async function postBanner(body: unknown): Promise<Record<string, unknown>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Masuk sebagai admin diperlukan');
  const response = await fetch('/api/banners', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Gambar promo gagal disimpan');
  return payload as Record<string, unknown>;
}

export async function uploadBanner(file: File, tier: BannerTier = 'grosir'): Promise<PromoBanner> {
  if (!file.type.startsWith('image/')) throw new Error('Hanya gambar JPG, PNG, WEBP, atau GIF');
  if (file.size < 1 || file.size > MAX_BYTES) throw new Error('Gambar maksimal 5 MB');
  const prepared = await postBanner({
    action: 'prepare',
    contentType: file.type,
    byteSize: file.size,
  });
  const pathname = String(prepared.pathname || '');
  const clientToken = String(prepared.clientToken || '');
  const contentType = String(prepared.contentType || file.type);
  if (!pathname || !clientToken) throw new Error('Gambar promo gagal disiapkan');
  const { put } = await import('@vercel/blob/client');
  try {
    await put(pathname, file, { access: 'public', token: clientToken, contentType });
    const confirmed = await postBanner({ action: 'confirm', pathname });
    const url = String(confirmed.url || '');
    const path = String(confirmed.pathname || pathname);
    if (!url) throw new Error('Gambar promo gagal disimpan');
    return { id: path.split('/').pop()?.replace(/\.[^.]+$/, '') || path, url, path, tier: parseBannerTier(tier) };
  } catch (error) {
    await postBanner({ action: 'delete', pathname }).catch(() => undefined);
    throw error instanceof Error ? error : new Error('Gambar promo gagal disimpan');
  }
}

export async function deleteBannerFile(path: string): Promise<void> {
  if (!path.startsWith('promo-banners/')) return;
  await postBanner({ action: 'delete', pathname: path });
}
