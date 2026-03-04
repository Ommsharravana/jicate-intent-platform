import { createServerClient as createSupabaseServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, randomBytes } from 'crypto';
import type { User, Session, AuthError } from '@supabase/supabase-js';
import { type PlatformRole, getEffectiveRole } from '@/types/database';
import { createServerClient as createServiceRoleClient } from './supabase';

// Environment validation
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('Missing Supabase environment variables');
}

/**
 * Creates a Supabase client configured for server-side usage with cookie handling.
 * Must be called within a Server Component or Server Action context.
 */
export async function createAuthClient() {
  const cookieStore = await cookies();

  return createSupabaseServerClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from Server Component - cookies are read-only
          // This is expected when the client is used in a Server Component
        }
      },
    },
  });
}

/**
 * Result type for authentication operations
 */
export interface AuthResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Session data returned by getServerSession
 */
export interface ServerSession {
  user: User;
  session: Session;
  role: PlatformRole;
}

/**
 * Gets the current user session from Supabase on the server.
 * Returns null if no session exists or if there's an error.
 *
 * @returns The current session with user data, or null
 */
export async function getServerSession(): Promise<ServerSession | null> {
  try {
    const supabase = await createAuthClient();

    // Use getUser() for server-side auth — verifies with Supabase Auth server
    // that the session hasn't been revoked (unlike getSession which only validates JWT locally)
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return null;
    }

    // Also get the session object for downstream consumers
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return null;
    }

    // Get effective role (checks for Super Admin email first)
    const storedRole = user.user_metadata?.role as PlatformRole | undefined;
    const role = getEffectiveRole(user.email, storedRole);

    return {
      user,
      session,
      role,
    };
  } catch (error) {
    console.error('Unexpected error in getServerSession:', error);
    return null;
  }
}

/**
 * Requires an authenticated user (admin or builder).
 * Redirects to /admin/login if not authenticated.
 *
 * Use this in Server Components or Server Actions that require authentication.
 *
 * @throws Redirects to login page if not authenticated
 * @returns The authenticated session with role
 */
export async function requireAdmin(): Promise<ServerSession> {
  const session = await getServerSession();

  if (!session) {
    redirect('/admin/login');
  }

  return session;
}

/**
 * Requires an authenticated Super Admin user.
 * Redirects to /admin if user is not Super Admin.
 *
 * Use this for super-admin-only operations like creating solutions or managing users.
 *
 * @throws Redirects to login page if not authenticated, or /admin if not super admin
 * @returns The authenticated super admin session
 */
export async function requireSuperAdmin(): Promise<ServerSession> {
  const session = await getServerSession();

  if (!session) {
    redirect('/admin/login');
  }

  if (session.role !== 'superadmin') {
    redirect('/admin?error=superadmin_only');
  }

  return session;
}

/**
 * Requires at least Admin role (admin, jicate_admin, or superadmin).
 * Redirects to /admin if user is only builder (Assigned Only).
 *
 * Use this for operations that require edit access.
 *
 * @throws Redirects to login page if not authenticated, or /admin if builder
 * @returns The authenticated session with at least admin role
 */
export async function requireFullAccess(): Promise<ServerSession> {
  const session = await getServerSession();

  if (!session) {
    redirect('/admin/login');
  }

  if (session.role === 'builder') {
    redirect('/admin?error=full_access_required');
  }

  return session;
}

/**
 * Check if user is Super Admin (for conditional UI rendering)
 */
export function isSuperAdmin(session: ServerSession): boolean {
  return session.role === 'superadmin';
}

/**
 * Check if user has Admin access or higher (admin, jicate_admin, or superadmin)
 */
export function hasFullAccess(session: ServerSession): boolean {
  return session.role === 'superadmin' || session.role === 'jicate_admin' || session.role === 'admin';
}

/**
 * Check if a builder user has access to a specific solution.
 * Admins+ always have access. Builders only have access to assigned solutions.
 */
export async function canAccessSolution(session: ServerSession, solutionId: string): Promise<boolean> {
  if (hasFullAccess(session)) return true;
  if (session.role !== 'builder') return false;
  // Dynamic import to avoid circular dependency (auth.ts ↔ db.ts)
  const { isUserAssignedToSolution } = await import('@/lib/db');
  return isUserAssignedToSolution(session.user.id, solutionId);
}



