/**
 * Build Worker — Main entry point for the standalone build worker.
 *
 * Connects to Supabase, subscribes to build_jobs table for pending jobs,
 * and orchestrates: clone -> build -> push -> update status.
 *
 * Run with: `node worker/build-worker.js`
 *
 * Required environment variables:
 *   SUPABASE_URL          — Supabase project URL
 *   SUPABASE_SERVICE_ROLE_KEY — Service role key (full access)
 *   WORKER_WORK_DIR       — (optional) Directory for cloning repos (default: /tmp/build-worker)
 */

import { createClient, RealtimeChannel } from '@supabase/supabase-js';
import os from 'os';
import path from 'path';
import { mkdirSync, existsSync } from 'fs';
import { cloneOrCreateRepo, pushChanges, deployToVercel } from './repo-manager';
import { executeBuild, cancelBuild, BuildProgress } from './build-executor';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WORK_DIR = process.env.WORKER_WORK_DIR || path.join(os.tmpdir(), 'build-worker');
const HEARTBEAT_INTERVAL_MS = 30_000; // 30 seconds
const LOG_UPDATE_INTERVAL_MS = 10_000; // Update build_log every 10s

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[worker] Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

// Create Supabase client with service role (bypasses RLS)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Unique worker ID: hostname + PID
const WORKER_ID = `${os.hostname()}-${process.pid}`;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let isProcessing = false;
let currentJobId: string | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let logUpdateTimer: ReturnType<typeof setInterval> | null = null;
let pendingLogBuffer = '';
let shuttingDown = false;
let channel: RealtimeChannel | null = null;

// ---------------------------------------------------------------------------
// Heartbeat
// ---------------------------------------------------------------------------

async function sendHeartbeat(status: 'idle' | 'building' | 'offline') {
  try {
    await supabase.from('worker_heartbeats').upsert({
      id: WORKER_ID,
      last_seen: new Date().toISOString(),
      hostname: os.hostname(),
      status,
    });
  } catch (err) {
    console.error('[worker] Heartbeat error:', (err as Error).message);
  }
}

