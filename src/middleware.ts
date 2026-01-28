import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Routes that require authentication (pages and API routes)
const PROTECTED_ROUTES = ['/admin', '/api/admin'];

// Routes that should redirect to dashboard if already authenticated
const AUTH_ROUTES = ['/admin/login'];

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
    if (isProtectedRoute && !user) {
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
