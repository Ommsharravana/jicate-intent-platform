# Intent Interview Platform — MCP Setup Guide

**For JICATE Solutions team members**

This guide shows you how to connect the Intent Interview Platform to your Claude tools, so you can manage clients, trigger builds, run validation, and more — all through natural conversation.

Two options: **Claude.ai** (browser) and **Claude Code** (terminal). You can use both.

---

## Option 1: Connect on Claude.ai (Browser)

### What you need
- A Claude.ai account (Max, Pro, or Team plan)
- Your JICATE admin credentials (the same email/password you use to log into the admin panel)

### Steps

1. **Open Claude.ai** in your browser → [claude.ai](https://claude.ai)

2. **Go to Settings**
   - Click your profile icon (bottom-left corner)
   - Click **Settings**

3. **Find Connectors / Integrations**
   - Look for **"Connectors"**, **"Integrations"**, or **"Custom connectors"** in the left sidebar
   - Click **"Add custom connector"**

4. **Fill in the form**

   | Field | What to enter |
   |-------|--------------|
   | **Name** | `Intent Interview Platform` |
   | **Remote MCP Server URL** | `https://intent-interview-platform.vercel.app/api/mcp` |
   | OAuth Client ID | *(leave empty)* |
   | OAuth Client Secret | *(leave empty)* |

5. **Click "Add"**

6. **Done!** Start a new conversation and try:
   - *"Show me all client solutions"*
   - *"What's the status of Raagam Exports?"*
   - *"How many questions has Papama answered?"*

### First time using a tool

The first time Claude calls a platform tool, you may be asked to approve the tool. Click **"Allow"** (or **"Allow always"** to skip this in future).

If authentication is required, you'll be redirected to log in with your JICATE admin credentials. This is a one-time step.

---

## Option 2: Connect on Claude Code (Terminal)

### What you need
- Claude Code installed on your computer
- A Claude Max or Pro subscription
- Your JICATE API key (ask the Super Admin to create one for you)

### Getting your API key

Ask the Super Admin (director@jkkn.ac.in) to:
1. Go to the admin panel → your profile
2. Create a new API key for you
3. Send you the key (starts with `iip_`)

**Save this key safely — it's shown only once.**

### Setup — Global (works in any project directory)

**Method A: Edit settings file**

Open your Claude Code settings file:

```bash
# Mac/Linux
open ~/.claude/settings.json

# Or edit directly
nano ~/.claude/settings.json
```

Find the `mcpServers` section (or add it if missing). Add:

```json
{
  "mcpServers": {
    "intent-platform": {
      "url": "https://intent-interview-platform.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer iip_YOUR_API_KEY_HERE"
      }
    }
  }
}
```

Replace `iip_YOUR_API_KEY_HERE` with your actual API key.

**Method B: Project-level only**

If you only want the connection in a specific project, create a `.mcp.json` file in that project's root:

```json
{
  "mcpServers": {
    "intent-platform": {
      "url": "https://intent-interview-platform.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer iip_YOUR_API_KEY_HERE"
      }
    }
  }
}
```

### Verify it works

Open Claude Code and type:

```
Show me all client solutions from the intent platform
```

If you see a list of clients, you're connected.

---

## What you can do once connected

### Client Management

| Say this | What happens |
|----------|-------------|
| *"Show me all clients"* | Lists all solutions with status, coverage, question count |
| *"What's the status of [client name]?"* | Full detail: specs, compliance, build history |
| *"Create a new client called [name] with email [email]"* | Creates a new solution |

### Specs & Build Prompts

| Say this | What happens |
|----------|-------------|
| *"Show me the spec for [client]"* | Returns structured JSON or markdown spec |
| *"Get the build prompt for [client]"* | Returns the full build prompt with all synthesis layers |

### Building

| Say this | What happens |
|----------|-------------|
| *"Build the app for [client]"* | Creates a build job — the worker picks it up and builds |
| *"What's the build status for [client]?"* | Shows build history, current status, worker info |

### Validation

| Say this | What happens |
|----------|-------------|
| *"Validate the build for [client]"* | Runs spec-to-code comparison, generates compliance report |
| *"Show me the compliance report for [client]"* | Feature-by-feature compliance breakdown |

### Client Reviews

| Say this | What happens |
|----------|-------------|
| *"Send the preview to [client]"* | Creates a review, notifies client via email + WhatsApp |

### Learning

| Say this | What happens |
|----------|-------------|
| *"Show me the learning patterns"* | Lists gap patterns found across all projects |
| *"Activate learning [id]"* | Injects that pattern as a question in future interviews |

---

## Troubleshooting

### "Tool not found" or no tools appear

- Make sure the URL is exactly: `https://intent-interview-platform.vercel.app/api/mcp`
- No trailing slash
- Check your internet connection

### "Unauthorized" or "Authentication required"

- **Claude.ai**: You'll be asked to log in. Use your admin panel credentials.
- **Claude Code**: Make sure your API key in the settings starts with `iip_` and is correct.

### "Super Admin access required"

Some tools (like managing learnings) require Super Admin role. If you're a builder or regular admin, you won't have access to these.

### Tools are slow

The first call may take a few seconds as the server warms up. Subsequent calls should be faster.

### I changed the settings but nothing happened

Restart Claude Code after changing `settings.json` or `.mcp.json`:
- Close the terminal and open a new one
- Or run `/mcp` in Claude Code to refresh MCP connections

---

## Role Permissions

What you see depends on your role:

| Role | Can do |
|------|--------|
| **Super Admin** | Everything — all clients, all tools, manage learnings |
| **Full Access (Admin)** | Manage assigned clients, trigger builds, run validation |
| **Assigned Only (Builder)** | View assigned clients only, read compliance reports |

---

## Need help?

- **Technical issues**: Ask in the team chat or contact the Super Admin
- **API key problems**: The Super Admin can create a new key for you
- **Feature requests**: Let the team know what tools would be useful

---

*Last updated: March 30, 2026*
