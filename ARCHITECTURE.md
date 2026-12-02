# Architecture & Ambiguity Resolutions

This document records the engineering and product decisions made where the PRD left implementation details open (§ Fin: *"identifying and resolving ambiguity is part of what we are assessing"*).

## 1. Parameter-Driven Catalogue (No SKU Bloat)
- **Decision:** Rather than storing one SKU per dimension, each `products` row defines `min/max_width_mm`, `min/max_height_mm`, `materials_json`, `finishes_json`, `volume_tiers_json`, `print_zone_json`, and `fitting_rules_json`.
- **Benefit:** Adding a 7th division or new material requires only a database row—zero code changes.

## 2. Deterministic Pricing & Tax Model
- **Formula:** `Subtotal (ex VAT) = SetupFee + ((BaseUnitRate + Area_cm2 * AreaRate) * MaterialMultiplier + FinishAdd) * (1 - VolumeDiscount%) * Quantity`.
- **Tax:** 20% VAT (`VAT_RATE = 0.20`) applied transparently; both client and server run `calculatePricing()` so checkout totals are tamper-proof.
- **Xero-Ready Shape:** Every order stores `xero_payload_json` matching Xero's `ACCREC` invoice schema (`AccountCode: "200"`, `TaxType: "OUTPUT2"`), ready for direct Xero API sync.

## 3. Constrained Designer & Shrink-to-Fit Rules
- **Print-Area Clamping:** `clampElementToPrintArea()` enforces `safeMarginMm` boundaries on every coordinate update (client and server) so unprintable artwork cannot be submitted.
- **Variable-Data Fitting:** `computeFittedTypography()` iteratively scales down font size between `minFontSize` and `maxFontSize` and applies horizontal tracking compression when CSV values (e.g., long runner names) exceed their bounding box.

## 4. Approval Gate & Server-Side Print Engine
- **Approval Gate:** `GET /api/admin/orders/[id]/print-pack` returns `409 Conflict` until a `proof_revisions` row for that order has `status = 'APPROVED'`.
- **Print Output:** Uses `pdf-lib` + `jszip` on the server to generate 300–600 DPI vector PDFs with division-specific bleed & crop marks, per-row CSV variable-data PDFs, and `xero_invoice_payload.json` inside `OrderID_ProductType_Date_Output.zip`.
