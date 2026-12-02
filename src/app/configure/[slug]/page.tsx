import { notFound } from 'next/navigation';
import { getSupabaseAdmin } from '@/lib/supabase';
import DesignerClient from '@/components/DesignerClient';
import type { Product } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function ConfigurePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ w?: string; h?: string; m?: string; f?: string; q?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;

  const db = getSupabaseAdmin();
  const { data: product } = await db
    .from('products')
    .select('*, division:divisions(*)')
    .eq('slug', slug)
    .single();

  if (!product) {
    notFound();
  }

  return (
    <DesignerClient
      product={product as unknown as Product}
      initialParams={{
        w: query.w ? Number(query.w) : undefined,
        h: query.h ? Number(query.h) : undefined,
        m: query.m,
        f: query.f,
        q: query.q ? Number(query.q) : undefined,
      }}
    />
  );
}
