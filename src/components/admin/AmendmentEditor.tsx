'use client';

/**
 * AmendmentEditor — Review and edit amendment questions before sending to client.
 *
 * Usage:
 *   <AmendmentEditor solution={s} items={gapItems} onClose={() => ...} onSent={() => ...} />
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { ComplianceItem } from '@/types/database';

interface Solution {
  id: string;
  name: string;
}

interface AmendmentEditorProps {
  solution: Solution;
  items: ComplianceItem[];
  onClose: () => void;
  onSent?: (count: number) => void;
}

interface EditableItem {
  id: string;
  feature_name: string;
  territory: string | null;
  status: string;
  spec_summary: string;
  details: string | null;
  question: string;
  wontFix: boolean;
  saving: boolean;
  selected: boolean;
}

export default function AmendmentEditor({
  solution,
  items,
  onClose,
  onSent,
}: AmendmentEditorProps) {
  const [editables, setEditables] = useState<EditableItem[]>(
    items
      .filter(i => i.amendment_question && i.status !== 'wont_fix')
      .map(i => ({
        id: i.id,
        feature_name: i.feature_name,
        territory: i.territory,
        status: i.status,
        spec_summary: i.spec_summary,
        details: i.details,
        question: i.amendment_question!,
        wontFix: false,
        saving: false,
        selected: true,
      })),
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function updateQuestion(id: string, question: string) {
    setEditables(prev => prev.map(e => (e.id === id ? { ...e, question } : e)));
  }

  function toggleWontFix(id: string) {
    setEditables(prev =>
      prev.map(e => (e.id === id ? { ...e, wontFix: !e.wontFix, selected: e.wontFix } : e)),
    );
  }

  function toggleSelected(id: string) {
    setEditables(prev =>
      prev.map(e => (e.id === id && !e.wontFix ? { ...e, selected: !e.selected } : e)),
    );
  }

  function selectAll() {
    setEditables(prev => prev.map(e => (!e.wontFix ? { ...e, selected: true } : e)));
  }

  function deselectAll() {
    setEditables(prev => prev.map(e => ({ ...e, selected: false })));
  }

  async function saveEdits() {
    // Patch each item's question to the API
    const promises = editables.map(async e => {
      setEditables(prev => prev.map(x => (x.id === e.id ? { ...x, saving: true } : x)));
      try {
        await fetch(`/api/admin/solutions/${solution.id}/compliance/items/${e.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amendment_question: e.question,
            status: e.wontFix ? 'wont_fix' : e.status,
          }),
        });
      } finally {
        setEditables(prev => prev.map(x => (x.id === e.id ? { ...x, saving: false } : x)));
      }
    });
    await Promise.all(promises);
  }

  async function handleSend(selectedOnly: boolean) {
    setError(null);
    setSuccessMsg(null);

    const toSend = selectedOnly
      ? editables.filter(e => e.selected && !e.wontFix)
      : editables.filter(e => !e.wontFix);

    if (toSend.length === 0) {
      setError('No questions selected to send.');
      return;
    }

    setSending(true);
    try {
      // First save any edits
      await saveEdits();

      // Now send amendments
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
      setSuccessMsg(`${data.sent ?? toSend.length} amendment questions sent to client.`);
      if (onSent) onSent(data.sent ?? toSend.length);
    } catch {
      setError('Network error sending amendments.');
    } finally {
      setSending(false);
    }
  }

  const selectedCount = editables.filter(e => e.selected && !e.wontFix).length;
  const activeCount = editables.filter(e => !e.wontFix).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Edit Amendment Questions</h2>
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
      {successMsg && (
        <div className="bg-green-50 border border-green-200 rounded-md px-4 py-3 text-sm text-green-700">
          {successMsg}
        </div>
      )}

      {editables.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p>No amendment questions to edit.</p>
          <p className="text-sm mt-1">Run validation first to generate questions from compliance gaps.</p>
        </div>
      ) : (
        <>
          {/* Select all / deselect all */}
          <div className="flex items-center gap-3 text-sm">
            <span className="text-gray-500">{selectedCount} of {activeCount} selected</span>
            <button onClick={selectAll} className="text-blue-600 hover:underline text-xs">Select all</button>
            <button onClick={deselectAll} className="text-gray-400 hover:underline text-xs">Deselect all</button>
          </div>

          <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
            {editables.map(item => (
              <div
                key={item.id}
                className={`border rounded-lg p-4 space-y-3 transition-colors ${
                  item.wontFix
                    ? 'bg-gray-50 border-gray-200 opacity-60'
                    : item.selected
                      ? 'bg-white border-purple-200 shadow-sm'
                      : 'bg-white border-gray-200'
                }`}
              >
                {/* Feature info row */}
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.selected && !item.wontFix}
                    disabled={item.wontFix}
                    onChange={() => toggleSelected(item.id)}
                    className="mt-0.5 w-4 h-4 rounded accent-purple-600"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-gray-800">{item.feature_name}</span>
                      {item.territory && (
                        <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                          {item.territory.replace(/_/g, ' ')}
                        </span>
                      )}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        item.status === 'missing'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-yellow-50 text-yellow-700'
                      }`}>
                        {item.status}
                      </span>
                    </div>
                    {item.details && (
                      <p className="text-xs text-gray-500 mt-0.5">{item.details}</p>
                    )}
                  </div>
                  {/* Won't fix toggle */}
                  <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={item.wontFix}
                      onChange={() => toggleWontFix(item.id)}
                      className="w-3 h-3"
                    />
                    Won&apos;t fix
                  </label>
                </div>

                {/* Editable question */}
                {!item.wontFix && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Amendment question (editable)
                    </label>
                    <Textarea
                      value={item.question}
                      onChange={e => updateQuestion(item.id, e.target.value)}
                      rows={2}
                      className="text-sm resize-none"
                      disabled={item.saving}
                      placeholder="Enter the question to ask the client..."
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              onClick={() => handleSend(false)}
              disabled={sending || activeCount === 0}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {sending ? 'Sending...' : `Send All (${activeCount})`}
            </Button>
            {selectedCount < activeCount && selectedCount > 0 && (
              <Button
                onClick={() => handleSend(true)}
                disabled={sending}
                variant="outline"
                className="border-purple-300 text-purple-700 hover:bg-purple-50"
              >
                Send Selected ({selectedCount})
              </Button>
            )}
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
