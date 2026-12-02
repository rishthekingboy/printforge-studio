import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';

let cachedAdminClient: SupabaseClient | null = null;
let demoUsersSeeded = false;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supports modern Supabase Secret Key (`sb_secret_...`) as well as legacy `service_role`
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !secretKey) {
    throw new Error(
      'Missing Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY).'
    );
  }

  cachedAdminClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return cachedAdminClient;
}

/**
 * Idempotently provisions the mandatory demo customer & admin accounts
 * so evaluators can log in immediately after running supabase/schema.sql.
 */
export async function ensureDemoUsers(): Promise<void> {
  if (demoUsersSeeded) return;
  try {
    const db = getSupabaseAdmin();
    const { data: existing } = await db
      .from('profiles')
      .select('email')
      .in('email', ['customer@printforge.demo', 'admin@printforge.demo']);

    const existingEmails = new Set((existing ?? []).map((r) => r.email));

    const toInsert = [];
    if (!existingEmails.has('customer@printforge.demo')) {
      toInsert.push({
        email: 'customer@printforge.demo',
        password_hash: await bcrypt.hash('Customer123!', 10),
        full_name: 'Avery Mercer',
        role: 'customer',
        company_name: 'Peak Trail Running Club',
        account_tier: 'standard',
      });
    }
    if (!existingEmails.has('admin@printforge.demo')) {
      toInsert.push({
        email: 'admin@printforge.demo',
        password_hash: await bcrypt.hash('Admin123!', 10),
        full_name: 'Samira Vance (Production Lead)',
        role: 'admin',
        company_name: 'PrintForge Studio',
        account_tier: 'internal',
      });
    }

    if (toInsert.length > 0) {
      await db.from('profiles').insert(toInsert);
    }
    demoUsersSeeded = true;
  } catch (err) {
    console.error('Demo user auto-seed warning:', err);
  }
}
