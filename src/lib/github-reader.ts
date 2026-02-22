// GitHub Repository Reader - Fetches repo contents via GitHub REST API for build analysis

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
  url: string;
}

interface GitHubTreeResponse {
  sha: string;
  url: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

interface GitHubRepoInfo {
  default_branch: string;
  full_name: string;
}

export interface RepoContents {
  owner: string;
  repo: string;
  defaultBranch: string;
  fileTree: string[];
  files: Array<{ path: string; content: string }>;
  totalChars: number;
  truncated: boolean;
}

// Parse owner/repo from GitHub URL
export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  const match = url.match(/github\.com\/([\w.-]+)\/([\w.-]+)/);
  if (!match) return null;
  return { owner: match[1], repo: match[2].replace(/\.git$/, '') };
}

// File priority for smart selection
const PRIORITY_PATTERNS: Array<{ priority: number; pattern: RegExp; label: string }> = [
  // P0: Always read
  { priority: 0, pattern: /^package\.json$/, label: 'package.json' },
  { priority: 0, pattern: /schema\.(sql|prisma)$/i, label: 'schema' },
  { priority: 0, pattern: /\.prisma$/i, label: 'prisma' },
  { priority: 0, pattern: /migrations\/.*\.(sql|ts)$/i, label: 'migration' },
  { priority: 0, pattern: /supabase\/.*\.sql$/i, label: 'supabase' },

  // P1: Route/page structure
  { priority: 1, pattern: /\/route\.(ts|js)$/i, label: 'api-route' },
  { priority: 1, pattern: /\/page\.(tsx|jsx|ts|js)$/i, label: 'page' },
  { priority: 1, pattern: /\/layout\.(tsx|jsx|ts|js)$/i, label: 'layout' },
  { priority: 1, pattern: /middleware\.(ts|js)$/i, label: 'middleware' },

  // P2: Core logic
  { priority: 2, pattern: /src\/lib\/.*\.(ts|js)$/i, label: 'lib' },
  { priority: 2, pattern: /src\/types\/.*\.(ts|js)$/i, label: 'types' },
  { priority: 2, pattern: /src\/services\/.*\.(ts|js)$/i, label: 'services' },
  { priority: 2, pattern: /src\/utils\/.*\.(ts|js)$/i, label: 'utils' },
  { priority: 2, pattern: /lib\/.*\.(ts|js)$/i, label: 'lib' },

  // P3: Components (top-level only, skip deeply nested)
  { priority: 3, pattern: /src\/components\/[^/]+\.(tsx|jsx)$/i, label: 'component' },
  { priority: 3, pattern: /components\/[^/]+\.(tsx|jsx)$/i, label: 'component' },
];

// Files/dirs to always skip
const SKIP_PATTERNS = [
  /node_modules\//,
  /\.next\//,
  /\.git\//,
  /dist\//,
  /build\//,
  /\.vercel\//,
  /coverage\//,
  /\.turbo\//,
  /\.(png|jpg|jpeg|gif|svg|ico|webp|mp4|mp3|woff|woff2|ttf|eot)$/i,
  /\.(test|spec)\.(ts|tsx|js|jsx)$/i,
  /__tests__\//,
  /\.env/,
  /lock\.(json|yaml)$/i,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
];

function shouldSkip(path: string): boolean {
  return SKIP_PATTERNS.some(p => p.test(path));
}

function getFilePriority(path: string): number {
  for (const { priority, pattern } of PRIORITY_PATTERNS) {
    if (pattern.test(path)) return priority;
  }
  return 99; // Unmatched files get lowest priority
}

async function githubFetch(url: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'Intent-Interview-Platform',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetch(url, { headers });
}

export async function readGitHubRepo(repoUrl: string): Promise<RepoContents> {
  const parsed = parseGitHubUrl(repoUrl);
  if (!parsed) throw new Error('Invalid GitHub URL');

  const { owner, repo } = parsed;
  const token = process.env.GITHUB_TOKEN || undefined;

  // Get repo info (default branch)
  const repoRes = await githubFetch(`https://api.github.com/repos/${owner}/${repo}`, token);
  if (!repoRes.ok) {
    if (repoRes.status === 404) throw new Error('Repository not found. Check the URL or add a GITHUB_TOKEN for private repos.');
    if (repoRes.status === 403) throw new Error('GitHub API rate limit exceeded. Add a GITHUB_TOKEN env var.');
    throw new Error(`GitHub API error: ${repoRes.status} ${repoRes.statusText}`);
  }

  const repoInfo: GitHubRepoInfo = await repoRes.json();
  const defaultBranch = repoInfo.default_branch;

  // Get file tree
  const treeRes = await githubFetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`,
    token
  );
  if (!treeRes.ok) throw new Error(`Failed to read file tree: ${treeRes.status}`);

  const treeData: GitHubTreeResponse = await treeRes.json();

  // Filter and sort files by priority
  const allFiles = treeData.tree
    .filter(item => item.type === 'blob' && !shouldSkip(item.path))
    .map(item => ({
      path: item.path,
      size: item.size || 0,
      priority: getFilePriority(item.path),
    }))
    .sort((a, b) => a.priority - b.priority || a.size - b.size);

  const fileTree = allFiles.map(f => f.path);

  // Read files up to token budget (~40K chars = ~10K tokens)
  const TOKEN_BUDGET = 40000;
  let totalChars = 0;
  const files: Array<{ path: string; content: string }> = [];
  let truncated = false;

  // Only read files with priority < 99
  const filesToRead = allFiles.filter(f => f.priority < 99);

  for (const file of filesToRead) {
    if (totalChars >= TOKEN_BUDGET) {
      truncated = true;
      break;
    }

    // Skip very large files (>50KB)
    if (file.size > 50000) continue;

    try {
      const contentRes = await githubFetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/${file.path}?ref=${defaultBranch}`,
        token
      );

      // Check rate limit
      const remaining = parseInt(contentRes.headers.get('X-RateLimit-Remaining') || '100');
      if (remaining < 10) {
        truncated = true;
        break;
      }

      if (!contentRes.ok) continue;

      const contentData = await contentRes.json();
      if (contentData.encoding === 'base64' && contentData.content) {
        const decoded = Buffer.from(contentData.content, 'base64').toString('utf-8');

        // Truncate individual files at 5K chars
        const content = decoded.length > 5000
          ? decoded.substring(0, 5000) + '\n... [truncated]'
          : decoded;

        files.push({ path: file.path, content });
        totalChars += content.length;
      }
    } catch {
      // Skip files that fail to fetch
      continue;
    }
  }

  return {
    owner,
    repo,
    defaultBranch,
    fileTree,
    files,
    totalChars,
    truncated,
  };
}
