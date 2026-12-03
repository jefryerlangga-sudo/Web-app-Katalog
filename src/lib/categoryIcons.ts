/** Local category photos. Powerbank is the Olike P102 shot; audio is SKU PS-OLI-0591. */
const ICONS: Record<string, string> = {
  'Charger & Adapter': '/categories/charger.webp',
  'Kabel Data & Charging': '/categories/cable.webp',
  'Audio & TWS Earbuds': '/categories/audio.webp',
  'Powerbank & Baterai': '/categories/powerbank.webp',
  'Tempered Glass & Pelindung': '/categories/glass.webp',
  'Holder & Mount HP': '/categories/holder.webp',
  'Casing & Aksesoris Proteksi': '/categories/case.webp',
  'Memory & Flashdisk': '/categories/memory.webp',
  'Komputer & Gaming': '/categories/computer.webp',
  'Kipas/Fan': '/categories/fan.webp',
  'CCTV & Smart Home': '/categories/cctv.webp',
  'Smartwatch & Wearable': '/categories/watch.webp',
  'Konverter & OTG': '/categories/otg.webp',
  'Modem & Jaringan': '/categories/modem.webp',
  Lainnya: '/categories/other.webp',
};

export function categoryIcon(name: string): string {
  return ICONS[name] || ICONS.Lainnya;
}
