import React, { useEffect, useMemo, useState } from 'react';
import { BatteryFull } from 'lucide-react';
import { BATTERY_MAKES, PHONE_BRANDS, productGridClass } from '../lib/catalogKind';
import { useCatalog } from '../context/CatalogContext';
import { ProductCard } from '../components/ProductCard';
import { LoadMoreList } from '../components/LoadMoreList';
import { DesktopSplit } from '../components/DesktopSplit';

export const BatteryPage: React.FC = () => {
  const { batteryProducts, filters } = useCatalog();
  const [phone, setPhone] = useState<string>('Semua');
  const [make, setMake] = useState<string>(() =>
    (BATTERY_MAKES as readonly string[]).includes(filters.brand) ? filters.brand : 'Semua'
  );

  useEffect(() => {
    if ((BATTERY_MAKES as readonly string[]).includes(filters.brand)) setMake(filters.brand);
  }, [filters.brand]);
  const query = filters.searchQuery.trim().toLowerCase();

  const shown = useMemo(() => {
    return batteryProducts.filter((product) => {
      if (make !== 'Semua' && product.brand !== make) return false;
      if (phone !== 'Semua' && product.subcategory !== phone) return false;
      if (!query) return true;
      const haystack = [
        product.name,
        product.sku,
        product.brand,
        product.subcategory,
        product.compatibility,
        product.specification,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [batteryProducts, make, phone, query]);

  return (
    <DesktopSplit
      sidebar={
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wide text-slate-400 px-2">Merek baterai</p>
            <button type="button" onClick={() => setMake('Semua')} className={`w-full text-left px-2 py-1.5 rounded-lg text-sm font-semibold ${make === 'Semua' ? 'bg-[#047857] text-white' : 'text-slate-700 hover:bg-slate-100'}`}>Semua merek</button>
            {BATTERY_MAKES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMake(item)}
                aria-label={item}
                className={`w-full h-11 px-2 rounded-lg bg-white flex items-center ${make === item ? 'ring-2 ring-emerald-600' : 'ring-1 ring-slate-200'}`}
              >
                <img src={`/baterai/logo-${item.toLowerCase()}.webp`} alt="" className="h-8 w-20 object-contain object-left" />
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wide text-slate-400 px-2">Merek HP</p>
            {['Semua', ...PHONE_BRANDS].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setPhone(item)}
                className={`w-full text-left px-2 py-1.5 rounded-lg text-sm ${
                  phone === item ? 'bg-[#0B1B3A] text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      }
    >
    <div className="space-y-3 pb-24 lg:pb-8">
      <div className="rounded-2xl bg-[#064E3B] text-white p-4">
        <p className="text-[11px] font-bold text-emerald-200 flex items-center gap-1">
          <BatteryFull className="w-3.5 h-3.5" /> Mode Baterai
        </p>
        <h1 className="text-lg font-black mt-0.5">Baterai HP OG, HX, dan LF</h1>
        <p className="text-xs text-emerald-100 mt-1">{batteryProducts.length} SKU · harga grosir di katalog, End User +30% ke Rp500</p>
      </div>

      <div className="flex gap-2 overflow-x-auto lg:hidden">
        <button type="button" onClick={() => setMake('Semua')} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-black ${make === 'Semua' ? 'bg-[#047857] text-white' : 'bg-white text-slate-700 border border-slate-200'}`}>Semua merek</button>
        {BATTERY_MAKES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setMake(item)}
            aria-label={item}
            className={`shrink-0 h-10 px-2 rounded-xl bg-white ${make === item ? 'ring-2 ring-emerald-600' : 'ring-1 ring-slate-200'}`}
          >
            <img src={`/baterai/logo-${item.toLowerCase()}.webp`} alt="" className="h-7 w-14 object-contain" />
          </button>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {['Semua', ...PHONE_BRANDS].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setPhone(item)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold ${
              phone === item ? 'bg-[#0B1B3A] text-white' : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <p className="text-xs font-semibold text-slate-600 px-0.5">
        Menampilkan <strong className="text-slate-900">{shown.length}</strong> baterai
      </p>

      {shown.length > 0 ? (
        <LoadMoreList
          items={shown}
          resetKey={`${query}|${phone}|${make}|${shown.length}`}
          className={productGridClass}
          getKey={(product) => product.id || product.sku}
          renderItem={(product) => <ProductCard product={product} variant="tile" />}
        />
      ) : (
        <p className="text-sm text-slate-500 bg-white rounded-2xl border border-slate-200 p-4">
          Tidak ada baterai untuk pencarian atau filter ini.
        </p>
      )}
    </div>
    </DesktopSplit>
  );
};
