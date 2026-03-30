'use client';

/**
 * BuildProgress — Polling-based build progress (replaces Supabase Realtime
 * which was blocked by RLS on build_jobs).
 *
 * Usage:
 *   <BuildProgress solution={selectedSolution} buildJobId={jobId} onClose={() => ...} />
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import type { BuildJob, BuildJobStatus } from '@/types/database';

interface Solution {
  id: string;
  name: string;
}

interface BuildProgressProps {
  solution: Solution;
  buildJobId?: string;
  onClose: () => void;
  onBuildComplete?: (build: BuildJob) => void;
}

function statusLabel(status: BuildJobStatus): string {
  switch (status) {
    case 'pending': return 'Queued — waiting for worker';
    case 'building': return 'Building...';
    case 'completed': return 'Build completed';
    case 'failed': return 'Build failed';
    case 'cancelled': return 'Build cancelled';
  }
}

function useElapsedTimer(startedAt: string | null, isActive: boolean): string {
  const [elapsed, setElapsed] = useState('0s');

  useEffect(() => {
    if (!startedAt || !isActive) return;
    const tick = () => {
      const secs = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
      if (secs < 60) setElapsed(`${secs}s`);
      else setElapsed(`${Math.floor(secs / 60)}m ${secs % 60}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt, isActive]);

  return elapsed;
}

export default function BuildProgress({
  solution,
  buildJobId,
  onClose,
  onBuildComplete,
}: BuildProgressProps) {
  const [build, setBuild] = useState<BuildJob | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const isActive = build?.status === 'pending' || build?.status === 'building';
  const elapsed = useElapsedTimer(build?.started_at ?? null, isActive);

  // Auto-scroll log to bottom
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [build?.build_log]);

  // Initial fetch
  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      const builds: BuildJob[] = data.builds || [];
      const target = buildJobId
        ? builds.find(b => b.id === buildJobId) ?? builds[0]
        : builds[0];
      if (target) setBuild(target);
    } catch {
      // ignore
    }
  }, [solution.id, buildJobId]);

  useEffect(() => {
    fetchLatest();
  }, [fetchLatest]);

  // Poll the build status API every 3 seconds while building
  useEffect(() => {
    if (!solution.id) return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/admin/solutions/${solution.id}/build`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = await res.json();
        const builds: BuildJob[] = data.builds || [];
        const target = buildJobId
          ? (builds.find((b: BuildJob) => b.id === buildJobId) ?? builds[0])
          : builds[0];
        if (!target) return;
        setBuild(prev => {
          // Only fire onBuildComplete when transitioning to terminal state
          if (
            prev?.status !== target.status &&
            (target.status === 'completed' || target.status === 'failed') &&
            onBuildComplete
          ) {
            onBuildComplete(target);
          }
          return target;
        });
      } catch {
        // ignore transient errors
      }
    };

    // Poll immediately, then every 3s while active
    poll();
    const interval = setInterval(async () => {
      // Re-check isActive inside interval using a fresh fetch
      const res = await fetch(`/api/admin/solutions/${solution.id}/build`, {
        credentials: 'include',
      }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      const builds: BuildJob[] = data.builds || [];
      const target = buildJobId
        ? (builds.find((b: BuildJob) => b.id === buildJobId) ?? builds[0])
        : builds[0];
      if (!target) return;
      setBuild(prev => {
        if (
          prev?.status !== target.status &&
          (target.status === 'completed' || target.status === 'failed') &&
          onBuildComplete
        ) {
          onBuildComplete(target);
        }
        return target;
      });
      if (
        target.status === 'completed' ||
        target.status === 'failed' ||
        target.status === 'cancelled'
      ) {
        clearInterval(interval);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [solution.id, buildJobId, onBuildComplete]);

  async function handleCancel() {
    setError(null);
    setCancelling(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build/cancel`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to cancel');
        return;
      }
      setBuild(prev => prev ? { ...prev, status: 'cancelled' } : prev);
    } catch {
      setError('Network error.');
    } finally {
      setCancelling(false);
    }
  }

  const statusColor: Record<BuildJobStatus, string> = {
    pending: 'text-yellow-600',
    building: 'text-blue-600',
    completed: 'text-green-600',
    failed: 'text-red-600',
    cancelled: 'text-gray-500',
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Build Progress</h2>
          <p className="text-sm text-gray-500 mt-0.5">{solution.name}</p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
        >
          &times;
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Status bar */}
      {build ? (
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            {isActive && (
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
            )}
            <span className={`text-sm font-semibold ${statusColor[build.status]}`}>
              {statusLabel(build.status)}
            </span>
          </div>
          {isActive && (
            <span className="text-sm text-gray-500 font-mono">Elapsed: {elapsed}</span>
          )}
          {build.retry_count > 0 && (
            <span className="text-xs text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
              Retry #{build.retry_count}
            </span>
          )}
          {build.commit_sha && (
            <span className="text-xs font-mono text-gray-400">
              commit {build.commit_sha.slice(0, 7)}
            </span>
          )}
          {build.worker_id && (
            <span className="text-xs text-gray-400">
              worker: {build.worker_id}
            </span>
          )}
        </div>
      ) : (
        <div className="text-sm text-gray-400">Loading build status...</div>
      )}

      {/* Build log */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm font-medium text-gray-700">Build Log</label>
          {isActive && (
            <span className="text-xs text-blue-500 animate-pulse">Live</span>
          )}
        </div>
        <div
          ref={logRef}
          className="bg-gray-900 text-gray-100 font-mono text-xs rounded-md p-4 h-72 overflow-y-auto whitespace-pre-wrap leading-relaxed"
        >
          {build?.build_log ? (
            build.build_log
          ) : build?.status === 'pending' ? (
            <span className="text-gray-500">Waiting for a worker to pick up this job...</span>
          ) : (
            <span className="text-gray-500">No log output yet.</span>
          )}
        </div>
      </div>

      {/* Error display */}
      {build?.error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3">
          <p className="text-sm font-medium text-red-700 mb-1">Build Error</p>
          <p className="text-xs text-red-600 font-mono">{build.error}</p>
        </div>
      )}

      {/* Preview URL */}
      {build?.preview_url && (
        <div className="bg-green-50 border border-green-200 rounded-md px-4 py-3">
          <p className="text-sm font-medium text-green-700 mb-1">Preview Ready</p>
          <a
            href={build.preview_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-green-700 hover:underline font-mono break-all"
          >
            {build.preview_url}
          </a>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {isActive && (
          <Button
            variant="destructive"
            size="sm"
            onClick={handleCancel}
            disabled={cancelling}
          >
            {cancelling ? 'Cancelling...' : 'Cancel Build'}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onClose}>
          {isActive ? 'Watch in Background' : 'Close'}
        </Button>
      </div>
    </div>
  );
}
