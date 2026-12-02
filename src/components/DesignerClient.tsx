'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Image as ImageIcon,
  Lock,
  Plus,
  RotateCw,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { calculatePricing } from '@/lib/pricing-engine';
import {
  clampElementToPrintArea,
  computeFittedTypography,
} from '@/lib/fitting-engine';
import type { CanvasElement, Product, ProductConfiguration } from '@/lib/types';

interface DesignerClientProps {
  product: Product;
  initialParams?: {
    w?: number;
    h?: number;
    m?: string;
    f?: string;
    q?: number;
  };
}

const SAMPLE_CSV = `bib_number,runner_name,wave
1042,Avery Mercer,ELITE
1043,Priya Nair,WAVE A
1044,Liam Gallagher-Henderson,WAVE B`;

export default function DesignerClient({
  product,
  initialParams,
}: DesignerClientProps) {
  const router = useRouter();

  const initW = initialParams?.w || product.default_width_mm;
  const initH = initialParams?.h || product.default_height_mm;
  const initQ = initialParams?.q || 100;

  const [config, setConfig] = useState<ProductConfiguration>({
    widthMm: initW,
    heightMm: initH,
    orientation: initW >= initH ? 'landscape' : 'portrait',
    materialId: initialParams?.m || product.materials_json[0]?.id || 'standard',
    finishId: initialParams?.f || product.finishes_json[0]?.id || 'none',
    quantity: initQ,
  });

  // String-backed inputs so typing 60, 90, 250 never jumps mid-keystroke
  const [widthStr, setWidthStr] = useState<string>(String(initW));
  const [heightStr, setHeightStr] = useState<string>(String(initH));
  const [qtyStr, setQtyStr] = useState<string>(String(initQ));

  const [activeTab, setActiveTab] = useState<'designer' | 'upload' | 'csv'>('designer');
  const [elements, setElements] = useState<CanvasElement[]>(() => {
    const safe = product.print_zone_json.safeMarginMm ?? 4;
    return [
      {
        id: 'el-title',
        type: product.supports_csv_merge ? 'variable' : 'text',
        label: product.supports_csv_merge ? 'Variable Number' : 'Primary Headline',
        content: product.supports_csv_merge ? '{{bib_number}}' : 'PRINTFORGE STUDIO',
        xMm: safe + 4,
        yMm: safe + 6,
        widthMm: Math.max(30, initW - safe * 2 - 8),
        heightMm: 22,
        rotationDeg: 0,
        fontFamily: 'Space Grotesk',
        fontSizePt: product.supports_csv_merge ? 42 : 20,
        colorHex: '#14171A',
        trackingEm: 0,
        shrinkToFit: true,
      },
      {
        id: 'el-sub',
        type: product.supports_csv_merge ? 'variable' : 'text',
        label: product.supports_csv_merge ? 'Variable Name' : 'Subtitle / Spec',
        content: product.supports_csv_merge ? '{{runner_name}}' : 'CUSTOM PRODUCTION SERIES',
        xMm: safe + 4,
        yMm: safe + 32,
        widthMm: Math.max(30, initW - safe * 2 - 8),
        heightMm: 12,
        rotationDeg: 0,
        fontFamily: 'IBM Plex Mono',
        fontSizePt: 11,
        colorHex: '#C2592B',
        trackingEm: 0.04,
        shrinkToFit: true,
      },
    ];
  });

  const [selectedId, setSelectedId] = useState<string>('el-title');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedFileData, setUploadedFileData] = useState<string | null>(null);

  // CSV Variable-Data State
  const [csvFilename, setCsvFilename] = useState<string>('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Array<Record<string, string>>>([]);
  const [previewRowIdx, setPreviewRowIdx] = useState<number>(0);

  // Checkout Modal State
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [saveDesignName, setSaveDesignName] = useState(`${product.name} — Custom`);
  const [approveImmediately, setApproveImmediately] = useState(false);
  const [cardLast4, setCardLast4] = useState('4242 4242 4242 4242');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const pricing = useMemo(() => calculatePricing(product, config), [product, config]);
  const selectedEl = elements.find((e) => e.id === selectedId) ?? null;

  const updateElement = (id: string, patch: Partial<CanvasElement>) => {
    setElements((prev) =>
      prev.map((el) => {
        if (el.id !== id) return el;
        return clampElementToPrintArea(
          { ...el, ...patch },
          config.widthMm,
          config.heightMm,
          product.print_zone_json
        );
      })
    );
  };

  /**
   * Proportionally scales all canvas elements when dimensions or orientation change,
   * so switching Portrait -> Landscape -> Portrait preserves exact layout & alignment.
   */
  const applyDimensions = (rawW: number, rawH: number) => {
    const oldW = config.widthMm;
    const oldH = config.heightMm;
    const nextW = Math.max(
      product.min_width_mm,
      Math.min(product.max_width_mm, Math.round(rawW))
    );
    const nextH = Math.max(
      product.min_height_mm,
      Math.min(product.max_height_mm, Math.round(rawH))
    );

    const scaleX = oldW > 0 ? nextW / oldW : 1;
    const scaleY = oldH > 0 ? nextH / oldH : 1;

    setConfig((c) => ({
      ...c,
      widthMm: nextW,
      heightMm: nextH,
      orientation: nextW >= nextH ? 'landscape' : 'portrait',
    }));
    setWidthStr(String(nextW));
    setHeightStr(String(nextH));

    setElements((prev) =>
      prev.map((el) =>
        clampElementToPrintArea(
          {
            ...el,
            xMm: el.xMm * scaleX,
            yMm: el.yMm * scaleY,
            widthMm: el.widthMm * scaleX,
            heightMm: el.heightMm * scaleY,
          },
          nextW,
          nextH,
          product.print_zone_json
        )
      )
    );
  };

  const toggleOrientation = () => {
    applyDimensions(config.heightMm, config.widthMm);
  };

  const addTextElement = (isVariable = false) => {
    const safe = product.print_zone_json.safeMarginMm ?? 4;
    const id = `el-${Date.now()}`;
    const newEl = clampElementToPrintArea(
      {
        id,
        type: isVariable ? 'variable' : 'text',
        label: isVariable ? 'Variable Field' : 'Text Layer',
        content: isVariable ? '{{wave}}' : 'New Text',
        xMm: safe + 4,
        yMm: safe + 4,
        widthMm: 50,
        heightMm: 14,
        rotationDeg: 0,
        fontFamily: 'Space Grotesk',
        fontSizePt: 14,
        colorHex: '#14171A',
        trackingEm: 0,
        shrinkToFit: true,
      },
      config.widthMm,
      config.heightMm,
      product.print_zone_json
    );
    setElements((prev) => [...prev, newEl]);
    setSelectedId(id);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const safe = product.print_zone_json.safeMarginMm ?? 4;
      const id = `el-logo-${Date.now()}`;
      const logoEl = clampElementToPrintArea(
        {
          id,
          type: 'logo',
          label: file.name,
          content: file.name,
          xMm: safe + 4,
          yMm: safe + 4,
          widthMm: 28,
          heightMm: 28,
          rotationDeg: 0,
          fontFamily: 'Space Grotesk',
          fontSizePt: 12,
          colorHex: '#14171A',
          trackingEm: 0,
          shrinkToFit: false,
          imageDataUrl: dataUrl,
        },
        config.widthMm,
        config.heightMm,
        product.print_zone_json
      );
      setElements((prev) => [...prev, logoEl]);
      setSelectedId(id);
    };
    reader.readAsDataURL(file);
  };

  const handleFinishedArtworkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedFileName(file.name);
      setUploadedFileData(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  const parseCsvText = (text: string, filename: string) => {
    const parsed = Papa.parse<Record<string, string>>(text.trim(), {
      header: true,
      skipEmptyLines: true,
    });
    if (parsed.data.length > 0) {
      setCsvFilename(filename);
      setCsvHeaders(parsed.meta.fields ?? Object.keys(parsed.data[0]));
      setCsvRows(parsed.data);
      setPreviewRowIdx(0);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => parseCsvText(String(reader.result), file.name);
    reader.readAsText(file);
  };

  const resolvePreviewText = (content: string) => {
    if (!csvRows.length) return content;
    const row = csvRows[previewRowIdx] ?? {};
    return content.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_, k) => {
      const key = String(k).trim();
      return row[key] !== undefined ? row[key] : `{{${key}}}`;
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          config,
          canvasElements: elements,
          uploadedFileName,
          uploadedFileData,
          saveDesignName: saveDesignName.trim() || undefined,
          paymentToken: `tok_${cardLast4.replace(/\s+/g, '')}`,
          approveImmediately,
          csvMerge:
            csvRows.length > 0
              ? { filename: csvFilename, headers: csvHeaders, rows: csvRows }
              : undefined,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setCheckoutError('Please sign in first (top-right button) to place an order.');
        setSubmitting(false);
        return;
      }
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not place order');
        setSubmitting(false);
        return;
      }
      router.push(`/dashboard?newOrder=${data.order.order_number}`);
    } catch {
      setCheckoutError('Network error while submitting order.');
      setSubmitting(false);
    }
  };

  const bleed = product.print_zone_json.bleedMm ?? 3;
  const safe = product.print_zone_json.safeMarginMm ?? 4;
  const scalePxPerMm = Math.min(
    300 / (config.widthMm + bleed * 2),
    320 / (config.heightMm + bleed * 2)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-stone-800/70 hover:text-stone-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Divisions
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{product.name}</h1>
          <p className="text-xs text-stone-800/70 mt-0.5">
            {product.division?.name} · {product.division?.default_dpi ?? 300} DPI ·{' '}
            {bleed}mm Bleed · {safe}mm Safe Zone
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="font-mono text-[10px] uppercase text-stone-800/60">
              Total inc. VAT ({config.quantity} units)
            </div>
            <div className="font-display text-2xl font-bold text-copper-600">
              £{pricing.totalIncVat.toFixed(2)}
            </div>
          </div>
          <button
            onClick={() => setCheckoutOpen(true)}
            className="px-5 py-3 rounded bg-copper-500 hover:bg-copper-600 text-white font-semibold transition-colors inline-flex items-center gap-2"
          >
            <CreditCard className="w-4 h-4" />
            Proof &amp; Checkout
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Parameter-Driven Product Configurator */}
        <aside className="lg:col-span-4 min-w-0 space-y-4">
          <div className="p-5 rounded-lg bg-white border border-stone-300 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">
                1. Parameter Configuration
              </h2>
              <button
                type="button"
                onClick={toggleOrientation}
                className="text-xs font-mono px-2.5 py-1 rounded border border-stone-300 hover:border-stone-900 inline-flex items-center gap-1"
              >
                <RotateCw className="w-3 h-3" />
                {config.orientation}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-stone-800/70 mb-1">
                  Width ({product.min_width_mm}–{product.max_width_mm}mm)
                </label>
                <input
                  type="number"
                  value={widthStr}
                  min={product.min_width_mm}
                  max={product.max_width_mm}
                  onChange={(e) => setWidthStr(e.target.value)}
                  onBlur={() => {
                    const n = Number(widthStr);
                    applyDimensions(
                      widthStr.trim() !== '' && Number.isFinite(n)
                        ? n
                        : product.min_width_mm,
                      config.heightMm
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const n = Number(widthStr);
                      applyDimensions(
                        widthStr.trim() !== '' && Number.isFinite(n)
                          ? n
                          : product.min_width_mm,
                        config.heightMm
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded border border-stone-300 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-stone-800/70 mb-1">
                  Height ({product.min_height_mm}–{product.max_height_mm}mm)
                </label>
                <input
                  type="number"
                  value={heightStr}
                  min={product.min_height_mm}
                  max={product.max_height_mm}
                  onChange={(e) => setHeightStr(e.target.value)}
                  onBlur={() => {
                    const n = Number(heightStr);
                    applyDimensions(
                      config.widthMm,
                      heightStr.trim() !== '' && Number.isFinite(n)
                        ? n
                        : product.min_height_mm
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const n = Number(heightStr);
                      applyDimensions(
                        config.widthMm,
                        heightStr.trim() !== '' && Number.isFinite(n)
                          ? n
                          : product.min_height_mm
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded border border-stone-300 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-stone-800/70 mb-1">
                Material Stock
              </label>
              <select
                value={config.materialId}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, materialId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded border border-stone-300 text-sm bg-white"
              >
                {product.materials_json.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (×{m.multiplier})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-stone-800/70 mb-1">
                Finish / Hardware
              </label>
              <select
                value={config.finishId}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, finishId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded border border-stone-300 text-sm bg-white"
              >
                {product.finishes_json.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} (+£{f.addPerUnit.toFixed(2)}/u)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono text-stone-800/70 mb-1">
                <span>Quantity</span>
                <span className="text-forest-600 font-semibold">
                  {pricing.discountPct}% Volume Discount
                </span>
              </div>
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
                    setConfig((c) => ({
                      ...c,
                      quantity: Math.min(100000, Math.round(n)),
                    }));
                  }
                }}
                onBlur={() => {
                  const n = Number(qtyStr);
                  const clamped =
                    qtyStr.trim() !== '' && Number.isFinite(n)
                      ? Math.max(1, Math.min(100000, Math.round(n)))
                      : 1;
                  setQtyStr(String(clamped));
                  setConfig((c) => ({ ...c, quantity: clamped }));
                }}
                className="w-full px-3 py-2 rounded border border-stone-300 font-mono text-sm"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {product.volume_tiers_json.map((t) => (
                  <button
                    key={t.minQty}
                    type="button"
                    onClick={() => {
                      setConfig((c) => ({ ...c, quantity: t.minQty }));
                      setQtyStr(String(t.minQty));
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-mono border ${
                      config.quantity >= t.minQty
                        ? 'bg-forest-600 text-white border-forest-600'
                        : 'bg-stone-100 border-stone-300'
                    }`}
                  >
                    {t.minQty}+ (-{t.discountPct}%)
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-stone-200 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-stone-800/70">Setup Fee</span>
                <span>£{pricing.setupFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-800/70">Unit Price (ex VAT)</span>
                <span>£{pricing.discountedUnitPrice.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-800/70">VAT (20%)</span>
                <span>£{pricing.vatAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-stone-200">
                <span>Total (inc. VAT)</span>
                <span className="text-copper-600">£{pricing.totalIncVat.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Element Inspector */}
          {activeTab === 'designer' && selectedEl && (
            <div className="p-5 rounded-lg bg-white border border-stone-300 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm">
                  Layer Inspector ({selectedEl.label})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) => prev.filter((e) => e.id !== selectedEl.id));
                    setSelectedId('');
                  }}
                  className="text-red-600 hover:bg-red-50 p-1 rounded"
                  title="Delete layer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {selectedEl.type !== 'logo' && (
                <>
                  <div>
                    <label className="block text-xs font-mono mb-1">Text / Variable</label>
                    <input
                      type="text"
                      value={selectedEl.content}
                      onChange={(e) =>
                        updateElement(selectedEl.id, { content: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-stone-300 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-mono mb-1">Font</label>
                      <select
                        value={selectedEl.fontFamily}
                        onChange={(e) =>
                          updateElement(selectedEl.id, {
                            fontFamily: e.target.value as CanvasElement['fontFamily'],
                          })
                        }
                        className="w-full px-2 py-1.5 rounded border border-stone-300 text-xs bg-white"
                      >
                        <option value="Space Grotesk">Space Grotesk</option>
                        <option value="Inter">Inter</option>
                        <option value="IBM Plex Mono">IBM Plex Mono</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-mono mb-1">
                        Size ({selectedEl.fontSizePt}pt)
                      </label>
                      <input
                        type="number"
                        min={product.fitting_rules_json.minFontSize}
                        max={product.fitting_rules_json.maxFontSize}
                        value={selectedEl.fontSizePt}
                        onChange={(e) =>
                          updateElement(selectedEl.id, {
                            fontSizePt: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1.5 rounded border border-stone-300 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedEl.colorHex}
                        onChange={(e) =>
                          updateElement(selectedEl.id, { colorHex: e.target.value })
                        }
                      />
                      Ink Colour
                    </label>
                    <label className="text-xs font-mono flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={selectedEl.shrinkToFit}
                        onChange={(e) =>
                          updateElement(selectedEl.id, {
                            shrinkToFit: e.target.checked,
                          })
                        }
                      />
                      Shrink-to-Fit
                    </label>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-200 text-xs font-mono">
                <div>
                  <label className="block text-[11px] text-stone-800/70">X (mm)</label>
                  <input
                    type="number"
                    value={selectedEl.xMm}
                    onChange={(e) =>
                      updateElement(selectedEl.id, { xMm: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 rounded border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-800/70">Y (mm)</label>
                  <input
                    type="number"
                    value={selectedEl.yMm}
                    onChange={(e) =>
                      updateElement(selectedEl.id, { yMm: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 rounded border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-800/70">Box W (mm)</label>
                  <input
                    type="number"
                    value={selectedEl.widthMm}
                    onChange={(e) =>
                      updateElement(selectedEl.id, { widthMm: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 rounded border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-800/70">Rotate (°)</label>
                  <input
                    type="number"
                    value={selectedEl.rotationDeg}
                    onChange={(e) =>
                      updateElement(selectedEl.id, {
                        rotationDeg: Number(e.target.value),
                      })
                    }
                    className="w-full px-2 py-1 rounded border border-stone-300"
                  />
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Right: Constrained Web-to-Print Canvas + Upload + CSV Merge */}
        <section className="lg:col-span-8 min-w-0 space-y-4">
          <div className="bg-white border border-stone-300 rounded-lg overflow-hidden">
            {/* Mode Tabs */}
            <div className="border-b border-stone-300 bg-stone-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  onClick={() => setActiveTab('designer')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold ${
                    activeTab === 'designer'
                      ? 'bg-stone-900 text-white'
                      : 'hover:bg-stone-200'
                  }`}
                >
                  In-Browser Designer
                </button>
                <button
                  onClick={() => setActiveTab('upload')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1 ${
                    activeTab === 'upload'
                      ? 'bg-stone-900 text-white'
                      : 'hover:bg-stone-200'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Artwork
                </button>
                {product.supports_csv_merge && (
                  <button
                    onClick={() => setActiveTab('csv')}
                    className={`px-3 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1 ${
                      activeTab === 'csv'
                        ? 'bg-forest-600 text-white'
                        : 'hover:bg-stone-200'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    CSV Variable Merge ({csvRows.length})
                  </button>
                )}
              </div>

              {activeTab === 'designer' && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => addTextElement(false)}
                    className="px-2.5 py-1 rounded border border-stone-300 bg-white hover:border-stone-900 text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <Type className="w-3 h-3" /> Text
                  </button>
                  {product.supports_csv_merge && (
                    <button
                      type="button"
                      onClick={() => addTextElement(true)}
                      className="px-2.5 py-1 rounded border border-forest-600 text-forest-700 bg-white hover:bg-emerald-50 text-xs inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Variable
                    </button>
                  )}
                  <label className="px-2.5 py-1 rounded border border-stone-300 bg-white hover:border-stone-900 text-xs inline-flex items-center gap-1 cursor-pointer">
                    <ImageIcon className="w-3 h-3" /> Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {activeTab === 'designer' && (
              <div className="p-3 sm:p-6 bg-industrial-grid flex flex-col items-center w-full overflow-x-auto">
                <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] font-mono text-stone-800/75">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-forest-600" />
                    Print-area constrained ({config.widthMm}×{config.heightMm}mm)
                  </span>
                  <span className="text-red-600">--- Bleed ({bleed}mm)</span>
                  <span className="text-forest-600">--- Safe Zone ({safe}mm)</span>
                </div>

                {/* Bleed + Trim + Safe-Zone Canvas */}
                <div
                  className="relative bg-white shadow-md border border-dashed border-red-400 select-none overflow-hidden"
                  style={{
                    width: (config.widthMm + bleed * 2) * scalePxPerMm,
                    height: (config.heightMm + bleed * 2) * scalePxPerMm,
                  }}
                >
                  <div
                    className="absolute border border-stone-900"
                    style={{
                      left: bleed * scalePxPerMm,
                      top: bleed * scalePxPerMm,
                      width: config.widthMm * scalePxPerMm,
                      height: config.heightMm * scalePxPerMm,
                    }}
                  >
                    <div
                      className="absolute border border-dashed border-emerald-600/60 pointer-events-none"
                      style={{
                        left: safe * scalePxPerMm,
                        top: safe * scalePxPerMm,
                        width: Math.max(0, config.widthMm - safe * 2) * scalePxPerMm,
                        height: Math.max(0, config.heightMm - safe * 2) * scalePxPerMm,
                      }}
                    />

                    {elements.map((el) => {
                      const isSel = el.id === selectedId;
                      const resolvedText = resolvePreviewText(el.content);
                      const fitted = computeFittedTypography({
                        text: resolvedText,
                        boxWidthMm: el.widthMm,
                        boxHeightMm: el.heightMm,
                        desiredFontSizePt: el.fontSizePt,
                        desiredTrackingEm: el.trackingEm,
                        shrinkToFit: el.shrinkToFit,
                        rules: product.fitting_rules_json,
                      });

                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedId(el.id)}
                          className={`absolute cursor-pointer flex items-center overflow-hidden ${
                            isSel
                              ? 'ring-2 ring-copper-500 bg-copper-500/5'
                              : 'hover:ring-1 hover:ring-stone-400'
                          }`}
                          style={{
                            left: el.xMm * scalePxPerMm,
                            top: el.yMm * scalePxPerMm,
                            width: el.widthMm * scalePxPerMm,
                            height: el.heightMm * scalePxPerMm,
                            transform: `rotate(${el.rotationDeg}deg)`,
                          }}
                        >
                          {el.type === 'logo' && el.imageDataUrl ? (
                            <img
                              src={el.imageDataUrl}
                              alt={el.label}
                              className="w-full h-full object-contain pointer-events-none"
                            />
                          ) : (
                            <span
                              className="w-full leading-tight font-bold whitespace-nowrap"
                              style={{
                                color: el.colorHex,
                                fontSize: `${fitted.fontSizePt * (scalePxPerMm / 2.8346)}px`,
                                letterSpacing: `${fitted.trackingEm}em`,
                                fontFamily: el.fontFamily,
                              }}
                            >
                              {resolvedText}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {csvRows.length > 0 && (
                  <div className="mt-4 flex items-center gap-3 text-xs font-mono">
                    <span>Previewing CSV Row:</span>
                    <select
                      value={previewRowIdx}
                      onChange={(e) => setPreviewRowIdx(Number(e.target.value))}
                      className="px-2 py-1 rounded border border-stone-300 bg-white"
                    >
                      {csvRows.map((r, i) => (
                        <option key={i} value={i}>
                          Row #{i + 1}: {Object.values(r).slice(0, 2).join(' · ')}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'upload' && (
              <div className="p-8 text-center space-y-4">
                <Upload className="w-10 h-10 mx-auto text-copper-500" />
                <div>
                  <h3 className="font-display font-bold text-lg">
                    Upload Finished Print Artwork
                  </h3>
                  <p className="text-xs text-stone-800/70 mt-1">
                    Accepted formats: PDF, SVG, AI, or high-resolution PNG (300+ DPI).
                  </p>
                </div>
                <label className="inline-block px-5 py-2.5 rounded bg-stone-900 text-white text-sm font-semibold cursor-pointer hover:bg-copper-500 transition-colors">
                  Choose Artwork File
                  <input
                    type="file"
                    accept=".pdf,.svg,.ai,.png,.jpg"
                    onChange={handleFinishedArtworkUpload}
                    className="hidden"
                  />
                </label>
                {uploadedFileName && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono">
                    <CheckCircle2 className="w-4 h-4" />
                    Attached: {uploadedFileName}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'csv' && (
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base">
                      Server-Side CSV Variable-Data Merge
                    </h3>
                    <p className="text-xs text-stone-800/70">
                      Upload a CSV to generate one print-ready PDF per row using shrink-to-fit rules.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => parseCsvText(SAMPLE_CSV, 'sample_race_bibs.csv')}
                      className="px-3 py-1.5 rounded border border-stone-300 text-xs font-semibold hover:border-stone-900"
                    >
                      Load Sample Race CSV
                    </button>
                    <label className="px-3 py-1.5 rounded bg-forest-600 text-white text-xs font-semibold cursor-pointer hover:bg-forest-700">
                      Upload CSV
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {csvRows.length > 0 && (
                  <div className="border border-stone-300 rounded overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-stone-100 border-b border-stone-300">
                        <tr>
                          <th className="px-3 py-2 text-left">#</th>
                          {csvHeaders.map((h) => (
                            <th key={h} className="px-3 py-2 text-left">
                              {`{{${h}}}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {csvRows.slice(0, 10).map((row, idx) => (
                          <tr key={idx} className="border-b border-stone-200">
                            <td className="px-3 py-1.5 text-stone-500">{idx + 1}</td>
                            {csvHeaders.map((h) => (
                              <td key={h} className="px-3 py-1.5">
                                {row[h]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Checkout & Proof Confirmation Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-50 border border-stone-300 rounded-lg max-w-lg w-full p-6 shadow-xl">
            <h2 className="font-display text-xl font-bold mb-1">
              Confirm Proof &amp; Complete Checkout
            </h2>
            <p className="text-xs text-stone-800/70 mb-4">
              {config.quantity}× {product.name} ({config.widthMm}×{config.heightMm}mm) ·{' '}
              <strong>£{pricing.totalIncVat.toFixed(2)} inc. VAT</strong>
            </p>

            {checkoutError && (
              <div className="mb-3 p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">
                {checkoutError}
              </div>
            )}

            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-mono mb-1">
                  Save Design Name (for 1-click reorder)
                </label>
                <input
                  type="text"
                  value={saveDesignName}
                  onChange={(e) => setSaveDesignName(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-stone-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-mono mb-1">
                  Card Details (Simulated PCI / Stripe Checkout)
                </label>
                <input
                  type="text"
                  required
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-stone-300 bg-white font-mono text-sm"
                />
              </div>

              <label className="flex items-start gap-2 text-xs bg-white p-3 rounded border border-stone-300">
                <input
                  type="checkbox"
                  checked={approveImmediately}
                  onChange={(e) => setApproveImmediately(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Approve Proof v1 immediately</strong> — unlocks server-side
                  print-ready PDFs for the production team right away. (Leave unchecked to
                  review/approve in your Customer Dashboard.)
                </span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="flex-1 py-2.5 rounded border border-stone-300 bg-white font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded bg-copper-500 hover:bg-copper-600 text-white font-semibold text-sm disabled:opacity-50"
                >
                  {submitting
                    ? 'Processing...'
                    : `Pay £${pricing.totalIncVat.toFixed(2)} & Create Order`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
