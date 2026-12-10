import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CatalogContext } from '../context/CatalogContext';
import { Header } from '../components/Header';
import { BottomNav } from '../components/BottomNav';
import { SearchCatalogPage } from '../pages/SearchCatalogPage';
import { BatteryPage } from '../pages/BatteryPage';
import { HomePage } from '../pages/HomePage';
import { CategoriesPage } from '../pages/CategoriesPage';
import { PromoPage } from '../pages/PromoPage';
import { ExampleReportsPage } from '../pages/ReportsPage';
import { CustomerPointsPanel } from '../pages/CustomerPointsPanel';
import { CartPage } from '../pages/CartPage';
import { PromoAdmin } from '../pages/PromoAdmin';
import { LoyaltyCustomer } from '../pages/LoyaltyPanels';
import { catalogModeFromPath, type CatalogMode } from '../lib/catalogKind';
import { Product, ProductFilterState } from '../types/product';

const filters0: ProductFilterState = {
  searchQuery: '',
  category: 'All',
  brand: 'All',
  minPrice: null,
  maxPrice: null,
  stockStatus: 'All',
  isProductFocus: null,
  isBestSeller: null,
  promoOnly: false,
  positioning: 'All',
  compatibilityVehicle: '',
  sortBy: 'featured',
};

function sample(partial: Pick<Product, 'sku' | 'name' | 'brand' | 'compatibility'> & Partial<Product>): Product {
  return {
    category: 'Audio & TWS Earbuds',
    subcategory: 'Umum',
    imageUrl: '',
    specification: '',
    sellingPoint1: '',
    sellingPoint2: '',
    sellingPoint3: '',
    suggestedRetailPrice: 100000,
    stockStatus: 'In Stock',
    positioning: 'Good',
    targetCustomer: 'Konter',
    isProductFocus: false,
    isBestSeller: false,
    crossSellNotes: '',
    isActive: true,
    ...partial,
    id: partial.sku,
  };
}

const products: Product[] = [
  sample({ sku: 'PS-OLI-0591', name: 'Olike SV16 Speaker Bluetooth', brand: 'Olike', compatibility: 'HP Android', suggestedRetailPrice: 199000, isBestSeller: true, category: 'Audio & TWS Earbuds', imageUrl: '/categories/audio.webp' }),
  sample({ sku: 'SPK-BRAND', name: 'Kabel Data Anyam', brand: 'Ugreen', compatibility: 'Type-C', category: 'Kabel Data & Charging', imageUrl: '/categories/cable.webp' }),
  sample({ sku: 'HOLD-1', name: 'Holder Dashboard', brand: 'Baseus', compatibility: 'Speaker mini di mobil', category: 'Holder & Mount HP', imageUrl: '/categories/holder.webp' }),
  sample({ sku: 'ANK-1', name: 'Anker Nano Charger', brand: 'Anker', compatibility: 'Type-C', category: 'Charger & Adapter', imageUrl: '/categories/charger.webp' }),
  sample({ sku: 'SAN-1', name: 'SanDisk Ultra', brand: 'Sandisk', compatibility: 'HP', category: 'Memory & Flashdisk', imageUrl: '/categories/memory.webp' }),
  sample({ sku: 'LED-1', name: 'Advance LED Sensor Lighting P300E', brand: 'Advance', compatibility: 'Rumah', category: 'Lainnya', suggestedRetailPrice: 265000 }),
  sample({ sku: 'STB-1', name: 'Advance SET TOP BOX STP-A01 V.3 Black', brand: 'Advance', compatibility: 'TV', category: 'Lainnya', suggestedRetailPrice: 165000 }),
  sample({ sku: 'PS-BOG-0001', name: 'Baterai OG BL-49FX Infinix Smart 5/6/Hot 9', brand: 'OG', compatibility: 'Infinix Smart 5/6/Hot 9', category: 'Baterai', subcategory: 'Infinix', specification: 'BL-49FX', suggestedRetailPrice: 110000, imageUrl: '/baterai/og.webp' }),
  sample({ sku: 'PS-BHX-0001', name: 'Baterai HX BN-5V Vivo', brand: 'HX', compatibility: 'Vivo', category: 'Baterai', subcategory: 'Vivo', specification: 'BN-5V', suggestedRetailPrice: 90000, imageUrl: '/baterai/hx.webp' }),
  sample({ sku: 'PS-BLF-0001', name: 'Baterai LF iPhone 11', brand: 'LF', compatibility: 'iPhone 11', category: 'Baterai', subcategory: 'iPhone', specification: '-', suggestedRetailPrice: 180000, imageUrl: '/baterai/lf.webp' }),
  ...Array.from({ length: 8 }, (_, index) => sample({
    sku: `FILL-${index}`,
    name: `Produk pengisi ${index}`,
    brand: 'Umum',
    compatibility: 'HP',
    suggestedRetailPrice: 50000 + index,
  })),
];

