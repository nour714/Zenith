'use client';

import { useState } from 'react';
import {
  ChevronDown,
  Loader2,
  PlusCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import { MarkdownPreview } from '@/components/notes/MarkdownPreview';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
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

  const [expanded, setExpanded] = useState(false);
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

  if (!expanded) {
    return (
      <div className="flex justify-start">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="masar-btn-secondary gap-2 px-4 py-2.5 text-xs font-semibold"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#DDF867] text-[#141518]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
          </span>
          <span>{t.notes.aiToggleLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[#666A73]" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded={true}
          className="flex items-center gap-2.5 text-start"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#DDF867] text-[#141518]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-[#141518]">
            {t.notes.aiTitle}
          </h3>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[#666A73] motion-safe:transition-transform',
              expanded && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>

        <div className="flex flex-wrap items-center gap-2">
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
              className="masar-btn-secondary px-3.5 py-2 text-xs font-medium"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleChatSubmit}
        className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          dir="auto"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t.notes.aiAskPlaceholder}
          disabled={loading}
          className="min-w-0 flex-1 rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-base text-[#141518] placeholder:text-[#62666F] focus:border-black/20 disabled:opacity-60 sm:text-sm"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="masar-btn-primary min-h-11 w-full shrink-0 px-5 py-2.5 text-sm sm:min-h-0 sm:w-auto"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{loading ? t.notes.aiThinking : t.notes.aiSend}</span>
        </button>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#EF5A5A]/25 bg-[#EF5A5A]/10 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
        >
          {error}
        </p>
      ) : null}

      {reply ? (
        <div className="mt-3.5 rounded-xl border border-black/[0.06] bg-white p-4 shadow-2xs">
          <MarkdownPreview content={reply} />
          <div className="mt-3 flex justify-end border-t border-black/[0.06] pt-3">
            <button
              type="button"
              onClick={() => onInsertReply(reply)}
              className="masar-btn-secondary px-3.5 py-2"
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
