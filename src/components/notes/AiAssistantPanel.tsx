'use client';

import { useState } from 'react';
import { Loader2, PlusCircle, Send, Sparkles } from 'lucide-react';
import { MarkdownPreview } from '@/components/notes/MarkdownPreview';
import { useTranslation } from '@/lib/i18n';
import { useSettingsStore } from '@/store/settings';

type AiAction = 'summarize' | 'explain' | 'quiz' | 'chat';

interface AiAssistantPanelProps {
  noteContent: string;
  onInsertReply: (markdown: string) => void;
}

export function AiAssistantPanel({
  noteContent,
  onInsertReply,
}: AiAssistantPanelProps) {
  const { t, lang } = useTranslation();
  const geminiApiKey = useSettingsStore((s) => s.geminiApiKey);
  const geminiModel = useSettingsStore((s) => s.geminiModel);

  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (action: AiAction, customPrompt?: string) => {
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (geminiApiKey.trim()) {
        headers['X-Gemini-Key'] = geminiApiKey.trim();
      }

      const response = await fetch('/api/ai', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action,
          content: noteContent,
          prompt: customPrompt,
          lang,
          model: geminiModel || undefined,
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        error?: string;
      };

      if (!response.ok || !data.reply) {
        setError(data.error || t.notes.aiErrorFallback);
        return;
      }

      setReply(data.reply);
      if (action === 'chat') {
        setPrompt('');
      }
    } catch {
      setError(t.notes.aiErrorFallback);
    } finally {
      setLoading(false);
    }
  };

  const handleChatSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    void runAction('chat', prompt);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles
            className="h-4 w-4 text-teal-600 dark:text-teal-400"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.notes.aiTitle}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['summarize', t.notes.aiSummarize],
              ['explain', t.notes.aiExplain],
              ['quiz', t.notes.aiQuiz],
            ] as const
          ).map(([action, label]) => (
            <button
              key={action}
              type="button"
              disabled={loading || !noteContent.trim()}
              onClick={() => void runAction(action)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:text-teal-300"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t.notes.aiAskPlaceholder}
          disabled={loading}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{loading ? t.notes.aiThinking : t.notes.aiSend}</span>
        </button>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}

      {reply ? (
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <MarkdownPreview content={reply} />
          <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onInsertReply(reply)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.notes.aiInsert}</span>
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
