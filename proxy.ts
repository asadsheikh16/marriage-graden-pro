// proxy.ts — (Next 16 mein middleware.ts ka naya naam). Har request par login session refresh karta hai,
// aur login ke bina kisi bhi page par nahi jaane deta (sirf /login aur /venues chhodkar).
// Change: file middleware.ts se proxy.ts hui, function ka naam proxy hua. Logic same hai.

import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const UID_HEADER = 'x-mgp-verified-uid';

export async function proxy(req: NextRequest) {
  // Speed: yahin Supabase se user verify hota hai. Verified id request header me jaati hai taaki page ko
  // wahi check dobara na karna pade. Bahar se aaya hua header pehle hata dete hain (koi nakli id nahi bhej sakta).
  req.headers.delete(UID_HEADER);
  let res = NextResponse.next({ request: req });
  const cookiesToSet: { name: string; value: string; options: CookieOptions }[] = [];

  const sb = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(list: { name: string; value: string; options: CookieOptions }[]) {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          cookiesToSet.push(...list);
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data: { user } } = await sb.auth.getUser();
  if (user) {
    req.headers.set(UID_HEADER, user.id);
    res = NextResponse.next({ request: req });
    // session refresh se jo cookies set hui thi unhe naye response par wapas lagao
    for (const c of cookiesToSet) res.cookies.set(c.name, c.value, c.options);
  }
  // /login aur public venue pages (/venues) bina login ke khule hain
  const isPublic = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/venues');
  if (!user && !isPublic) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  return res;
}

export const config = {
  // PWA files (manifest, service worker, icons) ko login check se bahar rakho,
  // warna install/offline kaam nahi karta.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/).*)'],
};
