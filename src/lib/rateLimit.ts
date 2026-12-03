import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const RULES = {
  login: { max: 5, windowMs: 15 * 60 * 1000, window: '15 m' },
  order: { max: 10, windowMs: 10 * 60 * 1000, window: '10 m' },
  waitlist: { max: 5, windowMs: 10 * 60 * 1000, window: '10 m' },
} as const;
type Kind = keyof typeof RULES;

// La integración de Vercel crea KV_REST_API_*; a mano se usan UPSTASH_REDIS_REST_*. fromEnv acepta ambas.
const hasRedis =
  !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) &&
  !!(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
const redis = hasRedis ? Redis.fromEnv() : null;
const limiters = Object.fromEntries(
  (Object.keys(RULES) as Kind[]).map((k) => [
    k,
    redis && new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(RULES[k].max, RULES[k].window), prefix: `rl:${k}` }),
  ])
) as Record<Kind, Ratelimit | null>;

// shortcut: fallback en memoria por instancia (en serverless no se comparte); sólo cubre dev o una caída de Redis.
const mem = new Map<string, { count: number; start: number }>();
function memLimit(key: string, kind: Kind) {
  const { max, windowMs } = RULES[kind];
  const now = Date.now();
  const k = `${kind}:${key}`;
  const e = mem.get(k);
  if (!e || now - e.start >= windowMs) {
    mem.set(k, { count: 1, start: now });
    return { ok: true };
  }
  e.count += 1;
  return e.count > max ? { ok: false, retryAfter: Math.ceil((e.start + windowMs - now) / 1000) } : { ok: true };
}

export async function limit(key: string, kind: Kind): Promise<{ ok: boolean; retryAfter?: number }> {
  const rl = limiters[kind];
  if (rl) {
    try {
      const r = await rl.limit(key);
      return r.success ? { ok: true } : { ok: false, retryAfter: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
    } catch (e) {
      console.error('[rateLimit] Redis falló, uso memoria', e);
    }
  }
  return memLimit(key, kind);
}

export function clientIp(headers: Headers): string {
  return headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
}
