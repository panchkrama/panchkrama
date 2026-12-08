'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, History, Phone, UserCheck } from 'lucide-react';
import { formatDisplayDate } from '@/lib/engine';
import {
  fetchPatientLastTherapyByMobile,
  PatientLastTherapySummary,
} from '@/lib/store';

interface PatientMobileFieldProps {
  value: string;
  onChange: (val: string) => void;
  onAutoFillPatient?: (info: PatientLastTherapySummary) => void;
  label?: string;
}

export function PatientMobileField({
  value,
  onChange,
  onAutoFillPatient,
  label = 'Patient Mobile (10 Digits) *',
}: PatientMobileFieldProps) {
  const [history, setHistory] = useState<PatientLastTherapySummary | null>(null);
  const [checkedMobile, setCheckedMobile] = useState('');

  useEffect(() => {
    const clean = value.replace(/\D/g, '');
    if (clean.length !== 10) {
      return;
    }
    let cancelled = false;
    fetchPatientLastTherapyByMobile(clean)
      .then((res) => {
        if (cancelled) return;
        setHistory(res);
        setCheckedMobile(clean);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory(null);
        setCheckedMobile(clean);
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const isTenDigits = value.length === 10;
  const isChecking = isTenDigits && checkedMobile !== value;
  const activeHistory = isTenDigits && checkedMobile === value ? history : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-600">{label}</label>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
            isTenDigits
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-800'
          }`}
        >
          {isTenDigits ? '10/10 ✓' : `${value.length}/10 digits`}
        </span>
      </div>

      <div className="relative">
        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="tel"
          inputMode="numeric"
          minLength={10}
          maxLength={10}
          pattern="\d{10}"
          required
          value={value}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
            if (cleaned.length < 10) {
              setHistory(null);
              setCheckedMobile('');
            }
            onChange(cleaned);
          }}
          placeholder="10-digit mobile number"
          className="w-full h-11 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
        />
      </div>

      {isChecking && (
        <p className="text-[11px] text-slate-500 animate-pulse">
          Checking previous therapy history...
        </p>
      )}

      {activeHistory && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3 space-y-2 animate-card-in">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1">
                <History className="w-3.5 h-3.5 text-amber-700" />
                Returning Patient • पिछली थेरेपी का विवरण
              </p>
              <p className="text-xs font-extrabold text-slate-900 mt-0.5">
                {activeHistory.patient_name} ({activeHistory.age}
                {activeHistory.gender === 'male' ? 'M' : 'F'})
                {activeHistory.registration_no ? ` • Reg #${activeHistory.registration_no}` : ''}
              </p>
            </div>
            {onAutoFillPatient && (
              <button
                type="button"
                onClick={() => onAutoFillPatient(activeHistory)}
                className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 tap-spring"
              >
                <UserCheck className="w-3 h-3" />
                Auto-Fill
              </button>
            )}
          </div>

          <div className="rounded-xl bg-white/85 border border-amber-200/70 px-2.5 py-2 text-[11px] space-y-0.5">
            <p className="font-bold text-teal-900">
              Last Therapy: {activeHistory.therapy_name}
            </p>
            <p className="text-slate-700 flex items-center gap-1.5 flex-wrap tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-teal-700" />
                {activeHistory.duration_minutes} mins/day
              </span>
              <span>•</span>
              <span>
                {activeHistory.completed_count}/{activeHistory.total_days} days ({activeHistory.status})
              </span>
            </p>
            <p className="text-slate-600 tabular-nums">
              Duration:{' '}
              <strong>
                {activeHistory.first_date ? formatDisplayDate(activeHistory.first_date) : '—'}
              </strong>{' '}
              to{' '}
              <strong>
                {activeHistory.last_date ? formatDisplayDate(activeHistory.last_date) : '—'}
              </strong>{' '}
              • {activeHistory.hospital_name}
            </p>
          </div>
        </div>
      )}

      {isTenDigits && !isChecking && checkedMobile === value && !activeHistory && (
        <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" />
          New patient mobile verified (10 digits)
        </p>
      )}
    </div>
  );
}
