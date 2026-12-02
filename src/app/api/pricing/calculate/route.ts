import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { calculatePricing } from '@/lib/pricing-engine';
import type { Product } from '@/lib/types';

const CalcSchema = z.object({
  productId: z.string().uuid(),
  widthMm: z.number().optional(),
  heightMm: z.number().optional(),
  orientation: z.enum(['landscape', 'portrait']).optional(),
  materialId: z.string().optional(),
  finishId: z.string().optional(),
  quantity: z.number().int().min(1).max(100000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CalcSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid pricing parameters' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: product, error } = await db
      .from('products')
      .select('*, division:divisions(*)')
      .eq('id', parsed.data.productId)
      .single();

    if (error || !product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const pricing = calculatePricing(product as unknown as Product, parsed.data);
    return NextResponse.json({ pricing });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Pricing calculation failed' },
      { status: 500 }
    );
  }
}
