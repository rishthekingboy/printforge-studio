'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Bike,
  Calculator,
  Cpu,
  Hash,
  Sparkles,
  Stamp,
  Tag,
} from 'lucide-react';
import { calculatePricing } from '@/lib/pricing-engine';
import type { Division, Product } from '@/lib/types';

interface GalleryItem {
  id: string;
  title: string;
  client_type: string;
  specs_summary: string;
  material: string;
  dimensions: string;
  swatch_primary: string;
  swatch_accent: string;
  division?: { slug: string; name: string; accent_color: string };
}

interface HomeClientProps {
  divisions: Division[];
  products: Product[];
  gallery: GalleryItem[];
}

const DIVISION_ICONS: Record<string, React.ReactNode> = {
  'labels-stickers': <Tag className="w-5 h-5" />,
  'race-event-numbers': <Hash className="w-5 h-5" />,
  'mtb-boards': <Bike className="w-5 h-5" />,
  stamps: <Stamp className="w-5 h-5" />,
  trophies: <Award className="w-5 h-5" />,
  'laser-cut-work': <Cpu className="w-5 h-5" />,
};

export default function HomeClient({
  divisions,
  products,
  gallery,
}: HomeClientProps) {
  const [calcProductId, setCalcProductId] = useState<string>(products[0]?.id ?? '');
  const selectedProduct = useMemo(
    () => products.find((p) => p.id === calcProductId) ?? products[0],
    [products, calcProductId]
  );

  const [widthMm, setWidthMm] = useState<number>(selectedProduct?.default_width_mm ?? 100);
  const [heightMm, setHeightMm] = useState<number>(selectedProduct?.default_height_mm ?? 70);
  const [widthStr, setWidthStr] = useState<string>(
    String(selectedProduct?.default_width_mm ?? 100)
  );
  const [heightStr, setHeightStr] = useState<string>(
    String(selectedProduct?.default_height_mm ?? 70)
  );
  const [materialId, setMaterialId] = useState<string>(
    selectedProduct?.materials_json[0]?.id ?? ''
  );
  const [finishId, setFinishId] = useState<string>(
    selectedProduct?.finishes_json[0]?.id ?? ''
  );
  const [quantity, setQuantity] = useState<number>(250);
  const [qtyStr, setQtyStr] = useState<string>('250');
  const [galleryFilter, setGalleryFilter] = useState<string>('all');

  const handleProductChange = (newId: string) => {
    setCalcProductId(newId);
    const prod = products.find((p) => p.id === newId);
    if (prod) {
      setWidthMm(prod.default_width_mm);
      setHeightMm(prod.default_height_mm);
      setWidthStr(String(prod.default_width_mm));
      setHeightStr(String(prod.default_height_mm));
      setMaterialId(prod.materials_json[0]?.id ?? '');
      setFinishId(prod.finishes_json[0]?.id ?? '');
    }
  };

  const commitDimension = (axis: 'w' | 'h', raw: string) => {
    if (!selectedProduct) return;
    const min = axis === 'w' ? selectedProduct.min_width_mm : selectedProduct.min_height_mm;
    const max = axis === 'w' ? selectedProduct.max_width_mm : selectedProduct.max_height_mm;
    const num = Number(raw);
    const clamped = Number.isFinite(num) && raw.trim() !== '' ? Math.max(min, Math.min(max, Math.round(num))) : min;
    if (axis === 'w') {
      setWidthMm(clamped);
      setWidthStr(String(clamped));
    } else {
      setHeightMm(clamped);
      setHeightStr(String(clamped));
    }
  };

  const commitQuantity = (raw: string) => {
    const num = Number(raw);
    const clamped =
      Number.isFinite(num) && raw.trim() !== ''
        ? Math.max(1, Math.min(100000, Math.round(num)))
        : 1;
    setQuantity(clamped);
    setQtyStr(String(clamped));
  };

  const pricing = useMemo(() => {
    if (!selectedProduct) return null;
    return calculatePricing(selectedProduct, {
      widthMm,
      heightMm,
      materialId,
      finishId,
      quantity,
    });
  }, [selectedProduct, widthMm, heightMm, materialId, finishId, quantity]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'all') return gallery;
    return gallery.filter((g) => g.division?.slug === galleryFilter);
  }, [gallery, galleryFilter]);

  return (
    <div>
      {/* Hero Banner */}
      <section className="bg-industrial-grid border-b border-stone-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-900 text-stone-50 font-mono text-xs tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-copper-500" />
              SIX DIVISIONS · ONE OWNED PRODUCTION PLATFORM
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-stone-900 leading-[1.08]">
              Configure, proof &amp; ship custom print without the guesswork.
            </h1>
            <p className="text-base sm:text-lg text-stone-800/80 max-w-2xl leading-relaxed">
              Parameter-driven sizing, constrained in-browser artwork design,
              server-side CSV variable-data merge, and automated 300–600 DPI
              production files—all unlocked the moment your proof is approved.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#divisions"
                className="px-5 py-3 rounded bg-copper-500 text-white font-semibold hover:bg-copper-600 transition-colors inline-flex items-center gap-2"
              >
                Explore 6 Print Divisions
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#calculator"
                className="px-5 py-3 rounded border border-stone-900 bg-white font-semibold hover:bg-stone-200/60 transition-colors"
              >
                Instant Price Calculator
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-4 rounded-lg bg-white border border-stone-300 shadow-sm">
              <div className="text-stone-800/60 uppercase mb-1">Catalog Logic</div>
              <div className="font-display text-lg font-bold text-stone-900">
                Dynamic Sizing
              </div>
              <div className="text-stone-800/70 mt-1">
                Zero SKU bloat; any W×H inside press limits
              </div>
            </div>
            <div className="p-4 rounded-lg bg-white border border-stone-300 shadow-sm">
              <div className="text-stone-800/60 uppercase mb-1">Print Engine</div>
              <div className="font-display text-lg font-bold text-stone-900">
                Server PDF + CSV
              </div>
              <div className="text-stone-800/70 mt-1">
                Automated bleed, crop marks &amp; shrink-to-fit
              </div>
            </div>
            <div className="p-4 rounded-lg bg-white border border-stone-300 shadow-sm">
              <div className="text-stone-800/60 uppercase mb-1">Quality Gate</div>
              <div className="font-display text-lg font-bold text-stone-900">
                Versioned Proofs
              </div>
              <div className="text-stone-800/70 mt-1">
                v1/v2 audit trail &amp; approval lock
              </div>
            </div>
            <div className="p-4 rounded-lg bg-white border border-stone-300 shadow-sm">
              <div className="text-stone-800/60 uppercase mb-1">Accounting</div>
              <div className="font-display text-lg font-bold text-stone-900">
                Xero-Ready
              </div>
              <div className="text-stone-800/70 mt-1">
                VAT-inclusive checkout &amp; structured export
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Surface 1: Equal-Weight 6-Division Product Hub */}
      <section id="divisions" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-copper-600">
              § 01 · Product Hub
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Six Print Divisions
            </h2>
          </div>
          <p className="text-sm text-stone-800/70">
            Select any division to configure dimensions, design artwork, and get an instant price.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {divisions.map((div) => {
            const product = products.find((p) => p.division_id === div.id);
            return (
              <Link
                key={div.id}
                href={product ? `/configure/${product.slug}` : '#calculator'}
                className="group p-5 rounded-lg bg-white border border-stone-300 hover:border-stone-900 hover:-translate-y-0.5 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className="w-10 h-10 rounded flex items-center justify-center text-white"
                      style={{ backgroundColor: div.accent_color }}
                    >
                      {DIVISION_ICONS[div.slug] ?? <Tag className="w-5 h-5" />}
                    </span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-stone-100 border border-stone-300 text-stone-800">
                      {div.default_dpi} DPI · {div.default_bleed_mm}mm bleed
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold group-hover:text-copper-600 transition-colors">
                    {div.name}
                  </h3>
                  <p className="text-xs font-medium text-stone-800/70 mt-0.5">
                    {div.tagline}
                  </p>
                  <p className="text-sm text-stone-800/80 mt-2.5 leading-relaxed">
                    {div.description}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-stone-200 flex items-center justify-between text-xs font-semibold text-copper-600">
                  <span>
                    {product
                      ? `${product.min_width_mm}–${product.max_width_mm}mm dynamic`
                      : 'Configure'}
                  </span>
                  <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Configure &amp; Design <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Surface 2: Live Instant-Price Calculator */}
      {selectedProduct && pricing && (
        <section
          id="calculator"
          className="bg-stone-900 text-stone-50 border-y border-stone-800 py-12"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-copper-500 mb-2">
              <Calculator className="w-4 h-4" />
              § 02 · Live Instant-Price Calculator
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mb-6">
              Real-time unit pricing—no quote forms, no waiting.
            </h2>

            <div className="grid lg:grid-cols-12 gap-6 bg-stone-800/70 border border-stone-700 rounded-xl p-6">
              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-mono text-xs text-stone-300 mb-1.5">
                    Product &amp; Division
                  </label>
                  <select
                    value={selectedProduct.id}
                    onChange={(e) => handleProductChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded bg-stone-900 border border-stone-700 text-sm text-white [color-scheme:dark]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.division?.name} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs text-stone-300 mb-1.5">
                    Width ({selectedProduct.min_width_mm}–{selectedProduct.max_width_mm} mm)
                  </label>
                  <input
                    type="number"
                    min={selectedProduct.min_width_mm}
                    max={selectedProduct.max_width_mm}
                    value={widthStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWidthStr(val);
                      const n = Number(val);
                      if (val !== '' && Number.isFinite(n)) {
                        setWidthMm(
                          Math.max(
                            selectedProduct.min_width_mm,
                            Math.min(selectedProduct.max_width_mm, Math.round(n))
                          )
                        );
                      }
                    }}
                    onBlur={() => commitDimension('w', widthStr)}
                    className="w-full px-3 py-2 rounded bg-stone-900 border border-stone-700 text-sm font-mono text-white [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs text-stone-300 mb-1.5">
                    Height ({selectedProduct.min_height_mm}–{selectedProduct.max_height_mm} mm)
                  </label>
                  <input
                    type="number"
                    min={selectedProduct.min_height_mm}
                    max={selectedProduct.max_height_mm}
                    value={heightStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHeightStr(val);
                      const n = Number(val);
                      if (val !== '' && Number.isFinite(n)) {
                        setHeightMm(
                          Math.max(
                            selectedProduct.min_height_mm,
                            Math.min(selectedProduct.max_height_mm, Math.round(n))
                          )
                        );
                      }
                    }}
                    onBlur={() => commitDimension('h', heightStr)}
                    className="w-full px-3 py-2 rounded bg-stone-900 border border-stone-700 text-sm font-mono text-white [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs text-stone-300 mb-1.5">
                    Material Stock
                  </label>
                  <select
                    value={materialId}
                    onChange={(e) => setMaterialId(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-stone-900 border border-stone-700 text-sm text-white [color-scheme:dark]"
                  >
                    {selectedProduct.materials_json.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs text-stone-300 mb-1.5">
                    Finish / Option
                  </label>
                  <select
                    value={finishId}
                    onChange={(e) => setFinishId(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-stone-900 border border-stone-700 text-sm text-white [color-scheme:dark]"
                  >
                    {selectedProduct.finishes_json.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex justify-between font-mono text-xs text-stone-300 mb-1.5">
                    <span>Quantity</span>
                    <span className="text-copper-500 font-semibold">
                      {pricing.discountPct > 0
                        ? `${pricing.discountPct}% Volume Discount Active`
                        : 'Standard Tier'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[25, 100, 250, 500, 1000].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setQuantity(q);
                          setQtyStr(String(q));
                        }}
                        className={`px-3 py-1.5 rounded font-mono text-xs border transition-colors ${
                          quantity === q
                            ? 'bg-copper-500 border-copper-500 text-white'
                            : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={qtyStr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQtyStr(val);
                        const n = Number(val);
                        if (val !== '' && Number.isFinite(n) && n >= 1) {
                          setQuantity(Math.min(100000, Math.round(n)));
                        }
                      }}
                      onBlur={() => commitQuantity(qtyStr)}
                      className="w-24 px-3 py-1.5 rounded bg-stone-900 border border-stone-700 font-mono text-xs text-white [color-scheme:dark]"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-stone-900 border border-stone-700 rounded-lg p-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-mono text-stone-400">
                    <span>AREA</span>
                    <span>{pricing.areaSqCm} cm²</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono text-stone-400">
                    <span>SETUP FEE</span>
                    <span>£{pricing.setupFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono text-stone-400">
                    <span>SUBTOTAL (EX VAT)</span>
                    <span>£{pricing.subtotalExVat.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono text-stone-400">
                    <span>VAT (20%)</span>
                    <span>£{pricing.vatAmount.toFixed(2)}</span>
                  </div>

                  <div className="pt-3 border-t border-stone-800 flex items-baseline justify-between">
                    <div>
                      <div className="text-xs font-mono text-stone-400">TOTAL INC. VAT</div>
                      <div className="font-display text-3xl font-bold text-white">
                        £{pricing.totalIncVat.toFixed(2)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono text-copper-500">
                        £{pricing.effectivePerUnitIncVat.toFixed(3)} / unit
                      </div>
                      {pricing.nextTier && (
                        <div className="text-[11px] text-stone-400 mt-0.5">
                          Order {pricing.nextTier.minQty}+ for {pricing.nextTier.discountPct}% off
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <Link
                  href={`/configure/${selectedProduct.slug}?w=${pricing.widthMm}&h=${pricing.heightMm}&m=${materialId}&f=${finishId}&q=${pricing.quantity}`}
                  className="mt-6 w-full py-3 rounded bg-copper-500 hover:bg-copper-600 text-white font-semibold text-center inline-flex items-center justify-center gap-2 transition-colors"
                >
                  Open in Web-to-Print Designer
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Surface 3: Live Work Gallery Organised by Product Family */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-copper-600">
              § 03 · Production Proofing Archive
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Live Work Gallery
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setGalleryFilter('all')}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                galleryFilter === 'all'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white border-stone-300 hover:border-stone-900'
              }`}
            >
              All Divisions
            </button>
            {divisions.map((d) => (
              <button
                key={d.id}
                onClick={() => setGalleryFilter(d.slug)}
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                  galleryFilter === d.slug
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white border-stone-300 hover:border-stone-900'
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGallery.map((item) => (
            <div
              key={item.id}
              className="rounded-lg bg-white border border-stone-300 overflow-hidden flex flex-col"
            >
              <div
                className="h-32 p-4 flex flex-col justify-between text-white relative"
                style={{ backgroundColor: item.swatch_primary }}
              >
                <span className="font-mono text-[10px] uppercase tracking-widest opacity-80">
                  {item.division?.name}
                </span>
                <div className="flex items-end justify-between">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-black/30">
                    {item.dimensions}
                  </span>
                  <span
                    className="w-6 h-6 rounded-full border-2 border-white/80"
                    style={{ backgroundColor: item.swatch_accent }}
                  />
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-mono text-copper-600 uppercase">
                    {item.client_type}
                  </div>
                  <h3 className="font-display font-bold text-base mt-0.5">{item.title}</h3>
                  <p className="text-xs text-stone-800/75 mt-1.5">{item.specs_summary}</p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-stone-200 font-mono text-[11px] text-stone-800/70">
                  Stock: {item.material}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