function startHeartbeat() {
  sendHeartbeat('idle');
  heartbeatTimer = setInterval(() => {
    sendHeartbeat(isProcessing ? 'building' : 'idle');
  }, HEARTBEAT_INTERVAL_MS);
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Log Buffer — batched writes to Supabase
// ---------------------------------------------------------------------------

async function flushLog(jobId: string) {
  if (!pendingLogBuffer) return;
  const logChunk = pendingLogBuffer;
  pendingLogBuffer = '';

  try {
    // Append to existing build_log
    const { data: current } = await supabase
      .from('build_jobs')
      .select('build_log')
      .eq('id', jobId)
      .single();

    const existingLog = current?.build_log || '';
    await supabase
      .from('build_jobs')
      .update({
        build_log: existingLog + logChunk,
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId);
  } catch (err) {
    console.error('[worker] Log flush error:', (err as Error).message);
  }
}

function startLogUpdater(jobId: string) {
  logUpdateTimer = setInterval(() => flushLog(jobId), LOG_UPDATE_INTERVAL_MS);
}

function stopLogUpdater() {
  if (logUpdateTimer) {
    clearInterval(logUpdateTimer);
    logUpdateTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Job Processing
// ---------------------------------------------------------------------------

async function claimJob(jobId: string): Promise<boolean> {
  // Optimistic locking: only claim if still pending
  const { data, error } = await supabase
    .from('build_jobs')
    .update({
      status: 'building',
      worker_id: WORKER_ID,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .eq('status', 'pending')
    .select()
    .single();

  if (error || !data) return false;
  return true;
}

async function processJob(job: {
  id: string;
  solution_id: string;
  build_spec: string | null;
  repo_url: string | null;
  repo_owner: string;
  repo_name: string | null;
}) {
  if (!job.build_spec) {
    await updateJobStatus(job.id, 'failed', 'No build spec provided');
    return;
  }

  isProcessing = true;
  currentJobId = job.id;
  pendingLogBuffer = '';

  const repoName = job.repo_name || `intent-build-${job.solution_id.slice(0, 8)}`;

  try {
    // Ensure work directory exists
    if (!existsSync(WORK_DIR)) {
      mkdirSync(WORK_DIR, { recursive: true });
    }

    // Step 1: Clone or create repo
    console.log(`[worker] Job ${job.id}: Cloning/creating repo...`);
    const { repoUrl, localPath, created } = cloneOrCreateRepo({
      repoUrl: job.repo_url,
      repoName,
      repoOwner: job.repo_owner || 'Ommsharravana',
      workDir: WORK_DIR,
    });

    // Update job with repo URL
    await supabase
      .from('build_jobs')
      .update({
        repo_url: repoUrl,
        repo_name: repoName,
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    if (created) {
      pendingLogBuffer += `[repo] Created new repo: ${repoUrl}\n`;
    } else {
      pendingLogBuffer += `[repo] Cloned existing repo: ${repoUrl}\n`;
    }

    // Start log batching
    startLogUpdater(job.id);

    // Step 2: Run build via Claude Code CLI
    console.log(`[worker] Job ${job.id}: Starting build...`);
    const onProgress = (event: BuildProgress) => {
      const line = `[${event.type}] ${event.message}\n`;
      pendingLogBuffer += line;

      // Also log to console for monitoring
      if (event.type === 'status' || event.type === 'error') {
        console.log(`[worker] Job ${job.id}: ${event.message}`);
      }
    };

    const buildResult = await executeBuild(job.build_spec, localPath, onProgress);

    // Stop log batching and flush final log
    stopLogUpdater();
    await flushLog(job.id);

    // Check if job was cancelled during build
    const { data: jobStatus } = await supabase
      .from('build_jobs')
      .select('status')
      .eq('id', job.id)
      .single();

    if (jobStatus?.status === 'cancelled') {
      console.log(`[worker] Job ${job.id}: Cancelled during build.`);
      isProcessing = false;
      currentJobId = null;
      return;
    }

    if (!buildResult.success) {
      await updateJobStatus(
        job.id,
        'failed',
        buildResult.error || 'Build failed after all retry attempts',
        buildResult.attempts,
      );
      isProcessing = false;
      currentJobId = null;
      return;
    }

    // Step 3: Push changes
    console.log(`[worker] Job ${job.id}: Pushing changes...`);
    const commitSha = pushChanges(localPath, `build: auto-build from Intent Interview Platform

Solution: ${job.solution_id}
Worker: ${WORKER_ID}
Attempts: ${buildResult.attempts}`);

    // Step 4: Auto-deploy to Vercel preview
    let previewUrl: string | null = null;
    try {
      const url = deployToVercel(localPath, repoName);
      if (url) {
        previewUrl = url;
        pendingLogBuffer += `[deploy] Deployed to preview: ${url}\n`;
        console.log(`[worker] Job ${job.id}: Deployed to preview: ${url}`);
      }
    } catch (deployError) {
      const deployMsg = (deployError as Error).message;
      pendingLogBuffer += `[deploy] Warning: Preview deploy failed: ${deployMsg}. Build succeeded but preview not available.\n`;
      console.warn(`[worker] Job ${job.id}: Preview deploy failed (non-fatal): ${deployMsg}`);
      // Non-fatal — build still succeeded
    }

    // Flush deploy log
    await flushLog(job.id);

    // Step 5: Update job status to completed
    await supabase
      .from('build_jobs')
      .update({
        status: 'completed',
        commit_sha: commitSha,
        repo_url: repoUrl,
        ...(previewUrl ? { preview_url: previewUrl } : {}),
        retry_count: buildResult.attempts - 1,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    // Step 6: Sync repository_url back to the solution record
    if (repoUrl && job.solution_id) {
      try {
        await supabase
          .from('intent_solutions')
          .update({ repository_url: repoUrl })
          .eq('id', job.solution_id);
        console.log(`[worker] Job ${job.id}: Synced repository_url to solution ${job.solution_id}`);
      } catch (syncErr) {
        console.warn(`[worker] Job ${job.id}: Failed to sync repository_url: ${(syncErr as Error).message}`);
        // Non-fatal — build job itself is already marked completed
      }
    }

    console.log(`[worker] Job ${job.id}: Build completed successfully! Commit: ${commitSha}`);
  } catch (err) {
    const errorMsg = (err as Error).message;
    console.error(`[worker] Job ${job.id}: Fatal error:`, errorMsg);

    stopLogUpdater();
    pendingLogBuffer += `\n[FATAL] ${errorMsg}\n`;
    await flushLog(job.id);

    await updateJobStatus(job.id, 'failed', errorMsg);
  } finally {
    isProcessing = false;
    currentJobId = null;
  }
}

async function updateJobStatus(
  jobId: string,
  status: 'completed' | 'failed',
  error?: string,
  retryCount?: number,
) {
  await supabase
    .from('build_jobs')
    .update({
      status,
      error: error || null,
      retry_count: retryCount ?? 0,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId);
}

// ---------------------------------------------------------------------------
// Poll for pending jobs (fallback + initial check)
// ---------------------------------------------------------------------------

async function checkPendingJobs() {
  if (isProcessing || shuttingDown) return;

  const { data: jobs, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (error || !jobs || jobs.length === 0) return;

  const job = jobs[0];
  console.log(`[worker] Found pending job: ${job.id}`);

  const claimed = await claimJob(job.id);
  if (!claimed) {
    console.log(`[worker] Job ${job.id} was claimed by another worker.`);
    return;
  }

  console.log(`[worker] Claimed job: ${job.id}`);
  await processJob(job);
}

// ---------------------------------------------------------------------------
// Supabase Realtime Subscription
// ---------------------------------------------------------------------------

function subscribeToJobs() {
  channel = supabase
    .channel('build-jobs-worker')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'build_jobs',
        filter: 'status=eq.pending',
      },
      async (payload) => {
        if (isProcessing || shuttingDown) {
          console.log(`[worker] New job ${payload.new.id} received but worker is busy.`);
          return;
        }

        console.log(`[worker] New pending job detected: ${payload.new.id}`);
        const claimed = await claimJob(payload.new.id);
        if (claimed) {
          console.log(`[worker] Claimed job: ${payload.new.id}`);
          await processJob(payload.new as {
            id: string;
            solution_id: string;
            build_spec: string | null;
            repo_url: string | null;
            repo_owner: string;
            repo_name: string | null;
          });
        }
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'build_jobs',
      },
      async (payload) => {
        // Detect cancellation of our current job
        if (
          payload.new.id === currentJobId &&
          payload.new.status === 'cancelled'
        ) {
          console.log(`[worker] Job ${currentJobId} cancelled, stopping build...`);
          cancelBuild();
        }
      },
    )
    .subscribe((status) => {
      console.log(`[worker] Realtime subscription status: ${status}`);
    });
}

// ---------------------------------------------------------------------------
// Graceful Shutdown
// ---------------------------------------------------------------------------

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`\n[worker] Received ${signal}, shutting down gracefully...`);

  // Stop accepting new jobs
  if (channel) {
    supabase.removeChannel(channel);
    channel = null;
  }

  // If a job is running, cancel it
  if (currentJobId) {
    console.log(`[worker] Cancelling active job: ${currentJobId}`);
    cancelBuild();
    // Wait a moment for the build to stop
    await new Promise(resolve => setTimeout(resolve, 2000));
    // Mark job as failed (not cancelled — that's for admin-initiated cancellation)
    await updateJobStatus(currentJobId, 'failed', `Worker shutdown (${signal})`);
  }

  // Mark worker as offline
  stopHeartbeat();
  await sendHeartbeat('offline');

  console.log('[worker] Shutdown complete.');
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('===================================');
  console.log(' Intent Interview Platform');
  console.log(' Build Worker');
  console.log('===================================');
  console.log(`Worker ID: ${WORKER_ID}`);
  console.log(`Work Dir:  ${WORK_DIR}`);
  console.log(`Supabase:  ${SUPABASE_URL}`);
  console.log('');

  // Start heartbeat
  startHeartbeat();

  // Subscribe to realtime updates
  subscribeToJobs();

  // Check for any pending jobs that were created before we started
  await checkPendingJobs();

  console.log('[worker] Listening for build jobs...');

  // Periodic poll as fallback (in case realtime misses something)
  setInterval(() => {
    if (!isProcessing && !shuttingDown) {
      checkPendingJobs();
    }
  }, 60_000); // Check every 60 seconds
}

main().catch((err) => {
  console.error('[worker] Fatal startup error:', err);
  process.exit(1);
});