/**
 * Signs in a user with email and password.
 *
 * @param email - The user's email address
 * @param password - The user's password
 * @returns AuthResult indicating success or failure with error message
 */
export async function signIn(
  email: string,
  password: string
): Promise<AuthResult<ServerSession>> {
  try {
    // Validate inputs
    if (!email || typeof email !== 'string') {
      return { success: false, error: 'Email is required' };
    }

    if (!password || typeof password !== 'string') {
      return { success: false, error: 'Password is required' };
    }

    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail.includes('@')) {
      return { success: false, error: 'Invalid email format' };
    }

    const supabase = await createAuthClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error) {
      return {
        success: false,
        error: mapAuthError(error),
      };
    }

    if (!data.session || !data.user) {
      return { success: false, error: 'Authentication failed' };
    }

    // Get effective role (checks for Super Admin email first)
    const storedRole = data.user.user_metadata?.role as PlatformRole | undefined;
    const role = getEffectiveRole(data.user.email, storedRole);

    return {
      success: true,
      data: {
        user: data.user,
        session: data.session,
        role,
      },
    };
  } catch (error) {
    console.error('Unexpected error in signIn:', error);
    return {
      success: false,
      error: 'An unexpected error occurred. Please try again.',
    };
  }
}

/**
 * Signs out the current user.
 *
 * @returns AuthResult indicating success or failure
 */
export async function signOut(): Promise<AuthResult> {
  try {
    const supabase = await createAuthClient();

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('Sign out error:', error.message);
      return {
        success: false,
        error: 'Failed to sign out. Please try again.',
      };
    }

    return { success: true };
  } catch (error) {
    console.error('Unexpected error in signOut:', error);
    return {
      success: false,
      error: 'An unexpected error occurred. Please try again.',
    };
  }
}

/**
 * Maps Supabase auth errors to user-friendly messages
 */
function mapAuthError(error: AuthError): string {
  const errorMessages: Record<string, string> = {
    'Invalid login credentials': 'Invalid email or password',
    'Email not confirmed': 'Please confirm your email address before signing in',
    'User not found': 'No account found with this email',
    'Invalid email or password': 'Invalid email or password',
    'Too many requests': 'Too many login attempts. Please wait a few minutes.',
    'User already registered': 'An account with this email already exists',
  };

  // Check for known error messages
  for (const [key, message] of Object.entries(errorMessages)) {
    if (error.message.includes(key)) {
      return message;
    }
  }

  // Return sanitized error message (don't expose internal details)
  if (error.message.includes('rate limit')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  if (error.status === 400) {
    return 'Invalid credentials. Please check your email and password.';
  }

  if (error.status === 422) {
    return 'Invalid email format.';
  }

  if (error.status && error.status >= 500) {
    return 'Server error. Please try again later.';
  }

  // Default fallback
  return 'Authentication failed. Please try again.';
}

// ── CSRF: Origin validation for cookie-based auth ────────────────────────

const ALLOWED_ORIGINS = [
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, ''),
  'https://intent-interview-platform.vercel.app',
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://localhost:3001'] : []),
].filter(Boolean) as string[];

/**
 * Validates Origin/Referer header for state-changing requests using cookie auth.
 * Returns true if the request is safe (API key auth, GET, or valid origin).
 */
export function validateCsrf(request: Request): boolean {
  // API key auth bypasses CSRF (no cookies involved)
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer iip_')) return true;

  // GET/HEAD/OPTIONS are safe
  const method = request.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;

  // Check Origin header (preferred)
  const origin = request.headers.get('Origin');
  if (origin) {
    return ALLOWED_ORIGINS.some(allowed => origin === allowed);
  }

  // Fallback: check Referer header (compare origin portion only)
  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      return ALLOWED_ORIGINS.some(allowed => refererOrigin === allowed);
    } catch {
      return false; // Malformed Referer
    }
  }

  // No Origin or Referer = reject (could be cross-site request)
  return false;
}

// ── B2A: API Key Authentication ──────────────────────────────────────────

/**
 * Represents a raw API key DB row for validation purposes.
 * (Distinct from the public ApiKeyRecord in db.ts which omits sensitive fields.)
 */
