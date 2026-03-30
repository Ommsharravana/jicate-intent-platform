'use client';

/**
 * ComplianceReport — Displays the latest compliance/validation report.
 *
 * Usage:
 *   <ComplianceReport solution={selectedSolution} onClose={() => ...} onSendAmendments={() => ...} />
 */

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ComplianceReport as ComplianceReportType, ComplianceItem, ComplianceStatus } from '@/types/database';

interface Solution {
  id: string;
  name: string;
}

interface ComplianceReportProps {
  solution: Solution;
  onClose: () => void;
  onSendAmendments?: () => void;
  onEditAmendments?: (items: ComplianceItem[]) => void;
}

const STATUS_CONFIG: Record<ComplianceStatus, { label: string; icon: string; color: string; bg: string }> = {
  match: { label: 'Full match', icon: 'check', color: 'text-green-700', bg: 'bg-green-50 border-green-200' },
  partial: { label: 'Partial', icon: 'warning', color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-200' },
  missing: { label: 'Not built', icon: 'x', color: 'text-red-700', bg: 'bg-red-50 border-red-200' },
  extra: { label: 'Extra (not in spec)', icon: 'plus', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
  wont_fix: { label: "Won't fix", icon: 'dash', color: 'text-gray-500', bg: 'bg-gray-50 border-gray-200' },
};

function StatusIcon({ status }: { status: ComplianceStatus }) {
  switch (status) {
    case 'match': return <span className="text-green-600 font-bold">&#10003;</span>;
    case 'partial': return <span className="text-yellow-600 font-bold">&#9888;</span>;
    case 'missing': return <span className="text-red-600 font-bold">&#10007;</span>;
    case 'extra': return <span className="text-blue-600 font-bold">&#43;</span>;
    case 'wont_fix': return <span className="text-gray-400 font-bold">&#8212;</span>;
  }
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 90 ? 'bg-green-500' : score >= 70 ? 'bg-yellow-500' : 'bg-red-500';
  const textColor = score >= 90 ? 'text-green-700' : score >= 70 ? 'text-yellow-700' : 'text-red-700';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">Compliance Score</span>
        <span className={`text-2xl font-bold ${textColor}`}>{score.toFixed(0)}%</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-3">
        <div
          className={`h-3 rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${Math.min(score, 100)}%` }}
        />
      </div>
    </div>
  );
}

