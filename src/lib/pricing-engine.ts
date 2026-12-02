import type {
  PricingBreakdown,
  Product,
  ProductConfiguration,
  XeroInvoicePayload,
} from './types';

export const VAT_RATE = 0.2; // 20% VAT standard rate

/**
 * Clamp and normalize dynamic dimensions against product bounds.
 * Supports orientation swap while enforcing min/max printable limits.
 */
export function normalizeConfiguration(
  product: Product,
  raw: Partial<ProductConfiguration>
): ProductConfiguration {
  const orientation = raw.orientation === 'portrait' ? 'portrait' : 'landscape';

  let widthMm = Number(raw.widthMm ?? product.default_width_mm);
  let heightMm = Number(raw.heightMm ?? product.default_height_mm);

  if (Number.isNaN(widthMm)) widthMm = product.default_width_mm;
  if (Number.isNaN(heightMm)) heightMm = product.default_height_mm;

  widthMm = Math.max(product.min_width_mm, Math.min(product.max_width_mm, Math.round(widthMm)));
  heightMm = Math.max(product.min_height_mm, Math.min(product.max_height_mm, Math.round(heightMm)));

  const materialId =
    product.materials_json.find((m) => m.id === raw.materialId)?.id ??
    product.materials_json[0]?.id ??
    'standard';

  const finishId =
    product.finishes_json.find((f) => f.id === raw.finishId)?.id ??
    product.finishes_json[0]?.id ??
    'none';

  const quantity = Math.max(1, Math.min(100000, Math.round(Number(raw.quantity ?? 100))));

  return {
    widthMm,
    heightMm,
    orientation,
    materialId,
    finishId,
    quantity,
  };
}

/**
 * Deterministic instant pricing engine.
 * Runs identically on client (instant UI feedback) and server (tamper-proof checkout).
 */
export function calculatePricing(
  product: Product,
  rawConfig: Partial<ProductConfiguration>
): PricingBreakdown {
  const config = normalizeConfiguration(product, rawConfig);

  const areaSqCm = Number(((config.widthMm * config.heightMm) / 100).toFixed(2));
  const material =
    product.materials_json.find((m) => m.id === config.materialId) ??
    product.materials_json[0];
  const finish =
    product.finishes_json.find((f) => f.id === config.finishId) ??
    product.finishes_json[0];

  const materialMultiplier = material?.multiplier ?? 1.0;
  const finishAddPerUnit = finish?.addPerUnit ?? 0;

  // Base unit cost scales with area + material multiplier
  const rawUnitCost =
    (product.base_unit_rate + areaSqCm * product.area_rate_per_sqcm) *
    materialMultiplier;

  // Determine highest qualifying volume discount tier
  const sortedTiers = [...product.volume_tiers_json].sort(
    (a, b) => a.minQty - b.minQty
  );
  let activeTier = sortedTiers[0] ?? { minQty: 1, discountPct: 0 };
  let nextTier: { minQty: number; discountPct: number } | null = null;

  for (let i = 0; i < sortedTiers.length; i++) {
    if (config.quantity >= sortedTiers[i].minQty) {
      activeTier = sortedTiers[i];
      nextTier = sortedTiers[i + 1] ?? null;
    }
  }

  const discountFactor = 1 - activeTier.discountPct / 100;
  const discountedUnitPrice = Number(
    ((rawUnitCost + finishAddPerUnit) * discountFactor).toFixed(4)
  );

  const setupFee = Number(product.base_setup_fee.toFixed(2));
  const productionSubtotal = discountedUnitPrice * config.quantity;
  const subtotalExVat = Number((setupFee + productionSubtotal).toFixed(2));
  const vatAmount = Number((subtotalExVat * VAT_RATE).toFixed(2));
  const totalIncVat = Number((subtotalExVat + vatAmount).toFixed(2));
  const effectivePerUnitIncVat = Number((totalIncVat / config.quantity).toFixed(3));

  return {
    widthMm: config.widthMm,
    heightMm: config.heightMm,
    areaSqCm,
    quantity: config.quantity,
    setupFee,
    baseUnitCost: Number(rawUnitCost.toFixed(4)),
    finishAddPerUnit,
    discountPct: activeTier.discountPct,
    discountedUnitPrice,
    subtotalExVat,
    vatRate: VAT_RATE,
    vatAmount,
    totalIncVat,
    effectivePerUnitIncVat,
    nextTier,
  };
}

/**
 * Generates a Xero-ready ACCREC invoice payload for clean accounting export (§ 05, § 14).
 */
export function buildXeroInvoicePayload(params: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  productName: string;
  config: ProductConfiguration;
  pricing: PricingBreakdown;
  issuedAtIso?: string;
}): XeroInvoicePayload {
  const issuedDate = (params.issuedAtIso ?? new Date().toISOString()).slice(0, 10);
  const productionAmount = Number(
    (params.pricing.discountedUnitPrice * params.config.quantity).toFixed(2)
  );

  return {
    Type: 'ACCREC',
    InvoiceNumber: params.orderNumber,
    Date: issuedDate,
    DueDate: issuedDate,
    CurrencyCode: 'GBP',
    Status: 'AUTHORISED',
    LineAmountTypes: 'Exclusive',
    Contact: {
      Name: params.customerName,
      EmailAddress: params.customerEmail,
    },
    LineItems: [
      {
        Description: `${params.productName} (${params.config.widthMm}x${params.config.heightMm}mm, ${params.config.materialId}, ${params.config.finishId})`,
        Quantity: params.config.quantity,
        UnitAmount: Number(params.pricing.discountedUnitPrice.toFixed(4)),
        AccountCode: '200', // Standard Sales revenue account
        TaxType: 'OUTPUT2', // 20% VAT on Income
        LineAmount: productionAmount,
      },
      {
        Description: 'Pre-press & Plate Setup Fee',
        Quantity: 1,
        UnitAmount: params.pricing.setupFee,
        AccountCode: '200',
        TaxType: 'OUTPUT2',
        LineAmount: params.pricing.setupFee,
      },
    ],
    SubTotal: params.pricing.subtotalExVat,
    TotalTax: params.pricing.vatAmount,
    Total: params.pricing.totalIncVat,
  };
}
