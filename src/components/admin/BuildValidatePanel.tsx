'use client';

/**
 * BuildValidatePanel — Main Build & Validate panel (modal mode: 'build-validate')
 *
 * Usage:
 *   <BuildValidatePanel solution={selectedSolution} onClose={() => setModalMode(null)} />
 */

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { BuildJob } from '@/types/database';

interface Solution {
  id: string;
  name: string;
  slug: string;
  repository_url?: string | null;
  specs?: { status: string; totalQuestions: number } | null;
}

interface BuildValidatePanelProps {
  solution: Solution;
  onClose: () => void;
  onShowProgress?: (jobId: string) => void;
  onShowCompliance?: () => void;
}

type BuildStatus = 'not_started' | 'pending' | 'building' | 'completed' | 'failed' | 'cancelled';

function statusLabel(status: BuildStatus): string {
  switch (status) {
    case 'not_started': return 'Not started';
    case 'pending': return 'Queued';
    case 'building': return 'Building...';
    case 'completed': return 'Completed';
    case 'failed': return 'Failed';
    case 'cancelled': return 'Cancelled';
  }
}

function statusColor(status: BuildStatus): string {
  switch (status) {
    case 'not_started': return 'bg-gray-100 text-gray-500';
    case 'pending': return 'bg-yellow-100 text-yellow-700';
    case 'building': return 'bg-blue-100 text-blue-700';
    case 'completed': return 'bg-green-100 text-green-700';
    case 'failed': return 'bg-red-100 text-red-700';
    case 'cancelled': return 'bg-gray-100 text-gray-500';
  }
}