export default function ComplianceReport({
  solution,
  onClose,
  onSendAmendments,
  onEditAmendments,
}: ComplianceReportProps) {
  const [report, setReport] = useState<ComplianceReportType | null>(null);
  const [items, setItems] = useState<ComplianceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ComplianceStatus | 'all'>('all');
  const [markingWontFix, setMarkingWontFix] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/solutions/${solution.id}/compliance`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Failed to load compliance report');
        return;
      }
      const data = await res.json();
      setReport(data.report);
      setItems(data.items || []);
    } catch {
      setError('Network error loading compliance report.');
    } finally {
      setLoading(false);
    }
  }, [solution.id]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  async function handleMarkWontFix(itemId: string) {
    setMarkingWontFix(itemId);
    try {
      const res = await fetch(
        `/api/admin/solutions/${solution.id}/compliance/items/${itemId}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'wont_fix' }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        setItems(prev => prev.map(i => (i.id === itemId ? data.item : i)));
      }
    } catch {
      // ignore
    } finally {
      setMarkingWontFix(null);
    }
  }

  async function handleSendAmendments() {
    setError(null);
    setSuccessMsg(null);
    setSending(true);
    try {
      const res = await fetch(
        `/api/admin/solutions/${solution.id}/compliance/send-amendments`,
        {
          method: 'POST',
          credentials: 'include',
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to send amendments');
        return;
      }
      setSuccessMsg(data.message || `${data.sent} amendment questions sent to client.`);
      if (onSendAmendments) onSendAmendments();
    } catch {
      setError('Network error sending amendments.');
    } finally {
      setSending(false);
    }
  }

  const filteredItems = statusFilter === 'all' ? items : items.filter(i => i.status === statusFilter);
  const gapItems = items.filter(
    i => (i.status === 'partial' || i.status === 'missing') && i.amendment_question,
  );
  const amendableCount = gapItems.filter(i => i.status !== 'wont_fix').length;

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-900">Compliance Report</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>
        <p className="text-sm text-gray-400">Loading report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-900">Compliance Report</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>
        <div className="text-center py-12 text-gray-400">
          <p className="text-lg mb-2">No compliance report yet</p>
          <p className="text-sm">Run &ldquo;Validate Code&rdquo; from the Build &amp; Validate panel to generate a report.</p>
        </div>
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Compliance Report</h2>
          <p className="text-sm text-gray-500 mt-0.5">{solution.name}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
      </div>

      {/* Feedback */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {successMsg && (
        <div className="bg-green-50 border border-green-200 rounded-md px-4 py-3 text-sm text-green-700">{successMsg}</div>
      )}

      {/* Score card */}
      <Card>
        <CardContent className="pt-5">
          {report.score !== null ? (
            <ScoreBar score={report.score} />
          ) : (
            <p className="text-sm text-gray-500">Score not available</p>
          )}
          <div className="flex flex-wrap gap-4 mt-4 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
              <span className="text-gray-600">{report.matched_items} matched</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" />
              <span className="text-gray-600">{report.partial_items} partial</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
              <span className="text-gray-600">{report.missing_items} missing</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" />
              <span className="text-gray-600">{report.extra_items} extra</span>
            </span>
            <span className="text-gray-400 ml-auto text-xs">
              {new Date(report.created_at).toLocaleDateString()} {new Date(report.created_at).toLocaleTimeString()}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* All items match celebration */}
      {report.missing_items === 0 && report.partial_items === 0 && report.extra_items === 0 && (
        <div className="bg-green-50 border border-green-300 rounded-lg px-5 py-4 text-center">
          <p className="text-2xl mb-1">&#127881;</p>
          <p className="text-green-800 font-semibold">100% Compliant!</p>
          <p className="text-green-700 text-sm">All spec items are implemented in the codebase.</p>
        </div>
      )}

      {/* Filter + items */}
      {items.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <h3 className="text-sm font-semibold text-gray-700">
              Compliance Items ({filteredItems.length}{statusFilter !== 'all' ? ` of ${items.length}` : ''})
            </h3>
            <div className="flex gap-1.5 flex-wrap">
              {(['all', 'match', 'partial', 'missing', 'extra', 'wont_fix'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`text-xs px-2 py-0.5 rounded-full border ${
                    statusFilter === s
                      ? 'bg-gray-800 text-white border-gray-800'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {s === 'all' ? 'All' : STATUS_CONFIG[s].label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredItems.map(item => {
              const cfg = STATUS_CONFIG[item.status];
              const expanded = expandedItem === item.id;
              return (
                <div
                  key={item.id}
                  className={`border rounded-md ${cfg.bg} cursor-pointer`}
                  onClick={() => setExpandedItem(expanded ? null : item.id)}
                >
                  <div className="flex items-center gap-3 px-3 py-2.5">
                    <StatusIcon status={item.status} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {item.feature_name}
                      </p>
                      {item.territory && (
                        <p className="text-xs text-gray-500">{item.territory.replace(/_/g, ' ')}</p>
                      )}
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.color} ${cfg.bg} border ${item.severity === 'critical' ? 'ring-1 ring-red-400' : ''}`}>
                      {cfg.label}
                      {item.severity === 'critical' && ' ⚠'}
                    </span>
                    <span className="text-gray-400 text-sm">{expanded ? '▲' : '▼'}</span>
                  </div>
                  {expanded && (
                    <div className="px-3 pb-3 space-y-2 border-t border-current border-opacity-10">
                      <p className="text-xs text-gray-700 mt-2">
                        <span className="font-medium">Spec: </span>{item.spec_summary}
                      </p>
                      {item.code_summary && (
                        <p className="text-xs text-gray-700">
                          <span className="font-medium">Code: </span>{item.code_summary}
                        </p>
                      )}
                      {item.details && (
                        <p className="text-xs text-gray-500 italic">{item.details}</p>
                      )}
                      {item.amendment_question && item.status !== 'wont_fix' && (
                        <div className="bg-white rounded border border-gray-200 px-3 py-2">
                          <p className="text-xs font-medium text-gray-700 mb-1">Amendment question:</p>
                          <p className="text-xs text-gray-600">{item.amendment_question}</p>
                        </div>
                      )}
                      {item.status !== 'match' && item.status !== 'wont_fix' && (
                        <button
                          className="text-xs text-gray-400 hover:text-gray-600 underline mt-1"
                          disabled={markingWontFix === item.id}
                          onClick={e => {
                            e.stopPropagation();
                            handleMarkWontFix(item.id);
                          }}
                        >
                          {markingWontFix === item.id ? 'Updating...' : "Mark as Won't Fix"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2 pt-1">
        {amendableCount > 0 && (
          <>
            <Button
              onClick={handleSendAmendments}
              disabled={sending || report.amendments_sent}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {sending
                ? 'Sending...'
                : report.amendments_sent
                  ? `Amendments Already Sent (${amendableCount})`
                  : `Send ${amendableCount} Amendment${amendableCount !== 1 ? 's' : ''} to Client`}
            </Button>
            {onEditAmendments && (
              <Button
                variant="outline"
                onClick={() => onEditAmendments(gapItems)}
                className="border-purple-300 text-purple-700 hover:bg-purple-50"
              >
                Edit Questions First
              </Button>
            )}
          </>
        )}
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}
