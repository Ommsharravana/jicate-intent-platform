// API client for Intent Interview Platform
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

const CONFIG_DIR = join(homedir(), '.intent-cli');
const CONFIG_FILE = join(CONFIG_DIR, 'config.json');
const DEFAULT_BASE_URL = 'https://intent-interview-platform.vercel.app';

interface Config {
  baseUrl: string;
  apiKey?: string;
}

function loadConfig(): Config {
  if (!existsSync(CONFIG_FILE)) {
    return { baseUrl: DEFAULT_BASE_URL };
  }
  return JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'));
}

export function saveConfig(config: Partial<Config>): void {
  if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true });
  const existing = loadConfig();
  writeFileSync(CONFIG_FILE, JSON.stringify({ ...existing, ...config }, null, 2));
}

export function getApiKey(): string | null {
  const config = loadConfig();
  return config.apiKey || null;
}

export function getBaseUrl(): string {
  return loadConfig().baseUrl;
}

async function api(path: string, options: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const config = loadConfig();
  const apiKey = config.apiKey;
  if (!apiKey) {
    console.error('\x1b[31mNot logged in. Run: intent login\x1b[0m');
    process.exit(1);
  }

  const url = `${config.baseUrl}${path}`;
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
    throw new Error(`${res.status}: ${error.error || res.statusText}`);
  }

  return res.json();
}

// === API Methods ===

export async function listSolutions(): Promise<unknown> {
  return api('/api/admin/solutions');
}

export async function getSolution(id: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}`);
}

export async function triggerBuild(id: string, buildSpec?: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/build`, {
    method: 'POST',
    body: buildSpec ? { buildSpec } : {},
  });
}

export async function getBuildStatus(id: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/build`);
}

export async function cancelBuild(id: string, jobId: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/build/cancel`, {
    method: 'POST',
    body: { jobId },
  });
}

export async function validateCode(id: string, repoUrl?: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/validate-code`, {
    method: 'POST',
    body: repoUrl ? { repoUrl } : {},
  });
}

export async function getCompliance(id: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/compliance`);
}

export async function sendAmendments(id: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/compliance/send-amendments`, { method: 'POST' });
}

export async function createReview(id: string, previewUrl?: string): Promise<unknown> {
  return api(`/api/admin/solutions/${id}/review`, {
    method: 'POST',
    body: previewUrl ? { previewUrl } : {},
  });
}

export async function getLearnings(status?: string): Promise<unknown> {
  const params = status ? `?status=${status}` : '';
  return api(`/api/admin/learnings${params}`);
}

export async function activateLearning(id: string): Promise<unknown> {
  return api(`/api/admin/learnings/${id}/activate`, { method: 'POST' });
}

export async function extractLearnings(solutionId: string): Promise<unknown> {
  return api('/api/admin/learnings/extract', {
    method: 'POST',
    body: { solutionId },
  });
}
