import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

// Secret required to decode JWT. Keep synchronized with session.js
const secretKey = process.env.SESSION_SECRET || "anticipos-cacao-super-secret-key-2026";
const encodedKey = new TextEncoder().encode(secretKey);

// 1. Specify protected and public routes
const protectedRoutes = ['/dashboard', '/productores', '/operaciones', '/reportes', '/usuarios'];
const publicRoutes = ['/login'];

export async function middleware(req) {
  // 2. Check if the current route is protected or public
  const path = req.nextUrl.pathname;
  
  // Base dashboard should also route to /productores or /login
  const isProtectedRoute = protectedRoutes.some(route => path.startsWith(route)) || path === '/';
  const isPublicRoute = publicRoutes.some(route => path.startsWith(route));

  // 3. Decrypt the session from the cookie
  const cookie = req.cookies.get('session')?.value;
  let session = null;
  
  if (cookie) {
    try {
      const { payload } = await jwtVerify(cookie, encodedKey, {
        algorithms: ['HS256'],
      });
      session = payload;
    } catch (e) {
      session = null; // Token expired or invalid
    }
  }

  // 4. Redirect to /login if the user is not authenticated
  if (isProtectedRoute && !session) {
    return NextResponse.redirect(new URL('/login', req.nextUrl));
  }

  // 5. Redirect to /dashboard (home) if the user is already authenticated but tries to see /login
  if (isPublicRoute && session && path === '/login') {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl));
  }
  
  // 6. Root path redirect
  if (path === '/' && session) {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl));
  }

  return NextResponse.next();
}

// Routes Middleware should not run on
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.png$).*)'],
};
