import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getSupabaseAdmin } from '@/lib/supabase';
import { setSessionCookie, signSessionToken } from '@/lib/auth';

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().min(2, 'Full name is required'),
  companyName: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();
    const email = parsed.data.email.toLowerCase();
    const { data: existing } = await db
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const { data: created, error } = await db
      .from('profiles')
      .insert({
        email,
        password_hash: passwordHash,
        full_name: parsed.data.fullName,
        company_name: parsed.data.companyName || null,
        role: 'customer',
      })
      .select('id, email, full_name, role, company_name')
      .single();

    if (error || !created) {
      throw new Error(error?.message || 'Could not create user');
    }

    const sessionUser = {
      userId: created.id,
      email: created.email,
      fullName: created.full_name,
      role: 'customer' as const,
    };
    const token = await signSessionToken(sessionUser);
    await setSessionCookie(token);

    return NextResponse.json({ user: sessionUser }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration failed' },
      { status: 500 }
    );
  }
}
