import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { requireRole } from '@/lib/auth';

export async function GET() {
  try {
    const session = await requireRole(['customer', 'admin']);
    const db = getSupabaseAdmin();

    const { data, error } = await db
      .from('saved_designs')
      .select('*, product:products(id, slug, name, division:divisions(name, slug))')
      .eq('user_id', session.userId)
      .order('updated_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ designs: data ?? [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load designs';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

const SaveDesignSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().min(2),
  config: z.record(z.string(), z.unknown()),
  canvasElements: z.array(z.record(z.string(), z.unknown())).default([]),
  uploadedFileName: z.string().nullable().optional(),
  uploadedFileData: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireRole(['customer', 'admin']);
    const body = await req.json();
    const parsed = SaveDesignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid design payload' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('saved_designs')
      .insert({
        user_id: session.userId,
        product_id: parsed.data.productId,
        name: parsed.data.name,
        config_json: parsed.data.config,
        canvas_json: parsed.data.canvasElements,
        uploaded_file_name: parsed.data.uploadedFileName ?? null,
        uploaded_file_data: parsed.data.uploadedFileData ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    return NextResponse.json({ design: data }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save design';
    const status = msg === 'UNAUTHORIZED' ? 401 : msg === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
