// Proxy ka "verified user id" header: bahar se nakli header kabhi andar nahi jaana chahiye,
// aur header sirf tab set ho jab Supabase ne asli user verify kiya ho.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

let mockUser: { id: string } | null = null;
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: mockUser } }) } }),
}));

import { proxy, config } from '../proxy';

const FORWARD = 'x-middleware-request-x-mgp-verified-uid';
const FAKE = 'owner-uid-from-attacker';

function req(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost${path}`, { headers: { 'x-mgp-verified-uid': FAKE, ...headers } });
}
const forwardedUid = (res: Response) => res.headers.get(FORWARD);

describe('proxy verified-uid header', () => {
  beforeEach(() => { mockUser = null; });

  it('no login + protected page: redirect to /login, fake header goes nowhere', async () => {
    const res = await proxy(req('/g/abc/expenses'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login');
    expect(forwardedUid(res)).toBeNull();
  });

  it('no login + public page (/venues, /login): fake header is stripped, not forwarded', async () => {
    for (const p of ['/venues', '/venues/some-garden', '/login']) {
      const res = await proxy(req(p));
      expect(res.status).toBe(200);
      expect(forwardedUid(res)).toBeNull();
      expect(res.headers.get('x-middleware-override-headers') ?? '').not.toContain('x-mgp-verified-uid');
    }
  });

  it('logged in: header carries the id Supabase verified, never the attacker value', async () => {
    mockUser = { id: 'real-staff-uid' };
    for (const headers of <Record<string, string>[]>[{}, { rsc: '1' }, { 'next-action': 'abc', 'content-type': 'text/plain' }, { 'next-router-prefetch': '1' }]) {
      const res = await proxy(req('/g/abc/expenses', headers));
      expect(forwardedUid(res)).toBe('real-staff-uid');
    }
  });

  it('matcher only skips static/PWA files that contain no pages or routes', () => {
    const re = new RegExp('^' + config.matcher[0] + '$');
    for (const p of ['/g/abc', '/g/abc/export', '/gardens', '/venues', '/login', '/', '/api/x']) expect(re.test(p)).toBe(true);
    for (const p of ['/_next/static/a.js', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png', '/favicon.ico']) expect(re.test(p)).toBe(false);
  });
});