function formatDuration(startedAt: string | null, completedAt: string | null): string {
  if (!startedAt) return '—';
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const secs = Math.floor((end - start) / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s`;
}

export default function BuildValidatePanel({
  solution,
  onClose,
  onShowProgress,
  onShowCompliance,
}: BuildValidatePanelProps) {
  const [builds, setBuilds] = useState<BuildJob[]>([]);
  const [latestBuild, setLatestBuild] = useState<BuildJob | null>(null);
  const [workerOnline, setWorkerOnline] = useState(false);
  const [repoUrl, setRepoUrl] = useState(solution.repository_url || '');
  const [repoUrlDirty, setRepoUrlDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [validating, setValidating] = useState(false);
  const [sendingPreview, setSendingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchBuildStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setBuilds(data.builds || []);
      setWorkerOnline(data.workerOnline || false);
      if (data.builds && data.builds.length > 0) {
        setLatestBuild(data.builds[0]);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [solution.id]);

  useEffect(() => {
    fetchBuildStatus();
  }, [fetchBuildStatus]);

  // Poll while a build is active
  useEffect(() => {
    const isActive =
      latestBuild?.status === 'pending' || latestBuild?.status === 'building';
    if (!isActive) return;
    const interval = setInterval(fetchBuildStatus, 4000);
    return () => clearInterval(interval);
  }, [latestBuild?.status, fetchBuildStatus]);

  const currentStatus: BuildStatus = latestBuild?.status ?? 'not_started';
  const isActive = currentStatus === 'pending' || currentStatus === 'building';
  const specReady =
    solution.specs && solution.specs.totalQuestions > 0 && solution.specs.status === 'complete';

  async function handleBuild() {
    setError(null);
    setSuccessMsg(null);
    setBuilding(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to dispatch build');
        return;
      }
      setSuccessMsg(data.message || 'Build dispatched.');
      await fetchBuildStatus();
      if (onShowProgress && data.job?.id) {
        onShowProgress(data.job.id);
      }
    } catch {
      setError('Network error while dispatching build.');
    } finally {
      setBuilding(false);
    }
  }

  async function handleCancel() {
    setError(null);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/build/cancel`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to cancel build');
        return;
      }
      setSuccessMsg('Build cancelled.');
      await fetchBuildStatus();
    } catch {
      setError('Network error while cancelling build.');
    }
  }

  async function handleValidate() {
    setError(null);
    setSuccessMsg(null);
    setValidating(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/validate-code`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: repoUrl || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Validation failed');
        return;
      }
      setSuccessMsg(
        `Validation complete — ${data.report?.score?.toFixed(0) ?? '?'}% compliance. ${data.amendmentQuestions ?? 0} amendment questions generated.`,
      );
      if (onShowCompliance) onShowCompliance();
    } catch {
      setError('Network error during validation.');
    } finally {
      setValidating(false);
    }
  }

  async function handleSendToClient() {
    setError(null);
    setSuccessMsg(null);
    setSendingPreview(true);
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/review/create`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to send to client');
        return;
      }
      setSuccessMsg(data.message || 'Preview sent to client.');
    } catch {
      setError('Network error while sending to client.');
    } finally {
      setSendingPreview(false);
    }
  }

  const previewUrl = latestBuild?.preview_url;
  const repoDisplay = latestBuild?.repo_url || repoUrl;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Build &amp; Validate</h2>
          <p className="text-sm text-gray-500 mt-0.5">{solution.name}</p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
        >
          &times;
        </button>
      </div>

      {/* Feedback messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="bg-green-50 border border-green-200 rounded-md px-4 py-3 text-sm text-green-700">
          {successMsg}
        </div>
      )}

      {/* Status + Worker row */}
      <div className="flex items-center gap-3 flex-wrap">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${statusColor(currentStatus)}`}
        >
          {isActive && (
            <span className="inline-block w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
          )}
          {statusLabel(currentStatus)}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
            workerOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
          }`}
        >
          <span
            className={`inline-block w-2 h-2 rounded-full ${workerOnline ? 'bg-emerald-500' : 'bg-gray-400'}`}
          />
          Worker: {workerOnline ? 'Connected' : 'Disconnected'}
        </span>
        {latestBuild && (
          <span className="text-xs text-gray-400 ml-auto">
            {latestBuild.retry_count > 0 && (
              <span className="text-orange-500 mr-2">Retry #{latestBuild.retry_count}</span>
            )}
            Duration: {formatDuration(latestBuild.started_at, latestBuild.completed_at)}
          </span>
        )}
      </div>

      {/* Worker offline warning */}
      {!workerOnline && (
        <div className="bg-amber-50 border border-amber-200 rounded-md px-4 py-3 text-sm text-amber-800">
          <p className="font-medium mb-1">Build Worker is offline</p>
          <p className="text-amber-700">
            Start the worker on any machine with Claude Code installed:
          </p>
          <pre className="mt-2 bg-amber-100 rounded px-3 py-2 text-xs font-mono overflow-x-auto">
            cd intent-interview-platform{'\n'}
            node worker/build-worker.js
          </pre>
        </div>
      )}

      {/* Repository URL */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Repository URL</label>
        <div className="flex gap-2">
          <Input
            value={repoUrl}
            onChange={e => {
              setRepoUrl(e.target.value);
              setRepoUrlDirty(true);
            }}
            placeholder="https://github.com/Ommsharravana/my-app"
            className="font-mono text-sm"
          />
          {repoUrlDirty && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                // Persist repo_url by dispatching edit — for now just clear dirty flag
                // (full edit handled via main Edit modal)
                setRepoUrlDirty(false);
                setSuccessMsg('Repo URL updated locally. Save via Edit modal to persist.');
              }}
            >
              Save
            </Button>
          )}
        </div>
        {repoDisplay && !repoUrlDirty && (
          <a
            href={repoDisplay}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-600 hover:underline mt-1 block"
          >
            {repoDisplay}
          </a>
        )}
      </div>

      {/* Preview URL */}
      {previewUrl && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Preview URL</label>
          <div className="flex items-center gap-3">
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-600 hover:underline font-mono truncate flex-1"
            >
              {previewUrl}
            </a>
            <Button
              size="sm"
              variant="outline"
              onClick={handleSendToClient}
              disabled={sendingPreview}
            >
              {sendingPreview ? 'Sending...' : 'Send to Client'}
            </Button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        {!isActive ? (
          <Button
            onClick={handleBuild}
            disabled={building || !specReady}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {building ? 'Dispatching...' : currentStatus === 'completed' ? 'Rebuild' : 'Build App'}
          </Button>
        ) : (
          <Button
            onClick={handleCancel}
            variant="destructive"
          >
            Cancel Build
          </Button>
        )}

        <Button
          onClick={handleValidate}
          disabled={validating || isActive || !repoUrl}
          variant="outline"
          className="border-purple-300 text-purple-700 hover:bg-purple-50"
        >
          {validating ? 'Validating...' : 'Validate Code'}
        </Button>

        {currentStatus === 'completed' && (
          <Button
            variant="outline"
            onClick={onShowCompliance}
            className="border-green-300 text-green-700 hover:bg-green-50"
          >
            View Compliance Report
          </Button>
        )}

        {!specReady && (
          <p className="text-xs text-gray-400 mt-1 w-full">
            Interview must be complete before building.
          </p>
        )}
        {!repoUrl && !isActive && (
          <p className="text-xs text-gray-400 mt-1 w-full">
            Enter a repository URL to enable validation.
          </p>
        )}
      </div>

      {/* Build history */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Build History</h3>
        {loading ? (
          <p className="text-sm text-gray-400">Loading...</p>
        ) : builds.length === 0 ? (
          <p className="text-sm text-gray-400">No builds yet.</p>
        ) : (
          <div className="space-y-2">
            {builds.map(build => (
              <Card key={build.id} className="border border-gray-100">
                <CardContent className="py-3 px-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(build.status as BuildStatus)}`}
                      >
                        {statusLabel(build.status as BuildStatus)}
                      </span>
                      {build.commit_sha && (
                        <span className="text-xs font-mono text-gray-400">
                          {build.commit_sha.slice(0, 7)}
                        </span>
                      )}
                      {build.worker_id && (
                        <span className="text-xs text-gray-400 truncate">
                          worker: {build.worker_id}
                        </span>
                      )}
                    </div>
                    <div className="text-right text-xs text-gray-400 whitespace-nowrap">
                      <div>{new Date(build.created_at).toLocaleDateString()}</div>
                      <div>{formatDuration(build.started_at, build.completed_at)}</div>
                    </div>
                  </div>
                  {build.error && (
                    <p className="mt-2 text-xs text-red-500 line-clamp-2">{build.error}</p>
                  )}
                  {build.preview_url && (
                    <a
                      href={build.preview_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 text-xs text-blue-600 hover:underline block"
                    >
                      Preview: {build.preview_url}
                    </a>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
