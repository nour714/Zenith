'use client';

import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

interface MarkdownPreviewProps {
  content: string;
  emptyPlaceholder?: string;
  className?: string;
}

export function MarkdownPreview({
  content,
  emptyPlaceholder,
  className,
}: MarkdownPreviewProps) {
  if (!content.trim()) {
    return (
      <p className="text-sm italic text-slate-400 dark:text-slate-500">
        {emptyPlaceholder ?? ''}
      </p>
    );
  }

  return (
    <div
      className={cn(
        'max-w-none space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200',
        '[&_h1]:mt-4 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-slate-900 dark:[&_h1]:text-slate-50',
        '[&_h2]:mt-3.5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 dark:[&_h2]:text-slate-50',
        '[&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold',
        '[&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_li]:my-1',
        '[&_blockquote]:border-s-4 [&_blockquote]:border-teal-500 [&_blockquote]:ps-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-400',
        '[&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-slate-800',
        '[&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-900 [&_pre]:p-3.5 [&_pre]:text-slate-100 [&_pre_code]:bg-transparent [&_pre_code]:p-0',
        '[&_a]:text-teal-600 [&_a]:underline dark:[&_a]:text-teal-400',
        '[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-start dark:[&_th]:border-slate-700 dark:[&_th]:bg-slate-800',
        '[&_td]:border [&_td]:border-slate-200 [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-slate-700',
        className,
      )}
    >
      <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
    </div>
  );
}
