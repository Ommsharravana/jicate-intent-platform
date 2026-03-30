// Remote MCP Server endpoint — Streamable HTTP transport
// Allows Claude.ai custom connectors and Claude Code to interact with the platform.
//
// Authentication: Bearer token (Supabase access_token or iip_* API key)
// Transport: Streamable HTTP (MCP 2025-03-26 spec)

import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import { validateAccessToken } from '@/lib/mcp/oauth';
import { registerTools } from '@/lib/mcp/tools';

/**
 * Verify the bearer token from the MCP request.
 * Supports both Supabase access tokens and iip_* API keys.
 */
async function verifyToken(
  _req: Request,
  bearerToken?: string
): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;

  // Try iip_* API key first (B2A keys)
  if (bearerToken.startsWith('iip_')) {
    // Import getAdminAuth dynamically to avoid circular deps
    const { getAdminAuth } = await import('@/lib/auth');
    const fakeRequest = new Request('https://localhost', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    const session = await getAdminAuth(fakeRequest);
    if (session) {
      return {
        token: bearerToken,
        clientId: session.user.id,
        scopes: [session.role],
      };
    }
    return undefined;
  }

  // Try Supabase access token
  const userInfo = await validateAccessToken(bearerToken);
  if (userInfo) {
    return {
      token: bearerToken,
      clientId: userInfo.user_id,
      scopes: [userInfo.role],
    };
  }

  return undefined;
}

// Create the base MCP handler
const baseHandler = createMcpHandler(
  (server) => {
    registerTools(server);
  },
  {
    serverInfo: {
      name: 'Intent Interview Platform',
      version: '1.0.0',
    },
  },
  {
    basePath: '/api',
    streamableHttpEndpoint: '/mcp',
    maxDuration: 60,
  }
);

// Wrap with auth (optional — allows unauthenticated tool listing)
const handler = withMcpAuth(baseHandler, verifyToken, {
  required: false,
});

export { handler as GET, handler as POST, handler as DELETE };
