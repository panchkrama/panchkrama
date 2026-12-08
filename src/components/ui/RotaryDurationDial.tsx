'use client';

import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface RotaryDurationDialProps {
  value: number;
  onChange: (minutes: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
}

export function RotaryDurationDial({
  value,
  onChange,
  min = 5,
  max = 120,
  step = 5,
  label = 'Therapy Duration',
}: RotaryDurationDialProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clampedValue = Math.max(min, Math.min(max, Math.round(value / step) * step));
  // Map 0..120 across 0..360 deg (each 5 min = 15 deg, 120 = full circle)
  const fraction = clampedValue / max;
  const angleDeg = fraction * 360;
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;

  const size = 216;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 82;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);

  const knobX = cx + radius * Math.cos(angleRad);
  const knobY = cy + radius * Math.sin(angleRad);

  function updateFromPointer(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    // Angle clockwise from top (12 o'clock = 0 deg)
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    const rawMins = (deg / 360) * max;
    let snapped = Math.round(rawMins / step) * step;
    if (snapped < min) snapped = deg > 300 ? max : min;
    snapped = Math.max(min, Math.min(max, snapped));
    onChange(snapped);
  }

  const ticks = Array.from({ length: max / step }, (_, i) => (i + 1) * step);

  return (
    <div className="flex flex-col items-center gap-3 py-1">
      <div className="relative flex items-center justify-center">
        <svg
          ref={svgRef}
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          {/* Outer subtle track */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={14}
          />

          {/* 5-min step tick marks */}
          {ticks.map((t) => {
            const tRad = (((t / max) * 360 - 90) * Math.PI) / 180;
            const isMajor = t % 15 === 0;
            const r1 = radius - (isMajor ? 14 : 11);
            const r2 = radius - 7;
            const x1 = cx + r1 * Math.cos(tRad);
            const y1 = cy + r1 * Math.sin(tRad);
            const x2 = cx + r2 * Math.cos(tRad);
            const y2 = cy + r2 * Math.sin(tRad);
            return (
              <line
                key={t}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={t <= clampedValue ? '#0F766E' : '#94A3B8'}
                strokeWidth={isMajor ? 2 : 1}
                strokeLinecap="round"
                opacity={isMajor ? 0.85 : 0.4}
              />
            );
          })}

          {/* Animated active arc */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#0F766E"
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            className={dragging ? '' : 'transition-all duration-200 ease-out'}
          />

          {/* Tactile Thumb Knob */}
          <g className={dragging ? '' : 'transition-all duration-200 ease-out'}>
            <circle
              cx={knobX}
              cy={knobY}
              r={13}
              fill="#FFFFFF"
              stroke="#0F766E"
              strokeWidth={4}
              className="drop-shadow-md"
            />
            <circle cx={knobX} cy={knobY} r={3.5} fill="#0F766E" />
          </g>
        </svg>

        {/* Center Readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {label}
          </span>
          <span className="text-[32px] font-extrabold text-slate-900 tabular-nums leading-none mt-1">
            {clampedValue}
          </span>
          <span className="text-xs font-bold text-teal-700 mt-0.5">minutes</span>
        </div>
      </div>

      {/* Quick 5-min Stepper & Common Presets */}
      <div className="flex items-center gap-2 flex-wrap justify-center">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, clampedValue - step))}
          className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
          aria-label="Decrease 5 minutes"
        >
          <Minus className="w-4 h-4" />
        </button>
        {[15, 20, 30, 45, 60].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onChange(preset)}
            className={`px-2.5 h-8 rounded-full text-xs font-bold tabular-nums transition-colors ${
              clampedValue === preset
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {preset}m
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange(Math.min(max, clampedValue + step))}
          className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
          aria-label="Increase 5 minutes"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
