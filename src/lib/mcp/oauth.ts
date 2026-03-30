// OAuth 2.0 flow for MCP authentication using Supabase auth
// Allows Claude.ai custom connectors and Claude Code to authenticate with existing admin credentials.

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Get the public-facing base URL for the platform.
 * Used to construct OAuth redirect URLs.
 */
export function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:3000';
}

/**
 * Build the authorization URL for the OAuth flow.
 * Redirects the user to Supabase auth to sign in, then back to our callback.
 */
export function buildAuthorizeUrl(state: string, redirectUri: string): string {
  // Use Supabase's built-in OAuth/PKCE flow
  // We redirect to our own login page which handles Supabase auth
  const params = new URLSearchParams({
    state,
    redirect_uri: redirectUri,
  });

  return `${getBaseUrl()}/api/mcp/oauth?action=login&${params.toString()}`;
}

/**
 * Exchange email/password credentials for a Supabase session.
 * This is the token exchange step of the OAuth flow.
 */
export async function exchangeCredentials(
  email: string,
  password: string
): Promise<{ access_token: string; refresh_token: string; expires_in: number } | { error: string }> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session) {
    return { error: error?.message || 'Authentication failed' };
  }

  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
  };
}

/**
 * Refresh an expired access token using a refresh token.
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ access_token: string; refresh_token: string; expires_in: number } | { error: string }> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.session) {
    return { error: error?.message || 'Token refresh failed' };
  }

  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
  };
}

/**
 * Validate an access token and return the user info.
 * Used by the MCP auth middleware to verify requests.
 */
export async function validateAccessToken(
  accessToken: string
): Promise<{ user_id: string; email: string; role: string } | null> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error || !data.user) {
    return null;
  }

  return {
    user_id: data.user.id,
    email: data.user.email || '',
    role: (data.user.user_metadata?.role as string) || 'builder',
  };
}
