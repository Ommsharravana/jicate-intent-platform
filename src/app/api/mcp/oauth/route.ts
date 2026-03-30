// OAuth 2.0 endpoints for MCP authentication
// Handles: authorize, token exchange, refresh, and login redirect
//
// Flow for Claude.ai custom connector:
// 1. Claude.ai redirects to GET /api/mcp/oauth?action=authorize&state=...&redirect_uri=...
// 2. User sees a login form (HTML response) and submits credentials
// 3. POST /api/mcp/oauth with action=token exchanges credentials for tokens
// 4. Response redirects back to Claude.ai with the access token
//
// Flow for Claude Code / B2A:
// POST /api/mcp/oauth with action=token and email/password for direct token exchange

import { NextResponse } from 'next/server';
import { exchangeCredentials, refreshAccessToken, getBaseUrl } from '@/lib/mcp/oauth';

/**
 * GET /api/mcp/oauth — Authorization endpoint
 * Handles the initial OAuth redirect from Claude.ai
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');

  if (action === 'authorize' || action === 'login') {
    const state = searchParams.get('state') || '';
    const redirectUri = searchParams.get('redirect_uri') || '';

    // Return a minimal login page
    const html = buildLoginPage(state, redirectUri);
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  return NextResponse.json(
    { error: 'Invalid action. Use action=authorize to start the OAuth flow.' },
    { status: 400 }
  );
}

/**
 * POST /api/mcp/oauth — Token exchange endpoint
 * Handles credential submission and token refresh
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const contentType = request.headers.get('content-type') || '';
    let body: Record<string, string>;

    if (contentType.includes('application/x-www-form-urlencoded')) {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries()) as Record<string, string>;
    } else {
      body = await request.json();
    }

    const { action, email, password, refresh_token, state, redirect_uri } = body;

    // Token exchange: email + password -> access token
    if (action === 'token' || action === 'login') {
      if (!email || !password) {
        if (redirect_uri) {
          // Re-show login page with error
          const html = buildLoginPage(state || '', redirect_uri, 'Email and password are required.');
          return new Response(html, {
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return NextResponse.json(
          { error: 'Email and password are required' },
          { status: 400 }
        );
      }

      const result = await exchangeCredentials(email, password);

      if ('error' in result) {
        if (redirect_uri) {
          const html = buildLoginPage(state || '', redirect_uri, result.error);
          return new Response(html, {
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return NextResponse.json(
          { error: result.error },
          { status: 401 }
        );
      }

      // If redirect_uri is set, redirect back to Claude.ai with the token
      if (redirect_uri) {
        const callbackUrl = new URL(redirect_uri);
        callbackUrl.searchParams.set('access_token', result.access_token);
        callbackUrl.searchParams.set('token_type', 'bearer');
        callbackUrl.searchParams.set('expires_in', String(result.expires_in));
        if (state) {
          callbackUrl.searchParams.set('state', state);
        }

        return Response.redirect(callbackUrl.toString(), 302);
      }

      // Direct token exchange (for Claude Code / API clients)
      return NextResponse.json({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        token_type: 'bearer',
        expires_in: result.expires_in,
      });
    }

    // Token refresh
    if (action === 'refresh') {
      if (!refresh_token) {
        return NextResponse.json(
          { error: 'refresh_token is required' },
          { status: 400 }
        );
      }

      const result = await refreshAccessToken(refresh_token);

      if ('error' in result) {
        return NextResponse.json(
          { error: result.error },
          { status: 401 }
        );
      }

      return NextResponse.json({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        token_type: 'bearer',
        expires_in: result.expires_in,
      });
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "token" or "refresh".' },
      { status: 400 }
    );
  } catch (error) {
    console.error('[MCP OAuth] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Builds a minimal, clean login page for the OAuth flow.
 * This is what Claude.ai users see when they connect the MCP server.
 */
function buildLoginPage(state: string, redirectUri: string, errorMessage?: string): string {
  const baseUrl = getBaseUrl();
  const actionUrl = `${baseUrl}/api/mcp/oauth`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign in - Intent Interview Platform</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1rem;
    }
    .card {
      background: white;
      border-radius: 12px;
      box-shadow: 0 4px 6px -1px rgba(0,0,0,.1), 0 2px 4px -2px rgba(0,0,0,.1);
      padding: 2rem;
      max-width: 400px;
      width: 100%;
    }
    h1 {
      font-size: 1.25rem;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 0.25rem;
    }
    p.subtitle {
      color: #64748b;
      font-size: 0.875rem;
      margin-bottom: 1.5rem;
    }
    .error {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      padding: 0.75rem;
      border-radius: 8px;
      margin-bottom: 1rem;
      font-size: 0.875rem;
    }
    label {
      display: block;
      font-size: 0.875rem;
      font-weight: 500;
      color: #374151;
      margin-bottom: 0.25rem;
    }
    input[type="email"],
    input[type="password"] {
      display: block;
      width: 100%;
      padding: 0.625rem 0.75rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-size: 0.875rem;
      margin-bottom: 1rem;
      outline: none;
      transition: border-color 0.15s;
    }
    input:focus {
      border-color: #3b82f6;
      box-shadow: 0 0 0 3px rgba(59,130,246,.1);
    }
    button {
      display: block;
      width: 100%;
      padding: 0.625rem;
      background: #3b82f6;
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s;
    }
    button:hover { background: #2563eb; }
    .footer {
      text-align: center;
      margin-top: 1rem;
      font-size: 0.75rem;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sign in to continue</h1>
    <p class="subtitle">Use your admin credentials to connect Claude to the Intent Interview Platform.</p>
    ${errorMessage ? `<div class="error">${escapeHtml(errorMessage)}</div>` : ''}
    <form method="POST" action="${escapeHtml(actionUrl)}">
      <input type="hidden" name="action" value="login">
      <input type="hidden" name="state" value="${escapeHtml(state)}">
      <input type="hidden" name="redirect_uri" value="${escapeHtml(redirectUri)}">
      <label for="email">Email</label>
      <input type="email" id="email" name="email" required autofocus placeholder="you@example.com">
      <label for="password">Password</label>
      <input type="password" id="password" name="password" required placeholder="Your password">
      <button type="submit">Sign in</button>
    </form>
    <div class="footer">Intent Interview Platform by JICATE</div>
  </div>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
