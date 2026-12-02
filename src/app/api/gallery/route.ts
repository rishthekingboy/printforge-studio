import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const divisionSlug = searchParams.get('division');

    const db = getSupabaseAdmin();
    let query = db
      .from('gallery_items')
      .select('*, division:divisions(slug, name, accent_color)')
      .order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) throw error;

    const items = divisionSlug
      ? (data ?? []).filter((item) => item.division?.slug === divisionSlug)
      : data ?? [];

    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch gallery' },
      { status: 500 }
    );
  }
}
