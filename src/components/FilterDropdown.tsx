'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

interface FilterDropdownOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  value: string;
  options: FilterDropdownOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  menuClassName?: string;
}

export default function FilterDropdown({
  value,
  options,
  onChange,
  ariaLabel,
  menuClassName = '',
}: FilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      setOpen(true);
      const curIdx = options.findIndex((o) => o.value === value);
      setActiveIndex(curIdx >= 0 ? curIdx : 0);
      return;
    }
    if (!open || options.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev < options.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : options.length - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && options[activeIndex]) {
      e.preventDefault();
      onChange(options[activeIndex].value);
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const selectedLabel =
    options.find((opt) => opt.value === value)?.label || value || 'Semua';

  return (
    <div className="relative w-full" ref={containerRef}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              const curIdx = options.findIndex((o) => o.value === value);
              setActiveIndex(curIdx >= 0 ? curIdx : 0);
            } else {
              setActiveIndex(-1);
            }
            return next;
          });
        }}
        onKeyDown={handleKeyDown}
        className={`w-full bg-white border rounded-xl px-3.5 h-10 text-[12.5px] font-medium flex items-center justify-between gap-2 shadow-2xs transition-all cursor-pointer ${
          open
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15 text-[#D81B60]'
            : 'border-gray-200 text-gray-800 hover:border-gray-300'
        }`}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          size={15}
          className={`shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#D81B60]' : 'text-gray-400'
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 w-full max-h-64 overflow-y-auto bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.08)] border border-gray-100 py-1.5 z-30 ${menuClassName}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setActiveIndex(-1);
                }}
                className={`w-full px-3.5 py-2.5 text-left text-[12px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                    : isActive
                    ? 'bg-gray-50 text-[#D81B60] font-medium'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check size={14} className="text-[#D81B60] shrink-0" strokeWidth={2.5} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}