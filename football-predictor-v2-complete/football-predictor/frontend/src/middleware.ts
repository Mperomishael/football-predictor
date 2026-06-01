// ============================================================
// NEXT.JS MIDDLEWARE — Route protection
// Protects /dashboard and /admin routes
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const ACCESS_SECRET = new TextEncoder().encode(
  process.env.JWT_ACCESS_SECRET || 'fallback-dev-secret-change-in-production'
);

const PUBLIC_ROUTES = ['/auth/login', '/auth/register', '/api/auth/login', '/api/auth/register'];
const PROTECTED_PREFIXES = ['/dashboard', '/admin'];
const ADMIN_PREFIXES = ['/admin', '/api/admin'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public routes
  if (PUBLIC_ROUTES.some(r => pathname.startsWith(r))) {
    return NextResponse.next();
  }

  // Allow public API routes
  if (pathname.startsWith('/api/auth/')) {
    return NextResponse.next();
  }

  // Check if route needs protection
  const needsAuth = PROTECTED_PREFIXES.some(p => pathname.startsWith(p));
  const needsAdmin = ADMIN_PREFIXES.some(p => pathname.startsWith(p));

  if (!needsAuth && !needsAdmin) return NextResponse.next();

  // Get token from cookie or Authorization header
  const token =
    req.cookies.get('access_token')?.value ||
    req.headers.get('authorization')?.replace('Bearer ', '');

  if (!token) {
    // API routes return 401, page routes redirect
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/auth/login', req.url));
  }

  try {
    const { payload } = await jwtVerify(token, ACCESS_SECRET);

    // Admin route check
    if (needsAdmin && !['ADMIN', 'SUPER_ADMIN'].includes(payload.role as string)) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }

    // Attach user info to headers for downstream use
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-user-id', payload.userId as string);
    requestHeaders.set('x-user-role', payload.role as string);
    requestHeaders.set('x-user-email', payload.email as string);

    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Token expired' }, { status: 401 });
    }
    const res = NextResponse.redirect(new URL('/auth/login', req.url));
    res.cookies.delete('access_token');
    return res;
  }
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/admin/:path*',
    '/api/predictions/:path*',
    '/api/fixtures/:path*',
    '/api/odds/:path*',
    '/api/slips/:path*',
    '/api/history/:path*',
    '/api/analytics/:path*',
    '/api/admin/:path*',
    '/api/results/:path*',
  ],
};