interface ApiKeyValidationRow {
  id: string;
  key_hash: string;
  key_prefix: string;
  user_id: string;
  role: string;
  name: string;
  is_active: boolean;
  revoked_at: string | null;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

/**
 * Type guard to validate that a DB result is a proper ApiKeyRecord.
 */
function isValidApiKeyRecord(data: unknown): data is ApiKeyValidationRow {
  return (
    data !== null &&
    typeof data === 'object' &&
    'id' in data &&
    'key_hash' in data &&
    'user_id' in data &&
    'is_active' in data
  );
}

/**
 * Generates a new API key with prefix for identification.
 * Returns the raw key (show to user once), hash (store in DB), and prefix (for display).
 */
export function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const rawKey = `iip_${randomBytes(32).toString('hex')}`;
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const keyPrefix = rawKey.slice(0, 12); // "iip_" + first 8 hex chars
  return { rawKey, keyHash, keyPrefix };
}

function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

/**
 * Dual auth: accepts both Bearer API key and cookie-based session.
 * API routes call this instead of getServerSession() for B2A compliance.
 *
 * Priority: Bearer token → cookie session
 */
export async function getAdminAuth(request: Request): Promise<ServerSession | null> {
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    if (token.startsWith('iip_')) {
      const apiKeyResult = await validateApiKeyAuth(token);
      if (apiKeyResult) return apiKeyResult;
      // Invalid/expired key — fall through to cookie auth
    }
  }

  // CSRF check for cookie-based auth on state-changing requests
  if (!validateCsrf(request)) {
    return null;
  }

  return getServerSession();
}

async function validateApiKeyAuth(rawKey: string): Promise<ServerSession | null> {
  try {
    const keyHash = hashApiKey(rawKey);
    const supabase = createServiceRoleClient();

    const { data: keyRecord, error } = await supabase
      .from('admin_api_keys')
      .select('id, key_hash, key_prefix, user_id, role, name, is_active, revoked_at, last_used_at, expires_at, created_at')
      .eq('key_hash', keyHash)
      .eq('is_active', true)
      .single();

    if (error || !isValidApiKeyRecord(keyRecord)) return null;

    // Check expiry (deny access if date is malformed or expired)
    if (keyRecord.expires_at) {
      const expiryDate = new Date(keyRecord.expires_at);
      if (isNaN(expiryDate.getTime()) || expiryDate < new Date()) {
        return null;
      }
    }

    // Update last_used_at (fire and forget — don't block the request)
    // Wrap in Promise.resolve to get a real Promise with .catch (Supabase returns PromiseLike)
    void Promise.resolve(
      supabase
        .from('admin_api_keys')
        .update({ last_used_at: new Date().toISOString() })
        .eq('id', keyRecord.id)
    ).then(({ error: updateError }) => {
      if (updateError) console.error('Failed to update API key last_used_at:', updateError);
    }, () => {});

    // Look up user email and current role for resolution
    const { data: userData } = await supabase.auth.admin.getUserById(keyRecord.user_id);

    // If user was deleted from Auth, deny access — API key should not outlive the user
    if (!userData?.user) return null;

    const email = userData.user.email || '';

    // Use the user's CURRENT role from auth metadata (not the stale key role)
    // This prevents privilege escalation via old API keys after role demotion
    // If currentUserRole is undefined (e.g., intentionally cleared), do NOT fall back to stale key role
    const currentUserRole = userData.user.user_metadata?.role as PlatformRole | undefined;
    const role = getEffectiveRole(email, currentUserRole);

    // Build a minimal User-compatible object for API key auth.
    // We cast to User because the Supabase User type has many optional fields
    // that don't apply to API key auth (phone, identities, factors, etc.).
    const apiKeyUser: Partial<User> & { id: string; email: string; user_metadata: Record<string, unknown> } = {
      id: keyRecord.user_id,
      email,
      user_metadata: { role: currentUserRole },
    };

    // Build a minimal Session-compatible object for API key auth.
    // API key sessions don't have real tokens — these placeholders signal "API key auth".
    const apiKeySession: Partial<Session> & { access_token: string; token_type: string } = {
      access_token: '',
      token_type: 'bearer',
      expires_in: 86400,
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      refresh_token: '',
    };

    return {
      user: apiKeyUser as User,
      session: apiKeySession as Session,
      role,
    };
  } catch (error) {
    console.error('API key validation error:', error);
    return null;
  }
}