function Harness() {
  const [filters, setFilters] = useState(filters0);
  const [currentTab, setCurrentTab] = useState('home');
  const [catalogMode, setCatalogModeState] = useState<CatalogMode>(() => catalogModeFromPath(window.location.pathname));
  const setCatalogMode = (mode: CatalogMode) => {
    setCatalogModeState(mode);
    setFilters((prev) => ({ ...prev, searchQuery: '' }));
    setCurrentTab('home');
    const path = mode === 'baterai' ? '/baterai' : '/';
    const search = window.location.search || '?contoh-cari=1';
    if (window.location.pathname !== path) window.history.pushState({}, '', `${path}${search}`);
  };
  const layar = new URLSearchParams(window.location.search).get('layar');
  const value = {
    products,
    activeProducts: products.filter((item) => item.category !== 'Baterai'),
    batteryProducts: products.filter((item) => item.category === 'Baterai'),
    catalogMode,
    setCatalogMode,
    usingPreviewCatalog: false,
    loading: false,
    error: null,
    viewMode: 'customer' as const,
    setViewMode: () => undefined,
    toggleViewMode: () => undefined,
    compareList: [],
    addToCompare: () => false,
    removeFromCompare: () => undefined,
    isInCompare: () => false,
    clearCompare: () => undefined,
    selectedProduct: null,
    setSelectedProduct: () => undefined,
    filters,
    setFilters,
    resetFilters: () => setFilters(filters0),
    user: { displayName: 'Toko', email: 'toko@example.com' },
    userProfile: { uid: 'toko', email: 'toko@example.com', displayName: 'Toko', role: 'grosir' as const, salesRepCode: 'ketut', createdAt: '', updatedAt: '' },
    authReady: true,
    isAdmin: true,
    gate: 'ready' as const,
    priceTier: 'grosir' as const,
    promo: { id: 'p', title: 'List Barang Promo', active: true, minPurchase: 0, brands: [], terms: [], items: [] },
    profileError: null,
    accountDirectory: [],
    pendingCount: 0,
    accountLabel: 'Master Admin',
    setAccountRole: async () => undefined,
    syncCatalog: async () => undefined,
    canvasserProfile: { name: 'Toko', email: '', role: 'admin' as const, territory: '', dailyTargetVisit: 0 },
    showAuthModal: false,
    setShowAuthModal: () => undefined,
    accountOpen: false,
    setAccountOpen: () => undefined,
    login: async () => undefined,
    loginEmail: async () => undefined,
    registerEmail: async () => undefined,
    logout: async () => undefined,
    seedData: async () => ({ seeded: 0, existing: 0 }),
    saveProductItem: async () => '',
    batchSaveProductItems: async () => 0,
    toggleActiveItem: async () => undefined,
    deleteProductItem: async () => undefined,
    currentTab,
    setCurrentTab,
    cart: layar === 'keranjang' ? [
      { productId: 'ANK-1', sku: 'ANK-1', name: 'Anker Nano Charger', brand: 'Anker', imageUrl: '/categories/charger.webp', unitPrice: 199000, quantity: 2 },
      { productId: 'PS-BHX-0001', sku: 'PS-BHX-0001', name: 'Baterai HX BN-5V Vivo', brand: 'HX', imageUrl: '/baterai/hx.webp', unitPrice: 90000, quantity: 3 },
    ] : [],
    cartCount: layar === 'keranjang' ? 5 : 0,
    cartTotal: layar === 'keranjang' ? 199000 * 2 + 90000 * 3 : 0,
    addToCart: () => undefined,
    updateCartQty: () => undefined,
    removeFromCart: () => undefined,
    clearCart: () => undefined,
    checkout: async () => ({ order: {} as never, whatsAppLink: null }),
  };

  return (
    <CatalogContext.Provider value={value as unknown as NonNullable<React.ComponentProps<typeof CatalogContext.Provider>['value']>}>
      <div className="min-h-screen bg-[#f5f5f5] text-slate-900">
        <Header />
        <main className="max-w-md lg:max-w-[1400px] mx-auto p-3 lg:px-6">
          {layar === 'keranjang' ? (
            <CartPage />
          ) : layar === 'poin' ? (
            <div className="bg-white rounded-3xl p-4"><LoyaltyCustomer preview={{ points: 24, level: 2, spend: 3_200_000, remainder: 40000 }} /></div>
          ) : layar === 'kategori' ? (
            <CategoriesPage />
          ) : layar === 'etalase-promo' ? (
            <PromoPage />
          ) : layar === 'poin-admin' ? (
            <CustomerPointsPanel customers={[
              { uid: 'toko', email: 'toko@example.com', displayName: 'Toko Maju', role: 'grosir', salesRepCode: 'ketut', createdAt: '', updatedAt: '' },
              { uid: 'end', email: 'end@example.com', displayName: 'Pelanggan Eceran', role: 'end_user', salesRepCode: 'jefry', createdAt: '', updatedAt: '' },
            ]} />
          ) : layar === 'promo' ? (
            <PromoAdmin />
          ) : layar === 'laporan' ? (
            <ExampleReportsPage />
          ) : catalogMode === 'baterai' ? (
            <BatteryPage />
          ) : currentTab === 'search' ? (
            <SearchCatalogPage />
          ) : (
            <HomePage />
          )}
        </main>
        <BottomNav />
      </div>
    </CatalogContext.Provider>
  );
}

export function renderSearchHarness() {
  createRoot(document.getElementById('root')!).render(<Harness />);
}
