-- =============================================================================
-- PrintForge Studio — Web-to-Print Platform Database Schema (Supabase / PostgreSQL)
-- Covers: 6 Print Divisions, Parameter-Driven Products, Constrained Designs,
-- Versioned Proofs & Approval Gate, Orders + Xero Payload, CSV Variable-Data,
-- and Notification Logs.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles (Role-Based Access Control: visitor | customer | admin)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin')) DEFAULT 'customer',
  company_name TEXT,
  account_tier TEXT NOT NULL DEFAULT 'standard', -- extensible for corporate/multi-account
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Six Print Divisions
CREATE TABLE IF NOT EXISTS divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#C2592B',
  default_bleed_mm NUMERIC(5,2) NOT NULL DEFAULT 3.0,
  default_dpi INTEGER NOT NULL DEFAULT 300,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 3. Parameter-Driven Products (One flexible product models many variants; no SKU bloat)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  base_setup_fee NUMERIC(10,2) NOT NULL DEFAULT 15.00,
  base_unit_rate NUMERIC(10,4) NOT NULL DEFAULT 0.45,
  area_rate_per_sqcm NUMERIC(10,4) NOT NULL DEFAULT 0.012,
  min_width_mm INTEGER NOT NULL DEFAULT 20,
  max_width_mm INTEGER NOT NULL DEFAULT 500,
  min_height_mm INTEGER NOT NULL DEFAULT 20,
  max_height_mm INTEGER NOT NULL DEFAULT 500,
  default_width_mm INTEGER NOT NULL DEFAULT 100,
  default_height_mm INTEGER NOT NULL DEFAULT 70,
  supports_csv_merge BOOLEAN NOT NULL DEFAULT FALSE,
  materials_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  finishes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  volume_tiers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  print_zone_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  fitting_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Live Work Gallery (Organised by Division)
CREATE TABLE IF NOT EXISTS gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  client_type TEXT NOT NULL,
  specs_summary TEXT NOT NULL,
  material TEXT NOT NULL,
  dimensions TEXT NOT NULL,
  swatch_primary TEXT NOT NULL DEFAULT '#14171A',
  swatch_accent TEXT NOT NULL DEFAULT '#C2592B',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Saved Designs (Reusable artwork & configuration per customer)
CREATE TABLE IF NOT EXISTS saved_designs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config_json JSONB NOT NULL,
  canvas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_file_name TEXT,
  uploaded_file_data TEXT, -- base64 data URL or Cloud Storage URL
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Orders (Pipeline: QUOTE -> ORDER -> ARTWORK -> PROOF -> PRODUCTION -> COMPLETED)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED')) DEFAULT 'ORDER',
  config_json JSONB NOT NULL,
  pricing_json JSONB NOT NULL,
  xero_payload_json JSONB NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED')) DEFAULT 'PAID',
  payment_ref TEXT NOT NULL,
  source_design_id UUID REFERENCES saved_designs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Versioned Proofs & Approval Gate
CREATE TABLE IF NOT EXISTS proof_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  canvas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_file_name TEXT,
  uploaded_file_data TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CHANGES_REQUESTED', 'APPROVED')) DEFAULT 'PENDING',
  change_notes TEXT,
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(order_id, version_number)
);

-- 8. Variable-Data CSV Merge Batches (Race Numbers & Bulk Personalisation)
CREATE TABLE IF NOT EXISTS variable_data_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  csv_filename TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  headers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Email Notification Audit Log
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  event_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_preview TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful Indexes for Searchable Job Database & Fast Lookups
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proofs_order_id ON proof_revisions(order_id);
CREATE INDEX IF NOT EXISTS idx_designs_user_id ON saved_designs(user_id);

-- =============================================================================
-- SEED DATA: 6 Divisions, 6 Parameter-Driven Products, and Live Work Gallery
-- =============================================================================

