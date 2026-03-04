import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { checkRateLimitAsync, RATE_LIMITS, type RateLimitConfig } from '@/lib/rate-limit';

// Routes that require authentication (pages and API routes)
const PROTECTED_ROUTES = ['/admin', '/api/admin'];

// Routes that should redirect to dashboard if already authenticated
const AUTH_ROUTES = ['/admin/login'];

// AI endpoint path suffixes that hit the Anthropic API (expensive)
const AI_ENDPOINT_SUFFIXES = ['/deep-dive', '/synthesize', '/analyze-build', '/pricing', '/validate-build-prompt'];

// Auth endpoint prefixes
const AUTH_ENDPOINT_PREFIXES = ['/api/admin/auth', '/admin/login'];

/**
 * Determines the rate limit config for a given request.
 * Returns null for requests that should not be rate-limited (e.g., GET reads).
 */
function getRateLimitConfig(pathname: string, method: string): RateLimitConfig | null {
  // AI endpoints — POST only (these call Anthropic API)
  if (method === 'POST' && pathname.startsWith('/api/admin/solutions/')) {
    const isAiEndpoint = AI_ENDPOINT_SUFFIXES.some(suffix => pathname.endsWith(suffix));
    if (isAiEndpoint) return RATE_LIMITS.ai_endpoint;
  }

  // Auth endpoints — all methods
  const isAuthEndpoint = AUTH_ENDPOINT_PREFIXES.some(prefix => pathname.startsWith(prefix));
  if (isAuthEndpoint) return RATE_LIMITS.auth_endpoint;

  // Other API write endpoints — POST/PATCH/DELETE only
  if (pathname.startsWith('/api/') && ['POST', 'PATCH', 'DELETE'].includes(method)) {
    return RATE_LIMITS.write_endpoint;
  }

  return null;
}

/**
 * Extract a rate limit key from the request (IP-based for middleware).
 */
function getRateLimitKey(request: NextRequest, pathname: string): string {
  // Use IP address as the key; fall back to a generic key if unavailable
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'unknown';
  // Namespace by endpoint type so limits don't collide
  if (AI_ENDPOINT_SUFFIXES.some(suffix => pathname.endsWith(suffix))) {
    // Per-endpoint rate limiting so different AI operations don't share buckets
    const suffix = AI_ENDPOINT_SUFFIXES.find(s => pathname.endsWith(s)) || 'ai';
    return `ai:${suffix}:${ip}`;
  }
  if (AUTH_ENDPOINT_PREFIXES.some(prefix => pathname.startsWith(prefix))) {
    return `auth:${ip}`;
  }
  return `api:${ip}`;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip non-protected routes early
  const isProtectedRoute = PROTECTED_ROUTES.some(
    (route) => pathname.startsWith(route) && !AUTH_ROUTES.includes(pathname)
  );
  const isAuthRoute = AUTH_ROUTES.some((route) => pathname === route);

  if (!isProtectedRoute && !isAuthRoute) {
    return NextResponse.next();
  }

  // ── Rate Limiting ────────────────────────────────────────────────────────
  const method = request.method.toUpperCase();
  const rateLimitConfig = getRateLimitConfig(pathname, method);

  // Track rate limit result so we can attach headers to the final response
  let rateLimitResult: { allowed: boolean; remaining: number; resetAt: number } | null = null;

  if (rateLimitConfig) {
    const rateLimitKey = getRateLimitKey(request, pathname);
    rateLimitResult = await checkRateLimitAsync(rateLimitKey, rateLimitConfig);

    if (!rateLimitResult.allowed) {
      const retryAfterSec = Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000);
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(retryAfterSec),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(rateLimitResult.resetAt),
          },
        }
      );
    }
  }

  // ── CSRF Protection (defense-in-depth) ────────────────────────────────────
  // Validate Origin/Referer for state-changing requests to admin API endpoints.
  // API key requests bypass CSRF (no cookies involved).
  // Route handlers also check CSRF via getAdminAuth(), this is an extra layer.
  const hasApiKey = request.headers.get('Authorization')?.startsWith('Bearer iip_');

  if (
    pathname.startsWith('/api/admin/') &&
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) &&
    !hasApiKey  // API key auth doesn't use cookies, no CSRF risk
  ) {
    const origin = request.headers.get('Origin');
    const referer = request.headers.get('Referer');

    const allowedOrigins = [
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, ''),
      'https://intent-interview-platform.vercel.app',
      ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://localhost:3001'] : []),
    ].filter(Boolean) as string[];

    let csrfValid = false;
    if (origin) {
      csrfValid = allowedOrigins.some(allowed => origin === allowed);
    } else if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        csrfValid = allowedOrigins.some(allowed => refererOrigin === allowed);
      } catch {
        csrfValid = false;
      }
    }
    // If neither Origin nor Referer header present, reject (could be cross-site)

    if (!csrfValid) {
      return NextResponse.json(
        { error: 'CSRF validation failed' },
        { status: 403 }
      );
    }
  }

  // Create response to potentially modify cookies
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // Validate environment variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase environment variables in middleware');
    // Allow request to proceed - server components will handle the error
    return response;
  }

  try {
    // Create Supabase client with cookie handling
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Update request cookies for downstream handlers
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          // Create new response with updated cookies
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });

          // Set cookies on the response
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    // Refresh session if it exists (updates cookies automatically)
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      console.error('Middleware auth error:', error.message);
    }

    // Handle protected routes - block unauthenticated access
    // Skip cookie auth check for API key requests — route handlers validate via getAdminAuth()
    if (isProtectedRoute && !user && !hasApiKey) {
      // API routes get 401 JSON; pages get redirected to login
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        );
      }

      const loginUrl = new URL('/admin/login', request.url);

      // Preserve the original URL as redirect parameter
      if (pathname !== '/admin') {
        loginUrl.searchParams.set('redirect', pathname);
      }

      loginUrl.searchParams.set('message', 'Please sign in to continue');

      return NextResponse.redirect(loginUrl);
    }

    // Handle auth routes - redirect to dashboard if already authenticated
    if (isAuthRoute && user) {
      let redirectTo = request.nextUrl.searchParams.get('redirect') || '/admin';
      // Prevent open redirect: only allow relative paths starting with /
      if (!redirectTo.startsWith('/') || redirectTo.startsWith('//')) {
        redirectTo = '/admin';
      }
      return NextResponse.redirect(new URL(redirectTo, request.url));
    }

    // Attach rate limit headers to successful responses
    if (rateLimitResult) {
      response.headers.set('X-RateLimit-Remaining', String(rateLimitResult.remaining));
      response.headers.set('X-RateLimit-Reset', String(rateLimitResult.resetAt));
    }

    return response;
  } catch (error) {
    console.error('Unexpected middleware error:', error);

    // On error, allow access to auth routes but block protected routes
    if (isProtectedRoute) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        );
      }
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('error', 'session_error');
      return NextResponse.redirect(loginUrl);
    }

    return response;
  }
}

// Configure which routes the middleware runs on
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files (images, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
