'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MasarSelectOption {
  value: string;
  label: string;
}

interface MasarSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: MasarSelectOption[];
  ariaLabel: string;
  variant?: 'field' | 'pill';
  align?: 'start' | 'end';
  className?: string;
  triggerClassName?: string;
}

/**
 * Custom accessible listbox select matching Masar's rounded surface system.
 */
export function MasarSelect({
  value,
  onChange,
  options,
  ariaLabel,
  variant = 'field',
  align = 'start',
  className,
  triggerClassName,
}: MasarSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const selectedIndex = options.findIndex((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const openMenu = (initialIndex?: number) => {
    const fallback = selectedIndex >= 0 ? selectedIndex : 0;
    setActiveIndex(initialIndex ?? fallback);
    setOpen(true);
  };

  const selectOption = (optValue: string) => {
    onChange(optValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (options.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      const target = options[activeIndex];
      if (target) {
        selectOption(target.value);
      }
    }
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'flex min-h-[44px] w-full items-center justify-between gap-2 text-start text-base text-[#141518] transition-colors sm:min-h-0 sm:text-sm',
          variant === 'pill'
            ? 'rounded-full border border-black/[0.08] bg-white py-2 ps-3.5 pe-3 font-medium shadow-xs hover:bg-[#F7F8FA]'
            : 'rounded-xl border border-black/[0.06] bg-[#F4F5F7] py-2.5 ps-3.5 pe-3 hover:bg-[#ECEEF1]',
          open && 'border-[#141518]/25 bg-white',
          triggerClassName,
        )}
      >
        <span dir="auto" className="min-w-0 truncate">
          {selectedOption?.label ?? ''}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[#666A73] motion-safe:transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            'absolute top-full z-50 mt-1.5 max-h-60 min-w-full max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.18)]',
            align === 'end' ? 'end-0' : 'start-0',
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isHighlighted = index === activeIndex;
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option.value)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start text-xs transition-colors sm:py-2',
                  isSelected
                    ? 'bg-[#141518] font-semibold text-white'
                    : isHighlighted
                      ? 'bg-[#F4F5F7] font-medium text-[#141518]'
                      : 'text-[#141518] hover:bg-[#F4F5F7]',
                )}
              >
                <span dir="auto" className="min-w-0 flex-1 truncate">
                  {option.label}
                </span>
                {isSelected ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-[#DDF867]"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
