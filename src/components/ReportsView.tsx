'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  FileText,
  IndianRupee,
  Printer,
  Search,
} from 'lucide-react';
import {
  computeEmployeeOfTheMonth,
  formatDisplayDate,
  formatMonthLabel,
  getMonthKey,
  getTodayISO,
} from '@/lib/engine';
import { PanchkramDataSnapshot, User } from '@/lib/types';
import { PanchkramLogo } from './ui/PanchkramLogo';

interface ReportsViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string | 'ALL_DISTRICT';
}

export function ReportsView({ user, snapshot, hospitalId }: ReportsViewProps) {
  const [monthKey, setMonthKey] = useState(getMonthKey(getTodayISO()));
  const [query, setQuery] = useState('');

  const userHospital = snapshot.hospitals.find((h) => h.id === user.hospital_id);
  const districtHospitals = snapshot.hospitals.filter(
    (h) => h.district.toLowerCase() === (userHospital?.district ?? '').toLowerCase()
  );

  const isHospitalAllowed = React.useCallback(
    (hId: string) => {
      if (hospitalId !== 'ALL_DISTRICT') return hId === hospitalId;
      return districtHospitals.some((dh) => dh.id === hId);
    },
    [hospitalId, districtHospitals]
  );

  const selectedHospital =
    hospitalId === 'ALL_DISTRICT'
      ? undefined
      : snapshot.hospitals.find((h) => h.id === hospitalId);

  const therapyMap = useMemo(
    () => new Map(snapshot.therapies.map((t) => [t.id, t])),
    [snapshot.therapies]
  );
  const userMap = useMemo(
    () => new Map(snapshot.users.map((u) => [u.id, u])),
    [snapshot.users]
  );
  const refMap = useMemo(
    () => new Map(snapshot.referrals.map((r) => [r.id, r])),
    [snapshot.referrals]
  );

  const monthReferrals = useMemo(
    () =>
      snapshot.referrals.filter(
        (r) =>
          isHospitalAllowed(r.hospital_id) &&
          r.quota_month === monthKey &&
          r.status !== 'dropped_absent'
      ),
    [snapshot.referrals, hospitalId, monthKey]
  );

  const monthCompletedSessions = useMemo(
    () =>
      snapshot.sessions.filter(
        (s) =>
          isHospitalAllowed(s.hospital_id) &&
          s.status === 'completed' &&
          s.scheduled_date.startsWith(monthKey)
      ),
    [snapshot.sessions, hospitalId, monthKey]
  );

  const totalGenerated = monthReferrals.reduce((sum, r) => sum + r.total_fee, 0);
  const totalCollected = monthReferrals.reduce((sum, r) => sum + r.paid_fee, 0);
  const totalPending = Math.max(0, totalGenerated - totalCollected);

  const doctorBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; patients: number; sessions: number; revenue: number }
    >();
    for (const r of monthReferrals) {
      const doc = userMap.get(r.doctor_id);
      const prev = map.get(r.doctor_id) ?? {
        name: doc?.name ?? 'Doctor',
        patients: 0,
        sessions: 0,
        revenue: 0,
      };
      map.set(r.doctor_id, {
        name: prev.name,
        patients: prev.patients + 1,
        sessions: prev.sessions + r.total_days,
        revenue: prev.revenue + r.paid_fee,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [monthReferrals, userMap]);

  const therapistBreakdown = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sessions: number; revenue: number }>();
    for (const s of monthCompletedSessions) {
      if (!s.performed_by_user_id) continue;
      const u = userMap.get(s.performed_by_user_id);
      if (!u || u.role !== 'therapist') continue;
      const prev = map.get(u.id) ?? { id: u.id, name: u.name, sessions: 0, revenue: 0 };
      map.set(u.id, {
        id: u.id,
        name: u.name,
        sessions: prev.sessions + 1,
        revenue: prev.revenue + s.daily_fee_amount,
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.revenue - a.revenue || b.sessions - a.sessions
    );
  }, [monthCompletedSessions, userMap]);

  const therapyBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; category: string; sessions: number; revenue: number }>();
    for (const s of monthCompletedSessions) {
      const ref = refMap.get(s.referral_id);
      if (!ref) continue;
      const th = therapyMap.get(ref.therapy_id);
      if (!th) continue;
      const prev = map.get(th.id) ?? {
        name: th.name,
        category: th.category,
        sessions: 0,
        revenue: 0,
      };
      map.set(th.id, {
        name: th.name,
        category: th.category,
        sessions: prev.sessions + 1,
        revenue: prev.revenue + s.daily_fee_amount,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.sessions - a.sessions);
  }, [monthCompletedSessions, refMap, therapyMap]);

  const eom = computeEmployeeOfTheMonth({
    hospitalId: hospitalId === 'ALL_DISTRICT' ? undefined : hospitalId,
    hospitals: snapshot.hospitals,
    users: snapshot.users,
    referrals: snapshot.referrals,
    sessions: snapshot.sessions,
    monthKey,
  });

  // Global Patient / Therapy Search results
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return snapshot.referrals
      .filter((r) => {
        if (!isHospitalAllowed(r.hospital_id)) return false;
        const th = therapyMap.get(r.therapy_id);
        return (
          r.patient_name.toLowerCase().includes(q) ||
          r.patient_mobile.includes(q) ||
          (th?.name.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 15);
  }, [query, snapshot.referrals, therapyMap, hospitalId]);

  return (
    <div className="space-y-4">
      {/* Screen Controls (Hidden on Print) */}
      <div className="ios-card p-3.5 space-y-3 no-print">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-teal-700" />
              Monthly Reports &amp; Global Search
            </h2>
            <p className="text-[11px] text-slate-500">मासिक वित्तीय एवं पंचकर्म रिपोर्ट</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <Printer className="w-4 h-4" />
            Print A4
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Report Month
            </label>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-100 text-xs font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Global Search
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Patient / therapy..."
                className="w-full h-10 pl-8 pr-2.5 rounded-xl bg-slate-100 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Global Search Hits (Screen Only) */}
      {query.trim() && (
        <div className="ios-card p-4 space-y-2.5 no-print">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Search Results ({searchResults.length})
          </h3>
          {searchResults.length === 0 ? (
            <p className="text-xs text-slate-500">No matching patient or therapy records found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {searchResults.map((r) => {
                const th = therapyMap.get(r.therapy_id);
                const doc = userMap.get(r.doctor_id);
                return (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {r.patient_name} ({r.age}
                        {r.gender === 'male' ? 'M' : 'F'})
                      </p>
                      <p className="text-teal-800 font-medium truncate">
                        {th?.name} • {r.total_days}d • Ref: {doc?.name}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-bold text-slate-900">
                        ₹{r.paid_fee}/{r.total_fee}
                      </p>
                      <p className="text-[10px] uppercase text-slate-500">{r.status}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* A4 Printable Header (Visible on Print + Clean Summary Card on Screen) */}
      <div className="ios-card p-5 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <PanchkramLogo size="md" hospitalLogoUrl={selectedHospital?.logo_url} />
          <div className="text-right">
            <h1 className="text-base font-extrabold text-slate-900">
              {selectedHospital
                ? selectedHospital.name
                : `${userHospital?.district ?? ''} District AYUSH Consolidated Report`}
            </h1>
            <p className="text-xs text-slate-600">
              {selectedHospital?.address ?? `${districtHospitals.length} Hospitals`}
            </p>
            <p className="text-xs font-bold text-teal-800 mt-1">
              Monthly Panchakarma Report • {formatMonthLabel(monthKey)}
            </p>
          </div>
        </div>

        {/* Financial Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Total Billed</p>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              ₹{totalGenerated.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 p-3">
            <p className="text-[11px] font-semibold text-emerald-800">Collected</p>
            <p className="text-lg font-extrabold text-emerald-900 tabular-nums">
              ₹{totalCollected.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200/70 p-3">
            <p className="text-[11px] font-semibold text-amber-800">Pending</p>
            <p className="text-lg font-extrabold text-amber-900 tabular-nums">
              ₹{totalPending.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200/70 p-3">
            <p className="text-[11px] font-semibold text-sky-800">Completed</p>
            <p className="text-lg font-extrabold text-sky-900 tabular-nums">
              {monthCompletedSessions.length} <span className="text-xs font-medium">sessions</span>
            </p>
          </div>
        </div>

        {/* Employee of the Month Summary */}
        {eom && (
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-[11px] font-bold uppercase text-amber-900">
                  Employee of the Month ({formatMonthLabel(eom.monthKey)})
                </p>
                <p className="text-sm font-extrabold text-slate-900">{eom.therapist.name}</p>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-sm font-extrabold text-emerald-800">
                ₹{eom.totalRevenue.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-slate-600">{eom.completedSessions} sessions</p>
            </div>
          </div>
        )}

        {/* Doctor-Wise Referrals & Revenue */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Doctor-Wise Referrals &amp; Collection
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl">
            {doctorBreakdown.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No referrals for this month.</p>
            ) : (
              doctorBreakdown.map((d) => (
                <div key={d.name} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{d.name}</p>
                    <p className="text-slate-500 tabular-nums">
                      {d.patients} patients • {d.sessions} planned days
                    </p>
                  </div>
                  <span className="font-extrabold text-slate-900 tabular-nums inline-flex items-center">
                    <IndianRupee className="w-3 h-3" />
                    {d.revenue.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Therapist-Wise Sessions & Revenue */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Therapist-Wise Sessions &amp; Revenue
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl">
            {therapistBreakdown.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No completed therapist sessions yet.</p>
            ) : (
              therapistBreakdown.map((t, idx) => (
                <div key={t.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">
                      {idx === 0 ? '🏆 ' : ''}
                      {t.name}
                    </span>
                    <span className="text-slate-500 tabular-nums">({t.sessions} sessions)</span>
                  </div>
                  <span className="font-extrabold text-emerald-800 tabular-nums">
                    ₹{t.revenue.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Therapy-Wise Breakdown */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Therapy-Wise Breakdown
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl">
            {therapyBreakdown.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No completed therapies this month.</p>
            ) : (
              therapyBreakdown.map((tb) => (
                <div key={tb.name} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 truncate">{tb.name}</span>
                  <span className="font-bold text-slate-700 tabular-nums shrink-0">
                    {tb.sessions}x • ₹{tb.revenue.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Print Footer Signatures */}
        <div className="hidden print:grid grid-cols-3 gap-8 pt-10 text-center text-xs text-slate-700">
          <div className="border-t border-slate-400 pt-1.5">Panchakarma Therapist</div>
          <div className="border-t border-slate-400 pt-1.5">Hospital Admin</div>
          <div className="border-t border-slate-400 pt-1.5">
            Hospital In-Charge / Medical Supdt.
          </div>
        </div>
        <p className="hidden print:block text-[10px] text-slate-400 text-right">
          Generated on {formatDisplayDate(getTodayISO())} via पंचक्रम (PanchKram)
        </p>
      </div>
    </div>
  );
}
