'use client';

import React from 'react';

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ringClassName?: string;
}

export function Avatar({ name, photoUrl, size = 'md', ringClassName = '' }: AvatarProps) {
  const initials = name
    .replace(/^(Dr\.|Shri|Smt\.)\s+/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');

  const sizeMap = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-16 h-16 text-lg',
  }[size];

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${sizeMap} rounded-full object-cover bg-slate-100 shrink-0 ${ringClassName}`}
      />
    );
  }

  return (
    <div
      className={`${sizeMap} rounded-full bg-teal-50 text-teal-800 border border-teal-200/70 font-bold flex items-center justify-center shrink-0 ${ringClassName}`}
    >
      {initials || 'AY'}
    </div>
  );
}
