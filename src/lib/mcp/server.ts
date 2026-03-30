// MCP Server definition for the Intent Interview Platform
// Exposes 12 tools for JICATE staff to manage solutions via Claude.ai or Claude Code

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerTools } from './tools';

/**
 * Creates and configures the MCP server instance.
 * Called by mcp-handler for each session.
 */
export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'Intent Interview Platform',
    version: '1.0.0',
  });

  registerTools(server);

  return server;
}
