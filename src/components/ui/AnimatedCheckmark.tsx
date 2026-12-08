'use client';

import React from 'react';

interface AnimatedCheckmarkProps {
  size?: number;
  label?: string;
}

export function AnimatedCheckmark({ size = 22, label }: AnimatedCheckmarkProps) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        style={{ width: size, height: size }}
        className="rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 animate-pop-bounce shadow-xs"
      >
        <svg
          width={Math.round(size * 0.62)}
          height={Math.round(size * 0.62)}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 13l4 4L19 7" className="animate-check-draw" />
        </svg>
      </span>
      {label && <span className="font-bold text-emerald-900">{label}</span>}
    </span>
  );
}
