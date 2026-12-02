import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { data: divisions, error: divErr } = await db
      .from('divisions')
      .select('*')
      .order('sort_order', { ascending: true });
    if (divErr) throw divErr;

    const { data: products, error: prodErr } = await db
      .from('products')
      .select('*, division:divisions(*)')
      .eq('active', true)
      .order('created_at', { ascending: true });
    if (prodErr) throw prodErr;

    return NextResponse.json({ divisions: divisions ?? [], products: products ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load catalog' },
      { status: 500 }
    );
  }
}

const CreateProductSchema = z.object({
  divisionId: z.string().uuid(),
  slug: z.string().min(3),
  name: z.string().min(3),
  description: z.string().min(10),
  baseSetupFee: z.number().min(0),
  baseUnitRate: z.number().min(0.01),
  areaRatePerSqcm: z.number().min(0),
  minWidthMm: z.number().int().min(10),
  maxWidthMm: z.number().int().max(2000),
  minHeightMm: z.number().int().min(10),
  maxHeightMm: z.number().int().max(2000),
  supportsCsvMerge: z.boolean().default(false),
});

export async function POST(req: Request) {
  try {
    await requireRole(['admin']);
    const body = await req.json();
    const parsed = CreateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid product payload' },
        { status: 400 }
      );
    }

    const p = parsed.data;
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('products')
      .insert({
        division_id: p.divisionId,
        slug: p.slug,
        name: p.name,
        description: p.description,
        base_setup_fee: p.baseSetupFee,
        base_unit_rate: p.baseUnitRate,
        area_rate_per_sqcm: p.areaRatePerSqcm,
        min_width_mm: p.minWidthMm,
        max_width_mm: p.maxWidthMm,
        min_height_mm: p.minHeightMm,
        max_height_mm: p.maxHeightMm,
        default_width_mm: Math.round((p.minWidthMm + p.maxWidthMm) / 2),
        default_height_mm: Math.round((p.minHeightMm + p.maxHeightMm) / 2),
        supports_csv_merge: p.supportsCsvMerge,
        materials_json: [{ id: 'standard', name: 'Standard Stock', multiplier: 1.0 }],
        finishes_json: [{ id: 'none', name: 'Standard Finish', addPerUnit: 0 }],
        volume_tiers_json: [
          { minQty: 1, discountPct: 0 },
          { minQty: 100, discountPct: 15 },
          { minQty: 500, discountPct: 30 },
        ],
        print_zone_json: { bleedMm: 3, safeMarginMm: 4, cornerRadiusMm: 2 },
        fitting_rules_json: { minFontSize: 8, maxFontSize: 64, allowShrinkToFit: true, defaultTracking: 0 },
      })
      .select('*, division:divisions(*)')
      .single();

    if (error) throw error;
    return NextResponse.json({ product: data }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create product';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