INSERT INTO divisions (slug, name, tagline, description, accent_color, default_bleed_mm, default_dpi, sort_order)
VALUES
  ('labels-stickers', 'Labels & Stickers', 'Die-cut vinyl, roll labels & weatherproof decals', 'Custom-sized adhesive labels and die-cut stickers printed at 300 DPI with 3mm bleed and UV-resistant lamination.', '#C2592B', 3.0, 300, 1),
  ('race-event-numbers', 'Race & Event Numbers', 'Tyvek bibs with CSV variable-data merge', 'Tear-resistant Tyvek marathon, cycling, and event bibs with automated per-row CSV numbering and sponsor zones.', '#1F4E3D', 3.0, 300, 2),
  ('mtb-boards', 'MTB Boards', 'High-impact motocross & downhill number plates', 'Rigid polypropylene & polycarbonate handlebar number boards built for mud, trail impact, and sponsor clarity.', '#2B5B84', 5.0, 300, 3),
  ('stamps', 'Stamps', 'Self-inking & laser-engraved rubber stamps', 'Precision laser-engraved rubber dies mounted on heavy-duty self-inking or traditional timber handles.', '#6B4C35', 0.0, 600, 4),
  ('trophies', 'Trophies', 'UV-printed acrylic, anodised aluminium & timber awards', 'Custom-cut recognition plaques and event trophies with variable winner engraving and precision colour matching.', '#A8762E', 2.0, 300, 5),
  ('laser-cut-work', 'Laser-Cut Work', 'Precision CNC & CO2 laser-cut panels, tags & stencils', 'Vector-accurate acrylic, birch ply, and brushed-metal fabrication with 0.1mm kerf-compensated cut paths.', '#3B4248', 0.0, 600, 6)
ON CONFLICT (slug) DO NOTHING;

-- Seed 1 Parameter-Driven Product per Division (each models unlimited size/material/finish combinations)
INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'custom-die-cut-vinyl-label',
  'Custom Parameter Die-Cut Sticker',
  'Configure any width, height, vinyl stock, and protective laminate. Ideal for product packaging, jars, and outdoor gear.',
  12.00, 0.18, 0.0085,
  20, 400, 20, 400, 90, 60,
  FALSE,
  '[{"id":"matte-vinyl","name":"Matte White Vinyl","multiplier":1.0},{"id":"gloss-vinyl","name":"High-Gloss Vinyl","multiplier":1.05},{"id":"clear-bopp","name":"Crystal Clear BOPP","multiplier":1.18},{"id":"kraft-paper","name":"Textured Kraft Paper","multiplier":1.10}]'::jsonb,
  '[{"id":"none","name":"Standard Uncoated","addPerUnit":0},{"id":"uv-matte","name":"UV Matte Lamination","addPerUnit":0.06},{"id":"uv-gloss","name":"UV Gloss Lamination","addPerUnit":0.06}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":100,"discountPct":15},{"minQty":250,"discountPct":24},{"minQty":500,"discountPct":32},{"minQty":1000,"discountPct":40}]'::jsonb,
  '{"bleedMm":3,"safeMarginMm":4,"cornerRadiusMm":2}'::jsonb,
  '{"minFontSize":7,"maxFontSize":48,"allowShrinkToFit":true,"defaultTracking":0}'::jsonb
FROM divisions d WHERE d.slug = 'labels-stickers'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'tyvek-race-bib-pro',
  'Tyvek Variable-Data Race Bib',
  'Waterproof, tear-proof race bibs with automated CSV variable-data merge for bib numbers, runner names, and wave colours.',
  25.00, 0.55, 0.0040,
  140, 300, 100, 240, 210, 150,
  TRUE,
  '[{"id":"tyvek-105","name":"DuPont Tyvek 105gsm","multiplier":1.0},{"id":"tyvek-heavy","name":"Heavyweight Tyvek 140gsm","multiplier":1.22},{"id":"synthetic-poly","name":"Tear-Proof Polyprop","multiplier":1.15}]'::jsonb,
  '[{"id":"4-corner-holes","name":"4 Corner Eyelets","addPerUnit":0.08},{"id":"perforated-tag","name":"Tear-Off Timing Strip","addPerUnit":0.14}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":100,"discountPct":14},{"minQty":250,"discountPct":22},{"minQty":500,"discountPct":30},{"minQty":1000,"discountPct":38}]'::jsonb,
  '{"bleedMm":3,"safeMarginMm":8,"cornerRadiusMm":4}'::jsonb,
  '{"minFontSize":10,"maxFontSize":84,"allowShrinkToFit":true,"defaultTracking":-0.5}'::jsonb
