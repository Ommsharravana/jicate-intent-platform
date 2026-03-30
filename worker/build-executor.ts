/**
 * Build Executor — Spawns Claude Code CLI to build apps from specs.
 *
 * Uses `claude -p "..." --cwd /path --output-format stream-json` for headless
 * code generation. Auto-retries up to 3 times with progressively simpler
 * instructions.
 *
 * Runs standalone (Node.js) on the worker machine.
 * Requires Claude Code CLI installed and authenticated (Max subscription).
 */

import { spawn, ChildProcess } from 'child_process';

/** Progress event emitted during build */
export interface BuildProgress {
  type: 'status' | 'log' | 'file' | 'error' | 'complete';
  message: string;
  timestamp: string;
  attempt?: number;
}

/** Result of a build execution */
export interface BuildResult {
  success: boolean;
  log: string;
  error?: string;
  attempts: number;
}

/** Callback for progress events */
export type OnProgress = (event: BuildProgress) => void;

// Maximum number of retry attempts
const MAX_ATTEMPTS = 3;

// Retry instruction prefixes (attempt 2 and 3 prepend these to the spec)
const RETRY_PREFIXES: Record<number, string> = {
  2: `IMPORTANT: The previous build attempt failed. Focus on getting a working build. Skip polish, edge cases, and advanced features. Get the core functionality working first, then we can iterate.\n\n`,
  3: `CRITICAL: Two previous attempts failed. Build the MINIMUM VIABLE version of each feature. One page per feature, basic CRUD only. No animations, no advanced patterns, no optimization. Just make it work.\n\n`,
};

/**
 * Execute a build using Claude Code CLI.
 *
 * @param buildSpec - The full build prompt/spec to send to Claude Code
 * @param workDir - The working directory (cloned repo) to build in
 * @param onProgress - Optional callback for streaming progress updates
 * @returns BuildResult with success status, log, and error info
 */
export async function executeBuild(
  buildSpec: string,
  workDir: string,
  onProgress?: OnProgress,
): Promise<BuildResult> {
  let fullLog = '';
  let lastError = '';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prefix = RETRY_PREFIXES[attempt] || '';
    const prompt = prefix + buildSpec;

    emitProgress(onProgress, {
      type: 'status',
      message: `Build attempt ${attempt}/${MAX_ATTEMPTS}...`,
      attempt,
    });

    try {
      const result = await runClaudeCode(prompt, workDir, (event) => {
        fullLog += event.message + '\n';
        emitProgress(onProgress, { ...event, attempt });
      });

      if (result.success) {
        emitProgress(onProgress, {
          type: 'complete',
          message: `Build completed successfully on attempt ${attempt}.`,
          attempt,
        });
        return {
          success: true,
          log: fullLog,
          attempts: attempt,
        };
      }

      // Build returned non-zero or had errors
      lastError = result.error || 'Unknown build error';
      fullLog += `\n--- ATTEMPT ${attempt} FAILED: ${lastError} ---\n\n`;

      emitProgress(onProgress, {
        type: 'error',
        message: `Attempt ${attempt} failed: ${lastError}`,
        attempt,
      });
    } catch (err) {
      lastError = (err as Error).message;
      fullLog += `\n--- ATTEMPT ${attempt} EXCEPTION: ${lastError} ---\n\n`;

      emitProgress(onProgress, {
        type: 'error',
        message: `Attempt ${attempt} exception: ${lastError}`,
        attempt,
      });
    }
  }

  // All attempts failed
  emitProgress(onProgress, {
    type: 'error',
    message: `Build failed after ${MAX_ATTEMPTS} attempts. Last error: ${lastError}`,
  });

  return {
    success: false,
    log: fullLog,
    error: lastError,
    attempts: MAX_ATTEMPTS,
  };
}

// ---------------------------------------------------------------------------
// Internal: Run a single Claude Code CLI invocation
// ---------------------------------------------------------------------------

interface ClaudeResult {
  success: boolean;
  error?: string;
}

// Active child process — can be killed for cancellation
let activeProcess: ChildProcess | null = null;

/**
 * Kill the active Claude Code process (for cancellation).
 * Returns true if a process was killed, false if nothing was running.
 */
export function cancelBuild(): boolean {
  if (activeProcess && !activeProcess.killed) {
    activeProcess.kill('SIGTERM');
    // Give it 5s to clean up, then force kill
    setTimeout(() => {
      if (activeProcess && !activeProcess.killed) {
        activeProcess.kill('SIGKILL');
      }
    }, 5000);
    return true;
  }
  return false;
}

function runClaudeCode(
  prompt: string,
  workDir: string,
  onEvent: OnProgress,
): Promise<ClaudeResult> {
  return new Promise((resolve, reject) => {
    // Spawn claude CLI with streaming JSON output
    const proc = spawn('claude', [
      '-p', prompt,
      '--output-format', 'stream-json',
    ], {
      cwd: workDir,
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    activeProcess = proc;

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data: Buffer) => {
      const chunk = data.toString();
      stdout += chunk;

      // Parse streaming JSON lines
      const lines = chunk.split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          // Claude Code stream-json emits various event types
          if (event.type === 'assistant' && event.message?.content) {
            for (const block of event.message.content) {
              if (block.type === 'text') {
                onEvent({
                  type: 'log',
                  message: block.text,
                  timestamp: new Date().toISOString(),
                });
              } else if (block.type === 'tool_use') {
                // Tool use events show what Claude is doing
                const toolName = block.name || 'unknown';
                const toolInput = typeof block.input === 'object'
                  ? (block.input.command || block.input.file_path || JSON.stringify(block.input).slice(0, 200))
                  : '';
                onEvent({
                  type: 'status',
                  message: `[${toolName}] ${toolInput}`,
                  timestamp: new Date().toISOString(),
                });
              }
            }
          } else if (event.type === 'result') {
            // Final result event
            onEvent({
              type: 'status',
              message: `Build result: ${event.subtype || 'done'}`,
              timestamp: new Date().toISOString(),
            });
          }
        } catch {
          // Not valid JSON — log as raw output
          if (line.trim()) {
            onEvent({
              type: 'log',
              message: line.trim(),
              timestamp: new Date().toISOString(),
            });
          }
        }
      }
    });

    proc.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      activeProcess = null;

      if (code === 0) {
        resolve({ success: true });
      } else {
        const errorMsg = stderr.trim() || `Process exited with code ${code}`;
        resolve({ success: false, error: errorMsg });
      }
    });

    proc.on('error', (err) => {
      activeProcess = null;
      reject(new Error(`Failed to spawn claude CLI: ${err.message}`));
    });

    // Close stdin so Claude Code knows there's no interactive input
    proc.stdin.end();
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function emitProgress(onProgress: OnProgress | undefined, event: Omit<BuildProgress, 'timestamp'> & { timestamp?: string }) {
  if (onProgress) {
    onProgress({
      ...event,
      timestamp: event.timestamp || new Date().toISOString(),
    });
  }
}
