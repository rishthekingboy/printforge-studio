import { getSupabaseAdmin } from '@/lib/supabase';
import HomeClient from '@/components/HomeClient';
import type { Division, Product } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let divisions: Division[] = [];
  let products: Product[] = [];
  let gallery: Array<{
    id: string;
    title: string;
    client_type: string;
    specs_summary: string;
    material: string;
    dimensions: string;
    swatch_primary: string;
    swatch_accent: string;
    division?: { slug: string; name: string; accent_color: string };
  }> = [];

  try {
    const db = getSupabaseAdmin();
    const [divRes, prodRes, galRes] = await Promise.all([
      db.from('divisions').select('*').order('sort_order', { ascending: true }),
      db.from('products').select('*, division:divisions(*)').eq('active', true),
      db
        .from('gallery_items')
        .select('*, division:divisions(slug, name, accent_color)')
        .order('created_at', { ascending: false }),
    ]);
    divisions = (divRes.data ?? []) as Division[];
    products = (prodRes.data ?? []) as unknown as Product[];
    gallery = (galRes.data ?? []) as typeof gallery;
  } catch (err) {
    console.error('Home page DB load error:', err);
  }

  return <HomeClient divisions={divisions} products={products} gallery={gallery} />;
}