FROM divisions d WHERE d.slug = 'race-event-numbers'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'enduro-mtb-number-board',
  'Enduro & DH MTB Handlebar Board',
  'High-impact rigid number plates with CSV rider number merge, cable-tie slots, and mud-shedding gloss overlaminate.',
  30.00, 1.40, 0.0065,
  150, 260, 140, 240, 200, 180,
  TRUE,
  '[{"id":"pp-800","name":"800µm Rigid Polypropylene","multiplier":1.0},{"id":"polycarb-1mm","name":"1mm Impact Polycarbonate","multiplier":1.35}]'::jsonb,
  '[{"id":"zip-tie-slots","name":"Die-Cut Cable Tie Slots","addPerUnit":0.15},{"id":"mx-overlam","name":"300µm MX Gloss Overlaminate","addPerUnit":0.35}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":50,"discountPct":12},{"minQty":100,"discountPct":20},{"minQty":250,"discountPct":28},{"minQty":500,"discountPct":35}]'::jsonb,
  '{"bleedMm":5,"safeMarginMm":10,"cornerRadiusMm":12}'::jsonb,
  '{"minFontSize":12,"maxFontSize":92,"allowShrinkToFit":true,"defaultTracking":-1}'::jsonb
FROM divisions d WHERE d.slug = 'mtb-boards'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'precision-self-inking-stamp',
  'Precision Laser-Cut Self-Inking Stamp',
  '600 DPI laser-engraved rubber die sized to your exact impression area, built for crisp logos, addresses, and packaging.',
  18.00, 14.50, 0.1200,
  15, 120, 15, 90, 58, 22,
  FALSE,
  '[{"id":"eco-rubber","name":"Laser-Grade Grey Rubber","multiplier":1.0},{"id":"oil-resistant","name":"Oil-Resistant Industrial Rubber","multiplier":1.25}]'::jsonb,
  '[{"id":"black-pad","name":"Black Ink Cartridge","addPerUnit":0},{"id":"blue-pad","name":"Cobalt Blue Ink Cartridge","addPerUnit":0},{"id":"copper-pad","name":"Terracotta Ink Cartridge","addPerUnit":2.50}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":10,"discountPct":10},{"minQty":25,"discountPct":18},{"minQty":50,"discountPct":25}]'::jsonb,
  '{"bleedMm":0,"safeMarginMm":2,"cornerRadiusMm":0}'::jsonb,
  '{"minFontSize":6,"maxFontSize":36,"allowShrinkToFit":true,"defaultTracking":0.2}'::jsonb
FROM divisions d WHERE d.slug = 'stamps'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'custom-industrial-plaque-trophy',
  'Custom UV & Engraved Event Trophy',
  'Bespoke freestanding plaques and event awards with dynamic sizing, variable winner names via CSV, and weighted bases.',
  35.00, 18.00, 0.0450,
  80, 300, 100, 350, 150, 200,
  TRUE,
  '[{"id":"cast-acrylic-10","name":"10mm Clear Cast Acrylic","multiplier":1.0},{"id":"walnut-timber","name":"18mm Solid Walnut","multiplier":1.28},{"id":"brushed-alu","name":"3mm Brushed Aluminium + Base","multiplier":1.40}]'::jsonb,
  '[{"id":"uv-full","name":"Full-Colour UV Direct Print","addPerUnit":3.00},{"id":"laser-etch","name":"Deep Fibre/CO2 Etching","addPerUnit":2.20}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":10,"discountPct":10},{"minQty":25,"discountPct":18},{"minQty":50,"discountPct":26}]'::jsonb,
  '{"bleedMm":2,"safeMarginMm":8,"cornerRadiusMm":3}'::jsonb,
  '{"minFontSize":9,"maxFontSize":44,"allowShrinkToFit":true,"defaultTracking":0.5}'::jsonb
