import React, { useMemo } from 'react';
import { listStorefrontCategories } from '../config/app';
import { useCatalog } from '../context/CatalogContext';
import { categoryIcon } from '../lib/categoryIcons';
import { BATTERY_MAKES } from '../lib/catalogKind';
import type { Product } from '../types/product';

const POPULAR_BRANDS: Array<{ name: string; logo?: string; battery?: boolean }> = [
  { name: 'Olike' },
  { name: 'Ugreen' },
  { name: 'Anker' },
  { name: 'Foomee' },
  { name: 'Mee+' },
  { name: 'Baseus' },
  { name: 'Rexi' },
  { name: 'Mcdodo' },
  { name: 'Sandisk' },
  { name: 'OG', logo: '/baterai/logo-og.webp', battery: true },
  { name: 'LF', logo: '/baterai/logo-lf.webp', battery: true },
  { name: 'HX', logo: '/baterai/logo-hx.webp', battery: true },
];

function sameBrand(product: Product, name: string): boolean {
  return product.brand.trim().toLowerCase() === name.trim().toLowerCase();
}

function firstPhoto(products: Product[], category?: string, brand?: string): string {
  const match = products.find((product) => {
    if (!product.imageUrl) return false;
    if (category && product.category !== category) return false;
    if (brand && !sameBrand(product, brand)) return false;
    return true;
  });
  if (match?.imageUrl) return match.imageUrl;
  if (category) return categoryIcon(category);
  return '/placeholder-product.svg';
}

export const CategoriesPage: React.FC = () => {
  const { activeProducts, batteryProducts, setFilters, setCurrentTab, setCatalogMode } = useCatalog();
  const products = useMemo(() => [...activeProducts, ...batteryProducts], [activeProducts, batteryProducts]);
  const categories = listStorefrontCategories(activeProducts.map((product) => product.category));

  const openCategory = (name: string) => {
    setFilters((prev) => ({
      ...prev,
      category: name,
      brand: 'All',
      searchQuery: '',
      compatibilityVehicle: '',
    }));
    setCurrentTab('search');
  };

  const openBrand = (name: string, battery = false) => {
    setFilters((prev) => ({
      ...prev,
      brand: name,
      category: 'All',
      searchQuery: '',
      compatibilityVehicle: '',
    }));
    if (battery || (BATTERY_MAKES as readonly string[]).includes(name)) {
      setCatalogMode('baterai');
      return;
    }
    setCurrentTab('search');
  };

  return (
    <div className="space-y-5 pb-24">
      <div>
        <h1 className="text-lg font-black text-slate-900 tracking-tight">Kategori</h1>
        <p className="text-xs text-slate-500 mt-0.5">Pilih kategori atau brand untuk melihat produknya</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {categories.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => openCategory(name)}
            className="bg-white rounded-xl overflow-hidden border border-slate-200 text-left"
          >
            <img src={firstPhoto(products, name)} alt="" className="aspect-square w-full object-cover bg-slate-100" />
            <p className="bg-white text-[10px] font-black uppercase tracking-wide text-slate-900 text-center px-1 py-2 leading-tight">
              {name}
            </p>
          </button>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-black text-slate-900">Brand Populer</h2>
        <div className="grid grid-cols-2 gap-2">
          {POPULAR_BRANDS.map((brand) => (
            <button
              key={brand.name}
              type="button"
              onClick={() => openBrand(brand.name, brand.battery)}
              className="flex items-center justify-between gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-2 min-h-[64px]"
            >
              {brand.logo ? (
                <img src={brand.logo} alt={brand.name} className="h-8 max-w-[72px] object-contain object-left" />
              ) : (
                <span className="text-xs font-black text-slate-900 uppercase tracking-wide">{brand.name}</span>
              )}
              <img
                src={firstPhoto(products, undefined, brand.name)}
                alt=""
                className="w-11 h-11 rounded-full object-cover bg-slate-100 border border-slate-200 shrink-0"
              />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
