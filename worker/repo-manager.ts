/**
 * Repo Manager — Clone, create, and push repos via `gh` and `git` CLI.
 *
 * Runs standalone (Node.js) on the worker machine.
 * Requires `gh` CLI authenticated with access to Ommsharravana repos,
 * and `git` configured with push access.
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';

/** Options for cloneOrCreateRepo */
interface RepoOptions {
  repoUrl?: string | null;
  repoName: string;
  repoOwner?: string;
  workDir: string;
}

/** Result from cloneOrCreateRepo */
interface RepoResult {
  repoUrl: string;
  localPath: string;
  created: boolean;
}

/**
 * Clone an existing repo, or create a new one if no repoUrl is provided.
 *
 * - If `repoUrl` is set and the repo exists, clones it.
 * - If `repoUrl` is not set, creates a new private repo via `gh repo create`.
 * - Returns the local path and the final repo URL.
 */
export function cloneOrCreateRepo(options: RepoOptions): RepoResult {
  const { repoUrl, repoName, repoOwner = 'Ommsharravana', workDir } = options;
  const localPath = path.join(workDir, repoName);

  // If the local path already exists, pull latest instead of re-cloning
  if (existsSync(path.join(localPath, '.git'))) {
    console.log(`[repo-manager] Repo already cloned at ${localPath}, pulling latest...`);
    try {
      exec(`git -C "${localPath}" pull --rebase`);
    } catch (err) {
      // Pull may fail on empty repo or diverged branch — not fatal
      console.warn(`[repo-manager] Pull failed (may be empty repo):`, (err as Error).message);
    }
    const finalUrl = repoUrl || `https://github.com/${repoOwner}/${repoName}`;
    return { repoUrl: finalUrl, localPath, created: false };
  }

  if (repoUrl) {
    // Clone existing repo
    console.log(`[repo-manager] Cloning ${repoUrl} into ${localPath}...`);
    exec(`git clone "${repoUrl}" "${localPath}"`);
    return { repoUrl, localPath, created: false };
  }

  // Create a new repo
  const fullName = `${repoOwner}/${repoName}`;
  console.log(`[repo-manager] Creating new repo: ${fullName}...`);

  try {
    exec(`gh repo create "${fullName}" --private --clone --description "Auto-built from Intent Interview Platform" "${localPath}"`);
  } catch (err) {
    // gh repo create --clone may fail if it already exists on GitHub but wasn't cloned locally
    const msg = (err as Error).message;
    if (msg.includes('already exists')) {
      console.log(`[repo-manager] Repo already exists on GitHub, cloning instead...`);
      const url = `https://github.com/${fullName}`;
      exec(`git clone "${url}" "${localPath}"`);
      return { repoUrl: url, localPath, created: false };
    }
    throw err;
  }

  const finalUrl = `https://github.com/${fullName}`;
  return { repoUrl: finalUrl, localPath, created: true };
}

/**
 * Stage all changes, commit, and push to the remote.
 *
 * Returns the commit SHA of the new commit, or null if there was nothing to commit.
 */
export function pushChanges(workDir: string, commitMessage: string): string | null {
  console.log(`[repo-manager] Pushing changes from ${workDir}...`);

  // Stage all files
  exec(`git -C "${workDir}" add -A`);

  // Check if there's anything to commit
  try {
    exec(`git -C "${workDir}" diff --cached --quiet`);
    // If the above succeeds (exit code 0), there's nothing staged
    console.log(`[repo-manager] No changes to commit.`);
    return null;
  } catch {
    // There are staged changes — this is the expected path
  }

  // Commit
  exec(`git -C "${workDir}" commit -m "${commitMessage.replace(/"/g, '\\"')}"`);

  // Push (set upstream on first push)
  try {
    exec(`git -C "${workDir}" push`);
  } catch {
    // First push on a new repo — set upstream
    exec(`git -C "${workDir}" push -u origin main`);
  }

  // Get commit SHA
  const sha = exec(`git -C "${workDir}" rev-parse HEAD`).trim();
  console.log(`[repo-manager] Pushed commit: ${sha}`);
  return sha;
}

/**
 * Deploy a project to Vercel preview using the Vercel CLI.
 *
 * The CLI must already be authenticated on the machine.
 * Returns the preview URL, or empty string if extraction fails.
 */
export function deployToVercel(workDir: string, projectName: string): string {
  console.log(`[repo-manager] Deploying ${projectName} to Vercel preview...`);
  const result = execSync(
    `vercel deploy --yes --cwd "${workDir}" 2>&1`,
    { encoding: 'utf-8', timeout: 300_000 } // 5 minute timeout for deploy
  );
  // Extract preview URL from output (vercel CLI prints the URL on its own line)
  const urlMatch = result.match(/https:\/\/[^\s]+\.vercel\.app/);
  const url = urlMatch ? urlMatch[0] : '';
  if (url) {
    console.log(`[repo-manager] Deployed to: ${url}`);
  } else {
    console.warn(`[repo-manager] Could not extract preview URL from Vercel output:\n${result}`);
  }
  return url;
}

/**
 * Get the current HEAD commit SHA of the local repo.
 */
export function getCurrentSha(workDir: string): string | null {
  try {
    return exec(`git -C "${workDir}" rev-parse HEAD`).trim();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function exec(cmd: string): string {
  return execSync(cmd, {
    encoding: 'utf-8',
    timeout: 120_000, // 2 minute timeout for git operations
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}
