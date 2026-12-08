'use client';

import React from 'react';

interface PanchkramLogoProps {
  size?: 'sm' | 'md' | 'lg';
  hospitalLogoUrl?: string | null;
}

export function PanchkramLogo({ size = 'md', hospitalLogoUrl }: PanchkramLogoProps) {
  if (size === 'lg') {
    return (
      <div className="inline-flex flex-col items-center">
        <div className="bg-white rounded-2xl px-4 py-2.5 shadow-[0_2px_16px_rgba(15,23,42,0.06)] border border-slate-200/70">
          <img
            src="/images/panchkram-logo.jpg"
            alt="पंचक्रम (PanchKram)"
            className="h-20 w-auto object-contain mx-auto"
          />
        </div>
      </div>
    );
  }

  const heightClass = size === 'sm' ? 'h-7' : 'h-9';

  return (
    <div className="flex items-center gap-2 shrink-0">
      <div className="bg-white rounded-xl px-1.5 py-0.5 border border-slate-200/70 shadow-xs">
        <img
          src="/images/panchkram-logo.jpg"
          alt="पंचक्रम"
          className={`${heightClass} w-auto object-contain`}
        />
      </div>
      {hospitalLogoUrl && (
        <img
          src={hospitalLogoUrl}
          alt="Hospital Logo"
          className={`${heightClass} w-auto rounded-lg object-contain border border-slate-200/70 bg-white`}
        />
      )}
    </div>
  );
}
