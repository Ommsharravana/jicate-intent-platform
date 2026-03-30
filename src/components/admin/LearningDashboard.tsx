'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface Learning {
  id: string;
  category: string;
  pattern: string;
  template: string | null;
  territory: string | null;
  suggested_question: string | null;
  suggested_options: { options?: { label: string; description: string }[] } | null;
  occurrences: number;
  affected_solutions: string[];
  status: string;
  created_at: string;
}

export default function LearningDashboard() {
  const [learnings, setLearnings] = useState<Learning[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    fetchLearnings();
  }, []);

  async function fetchLearnings() {
    try {
      const res = await fetch('/api/admin/learnings');
      if (res.ok) {
        const data = await res.json();
        setLearnings(data.learnings || []);
      }
    } catch (err) {
      console.error('Failed to fetch learnings:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(id: string, action: 'activate' | 'dismiss') {
    setActionLoading(id);
    try {
      const res = await fetch(`/api/admin/learnings/${id}/${action}`, { method: 'POST' });
      if (res.ok) {
        setLearnings(prev => prev.map(l => l.id === id ? { ...l, status: action === 'activate' ? 'active' : 'dismissed' } : l));
      }
    } finally {
      setActionLoading(null);
    }
  }

  const filtered = filter === 'all' ? learnings : learnings.filter(l => l.status === filter);
  const activeCount = learnings.filter(l => l.status === 'active').length;
  const pendingCount = learnings.filter(l => l.status === 'pending').length;
  const dismissedCount = learnings.filter(l => l.status === 'dismissed').length;

  const statusColor = (s: string) => {
    if (s === 'active') return 'bg-green-100 text-green-700';
    if (s === 'pending') return 'bg-yellow-100 text-yellow-700';
    return 'bg-gray-100 text-gray-500';
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading learnings...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="cursor-pointer hover:ring-2 ring-gray-300" onClick={() => setFilter('all')}>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{learnings.length}</div>
            <div className="text-sm text-gray-500">Total Patterns</div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:ring-2 ring-green-300" onClick={() => setFilter('active')}>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-green-600">{activeCount}</div>
            <div className="text-sm text-gray-500">Active (Injected)</div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:ring-2 ring-yellow-300" onClick={() => setFilter('pending')}>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-yellow-600">{pendingCount}</div>
            <div className="text-sm text-gray-500">Pending Review</div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:ring-2 ring-gray-300" onClick={() => setFilter('dismissed')}>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-gray-400">{dismissedCount}</div>
            <div className="text-sm text-gray-500">Dismissed</div>
          </CardContent>
        </Card>
      </div>

      {/* Patterns */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            {learnings.length === 0
              ? 'No learning patterns yet. Build and validate more projects to generate learnings.'
              : `No ${filter} patterns found.`}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map(l => (
            <Card key={l.id}>
              <CardHeader className="pb-2">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-base">{l.pattern}</CardTitle>
                    <div className="flex gap-2 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${statusColor(l.status)}`}>{l.status}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">{l.category.replace('_', ' ')}</span>
                      {l.template && <span className="text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-600">{l.template}</span>}
                      {l.territory && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{l.territory}</span>}
                      <span className="text-xs text-gray-400">{l.occurrences} project{l.occurrences !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                  {l.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleAction(l.id, 'activate')} disabled={actionLoading === l.id}>
                        Activate
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleAction(l.id, 'dismiss')} disabled={actionLoading === l.id}>
                        Dismiss
                      </Button>
                    </div>
                  )}
                  {l.status === 'active' && (
                    <Button size="sm" variant="ghost" onClick={() => handleAction(l.id, 'dismiss')} disabled={actionLoading === l.id}>
                      Deactivate
                    </Button>
                  )}
                </div>
              </CardHeader>
              {l.suggested_question && (
                <CardContent className="pt-0">
                  <div className="bg-gray-50 rounded p-3 text-sm">
                    <div className="font-medium text-gray-700 mb-1">Question for future interviews:</div>
                    <div className="text-gray-600">{l.suggested_question}</div>
                    {l.suggested_options?.options && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {l.suggested_options.options.map((o, i) => (
                          <span key={i} className="text-xs bg-white border px-2 py-0.5 rounded">{o.label}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
