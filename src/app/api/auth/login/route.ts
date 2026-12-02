import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ensureDemoUsers, getSupabaseAdmin } from '@/lib/supabase';
import { setSessionCookie, signSessionToken } from '@/lib/auth';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  try {
    await ensureDemoUsers();
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password format.' }, { status: 400 });
    }

    const db = getSupabaseAdmin();
    const { data: user, error } = await db
      .from('profiles')
      .select('id, email, password_hash, full_name, role, company_name')
      .eq('email', parsed.data.email.toLowerCase())
      .single();

    if (error || !user) {
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    const sessionUser = {
      userId: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role === 'admin' ? ('admin' as const) : ('customer' as const),
    };

    const token = await signSessionToken(sessionUser);
    await setSessionCookie(token);

    return NextResponse.json({
      user: {
        ...sessionUser,
        companyName: user.company_name,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Login failed' },
      { status: 500 }
    );
  }
}
