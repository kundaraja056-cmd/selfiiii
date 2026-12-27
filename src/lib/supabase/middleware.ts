import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  getOwnerEmail,
  getSupabasePublicConfig,
  isAuthorizedOwnerEmail,
} from './config';

const PUBLIC_PATHS = [
  '/login',
  '/auth/callback',
  '/offline',
  '/manifest.webmanifest',
  '/sw.js',
  '/favicon.svg',
];

const PUBLIC_API_PREFIXES = ['/api/auth/magic-link', '/api/auth/signout', '/api/health'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith('/icons/')) return true;
  if (pathname.startsWith('/_next/')) return true;
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (pathname === '/manifest.json' || pathname === '/manifest.webmanifest' || pathname === '/sw.js') {
    return NextResponse.next({ request });
  }

  const cfg = getSupabasePublicConfig();
  const isApi = pathname.startsWith('/api/');

  if (!cfg) {
    if (isPublicPath(pathname)) {
      return NextResponse.next({ request });
    }
    if (isApi) {
      return NextResponse.json(
        {
          error:
            'Supabase is not configured. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), and OWNER_EMAIL.',
        },
        { status: 503 },
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('reason', 'setup_required');
    return NextResponse.redirect(loginUrl);
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const ownerConfigured = Boolean(getOwnerEmail());

  if (user && ownerConfigured && !isAuthorizedOwnerEmail(user.email)) {
    await supabase.auth.signOut();
    if (isApi) {
      return NextResponse.json(
        { error: 'Access denied. This private wardrobe belongs to a single configured owner.' },
        { status: 403 },
      );
    }
    const deniedUrl = request.nextUrl.clone();
    deniedUrl.pathname = '/login';
    deniedUrl.searchParams.set('error', 'owner_only');
    const redirectResp = NextResponse.redirect(deniedUrl);
    response.cookies.getAll().forEach((c) => redirectResp.cookies.set(c));
    return redirectResp;
  }

  if (isPublicPath(pathname)) {
    if (pathname === '/login' && user && ownerConfigured && isAuthorizedOwnerEmail(user.email)) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = '/';
      homeUrl.search = '';
      return NextResponse.redirect(homeUrl);
    }
    return response;
  }

  if (!user) {
    if (isApi) {
      return NextResponse.json(
        { error: 'Authentication required. Sign in via magic link.' },
        { status: 401 },
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (!ownerConfigured) {
    if (isApi) {
      return NextResponse.json(
        { error: 'OWNER_EMAIL must be configured on the server for single-owner access control.' },
        { status: 503 },
      );
    }
    const setupUrl = request.nextUrl.clone();
    setupUrl.pathname = '/login';
    setupUrl.searchParams.set('reason', 'owner_email_missing');
    return NextResponse.redirect(setupUrl);
  }

  return response;
}
