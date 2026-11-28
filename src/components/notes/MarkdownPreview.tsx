'use client';

import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

interface MarkdownPreviewProps {
  content: string;
  emptyPlaceholder?: string;
  className?: string;
}

const MARKDOWN_COMPONENTS: Components = {
  p: ({ children, ...props }) => (
    <p dir="auto" {...props}>
      {children}
    </p>
  ),
  ul: ({ children, ...props }) => (
    <ul dir="auto" {...props}>
      {children}
    </ul>
  ),
  ol: ({ children, ...props }) => (
    <ol dir="auto" {...props}>
      {children}
    </ol>
  ),
  li: ({ children, ...props }) => (
    <li dir="auto" {...props}>
      {children}
    </li>
  ),
  blockquote: ({ children, ...props }) => (
    <blockquote dir="auto" {...props}>
      {children}
    </blockquote>
  ),
  h1: ({ children, ...props }) => (
    <h1 dir="auto" {...props}>
      {children}
    </h1>
  ),
  h2: ({ children, ...props }) => (
    <h2 dir="auto" {...props}>
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3 dir="auto" {...props}>
      {children}
    </h3>
  ),
  h4: ({ children, ...props }) => (
    <h4 dir="auto" {...props}>
      {children}
    </h4>
  ),
  h5: ({ children, ...props }) => (
    <h5 dir="auto" {...props}>
      {children}
    </h5>
  ),
  h6: ({ children, ...props }) => (
    <h6 dir="auto" {...props}>
      {children}
    </h6>
  ),
  code: ({ children, ...props }) => (
    <code dir="auto" {...props}>
      {children}
    </code>
  ),
  pre: ({ children, ...props }) => (
    <pre dir="auto" {...props}>
      {children}
    </pre>
  ),
};

export function MarkdownPreview({
  content,
  emptyPlaceholder,
  className,
}: MarkdownPreviewProps) {
  if (!content.trim()) {
    return (
      <p dir="auto" className="text-sm italic text-[#62666F]">
        {emptyPlaceholder ?? ''}
      </p>
    );
  }

  return (
    <div
      className={cn(
        'max-w-none space-y-3 overflow-x-hidden break-words text-sm leading-relaxed text-[#141518]',
        '[&_h1]:mt-4 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-[#141518]',
        '[&_h2]:mt-3.5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-[#141518]',
        '[&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-[#141518]',
        '[&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_li]:my-1',
        '[&_blockquote]:border-s-4 [&_blockquote]:border-[#141518] [&_blockquote]:ps-3 [&_blockquote]:italic [&_blockquote]:text-[#666A73]',
        '[&_code]:rounded [&_code]:bg-[#F4F5F7] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-sans [&_code]:text-xs [&_code]:text-[#141518]',
        '[&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[#141518] [&_pre]:p-3.5 [&_pre]:font-sans [&_pre]:text-white [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-white',
        '[&_a]:text-[#141518] [&_a]:underline [&_a]:decoration-[#62666F]',
        '[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-black/[0.08] [&_th]:bg-[#F4F5F7] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-start',
        '[&_td]:border [&_td]:border-black/[0.08] [&_td]:px-2.5 [&_td]:py-1.5',
        className,
      )}
    >
      <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {content}
      </Markdown>
    </div>
  );
}
