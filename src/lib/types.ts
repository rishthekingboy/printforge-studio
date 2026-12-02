export type UserRole = 'visitor' | 'customer' | 'admin';

export type OrderStatus =
  | 'QUOTE'
  | 'ORDER'
  | 'ARTWORK'
  | 'PROOF'
  | 'PRODUCTION'
  | 'COMPLETED';

export type ProofStatus = 'PENDING' | 'CHANGES_REQUESTED' | 'APPROVED';

export interface MaterialOption {
  id: string;
  name: string;
  multiplier: number;
}

export interface FinishOption {
  id: string;
  name: string;
  addPerUnit: number;
}

export interface VolumeTier {
  minQty: number;
  discountPct: number;
}

export interface PrintZoneConfig {
  bleedMm: number;
  safeMarginMm: number;
  cornerRadiusMm: number;
}

export interface FittingRules {
  minFontSize: number;
  maxFontSize: number;
  allowShrinkToFit: boolean;
  defaultTracking: number;
}

export interface Division {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  accent_color: string;
  default_bleed_mm: number;
  default_dpi: number;
  sort_order: number;
}

export interface Product {
  id: string;
  division_id: string;
  division?: Division;
  slug: string;
  name: string;
  description: string;
  base_setup_fee: number;
  base_unit_rate: number;
  area_rate_per_sqcm: number;
  min_width_mm: number;
  max_width_mm: number;
  min_height_mm: number;
  max_height_mm: number;
  default_width_mm: number;
  default_height_mm: number;
  supports_csv_merge: boolean;
  materials_json: MaterialOption[];
  finishes_json: FinishOption[];
  volume_tiers_json: VolumeTier[];
  print_zone_json: PrintZoneConfig;
  fitting_rules_json: FittingRules;
  active: boolean;
}

export interface ProductConfiguration {
  widthMm: number;
  heightMm: number;
  orientation: 'landscape' | 'portrait';
  materialId: string;
  finishId: string;
  quantity: number;
}

export interface PricingBreakdown {
  widthMm: number;
  heightMm: number;
  areaSqCm: number;
  quantity: number;
  setupFee: number;
  baseUnitCost: number;
  finishAddPerUnit: number;
  discountPct: number;
  discountedUnitPrice: number;
  subtotalExVat: number;
  vatRate: number;
  vatAmount: number;
  totalIncVat: number;
  effectivePerUnitIncVat: number;
  nextTier?: { minQty: number; discountPct: number } | null;
}

export interface CanvasElement {
  id: string;
  type: 'text' | 'logo' | 'variable';
  label: string;
  content: string; // For 'variable', e.g., "{{bib_number}}"
  xMm: number; // Relative to trim box (0..widthMm)
  yMm: number; // Relative to trim box (0..heightMm)
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  fontFamily: 'Space Grotesk' | 'Inter' | 'IBM Plex Mono';
  fontSizePt: number;
  colorHex: string;
  trackingEm: number;
  shrinkToFit: boolean;
  imageDataUrl?: string;
}

export interface XeroInvoicePayload {
  Type: 'ACCREC';
  InvoiceNumber: string;
  Date: string;
  DueDate: string;
  CurrencyCode: 'GBP';
  Status: 'AUTHORISED';
  LineAmountTypes: 'Exclusive';
  Contact: {
    Name: string;
    EmailAddress: string;
  };
  LineItems: Array<{
    Description: string;
    Quantity: number;
    UnitAmount: number;
    AccountCode: string;
    TaxType: 'OUTPUT2';
    LineAmount: number;
  }>;
  SubTotal: number;
  TotalTax: number;
  Total: number;
}

export interface ProofRevision {
  id: string;
  order_id: string;
  version_number: number;
  canvas_json: CanvasElement[];
  uploaded_file_name?: string | null;
  uploaded_file_data?: string | null;
  status: ProofStatus;
  change_notes?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  user_id: string;
  product_id: string;
  status: OrderStatus;
  config_json: ProductConfiguration;
  pricing_json: PricingBreakdown;
  xero_payload_json: XeroInvoicePayload;
  payment_status: 'PENDING' | 'PAID' | 'REFUNDED';
  payment_ref: string;
  created_at: string;
  updated_at: string;
  product?: Product;
  customer?: { full_name: string; email: string; company_name?: string | null };
  proofs?: ProofRevision[];
  csv_batch?: { id: string; csv_filename: string; row_count: number; headers_json: string[] } | null;
}