FROM divisions d WHERE d.slug = 'trophies'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO products (
  division_id, slug, name, description,
  base_setup_fee, base_unit_rate, area_rate_per_sqcm,
  min_width_mm, max_width_mm, min_height_mm, max_height_mm, default_width_mm, default_height_mm,
  supports_csv_merge, materials_json, finishes_json, volume_tiers_json, print_zone_json, fitting_rules_json
)
SELECT
  d.id,
  'cnc-laser-cut-panel-tags',
  'Precision Laser-Cut Panels & Tags',
  'Custom-dimensioned architectural tags, machine plates, and retail signage cut with 0.1mm laser precision.',
  22.00, 2.20, 0.0190,
  30, 600, 30, 450, 120, 80,
  TRUE,
  '[{"id":"birch-ply-4","name":"4mm Baltic Birch Ply","multiplier":1.0},{"id":"matte-acrylic-3","name":"3mm Matte Black Acrylic","multiplier":1.20},{"id":"anodised-alu","name":"1.5mm Anodised Aluminium","multiplier":1.45}]'::jsonb,
  '[{"id":"raw-cut","name":"Clean Laser Cut","addPerUnit":0},{"id":"3m-backing","name":"3M 467MP Adhesive Backing","addPerUnit":0.45},{"id":"drilled-holes","name":"4x 3mm Mounting Holes","addPerUnit":0.25}]'::jsonb,
  '[{"minQty":1,"discountPct":0},{"minQty":25,"discountPct":12},{"minQty":100,"discountPct":22},{"minQty":250,"discountPct":30}]'::jsonb,
  '{"bleedMm":0,"safeMarginMm":3,"cornerRadiusMm":2}'::jsonb,
  '{"minFontSize":8,"maxFontSize":54,"allowShrinkToFit":true,"defaultTracking":0.3}'::jsonb
FROM divisions d WHERE d.slug = 'laser-cut-work'
ON CONFLICT (slug) DO NOTHING;

-- Seed Live Work Gallery (real print work examples across all 6 divisions)
INSERT INTO gallery_items (division_id, title, client_type, specs_summary, material, dimensions, swatch_primary, swatch_accent)
SELECT d.id, 'Small-Batch Cold Brew Bottle Labels', 'Specialty Beverage Roaster', 'Roll-wound, waterproof matte vinyl with UV scuff-guard', 'Matte White Vinyl + UV Matte', '85 × 110 mm', '#1B2A26', '#C2592B'
FROM divisions d WHERE d.slug = 'labels-stickers'
UNION ALL
SELECT d.id, 'Peak District 50K Ultra Marathon Bibs', 'Endurance Race Organiser', '1,200 sequentially merged bibs with tear-off timing strip', 'DuPont Tyvek 105gsm', '210 × 150 mm', '#14171A', '#1F4E3D'
FROM divisions d WHERE d.slug = 'race-event-numbers'
UNION ALL
SELECT d.id, 'Alpine Enduro Series Number Plates', 'MTB Gravity Series', 'Mud-resistant 800µm polypropylene with die-cut cable slots', '800µm Rigid Polypropylene', '200 × 180 mm', '#1D2D3E', '#E07A2F'
FROM divisions d WHERE d.slug = 'mtb-boards'
UNION ALL
SELECT d.id, 'Kraft Mailer & Packaging Logo Stamp', 'Artisan Bakery Collective', '600 DPI laser-etched rubber die on terracotta ink pad', 'Laser-Grade Grey Rubber', '58 × 22 mm', '#4A3525', '#C2592B'
FROM divisions d WHERE d.slug = 'stamps'
UNION ALL
SELECT d.id, 'Annual Engineering Excellence Plaques', 'Robotics & Hardware Lab', '10mm optical cast acrylic with UV direct print & walnut base', '10mm Clear Cast Acrylic', '150 × 200 mm', '#1C1E21', '#A8762E'
FROM divisions d WHERE d.slug = 'trophies'
UNION ALL
SELECT d.id, 'Switchgear Serial & Asset Plates', 'Industrial Automation Co.', 'Anodised aluminium tags with 3M industrial backing & etched QR', '1.5mm Anodised Aluminium', '120 × 80 mm', '#2C3136', '#C2592B'
FROM divisions d WHERE d.slug = 'laser-cut-work';

-- Ensure service_role has full access when RLS is enabled via Supabase SQL Editor
GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
