import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { signToken, COOKIE_NAME } from '@/lib/auth';
import { clientIp, limit } from '@/lib/rateLimit';
import { readJson, route } from '@/lib/validate';

export const runtime = 'nodejs';

const sha256 = (s: string) => createHash('sha256').update(s).digest();

export const POST = route(async (req: NextRequest) => {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !process.env.ADMIN_SECRET) {
    console.error('[login] faltan ADMIN_PASSWORD o ADMIN_SECRET');
    return NextResponse.json({ error: 'Login no configurado' }, { status: 500 });
  }

  // Cuenta todos los intentos (también los buenos): más simple y no depende de resetear el contador
  const rl = await limit(clientIp(req.headers), 'login');
  if (!rl.ok) {
    const mins = Math.ceil((rl.retryAfter ?? 900) / 60);
    return NextResponse.json(
      { error: `Demasiados intentos. Probá de nuevo en ${mins} min.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter ?? 900) } }
    );
  }

  const { password } = await readJson(req);
  if (typeof password !== 'string' || password.length > 500) {
    return NextResponse.json({ error: 'Contraseña inválida' }, { status: 400 });
  }

  // Hash a largo fijo para que timingSafeEqual no filtre el largo de la contraseña
  if (!timingSafeEqual(sha256(password), sha256(expected))) {
    return NextResponse.json({ error: 'Contraseña incorrecta' }, { status: 401 });
  }

  const token = await signToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8, // 8 horas
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
});
