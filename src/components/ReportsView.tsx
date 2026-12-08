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
  formatMinutesAsHours,
  formatMonthLabel,
  formatSlotRangeDisplay,
  getMonthKey,
  getReferralTherapies,
  getReferralVisitMinutes,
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
  const today = getTodayISO();
  const [rangeMode, setRangeMode] = useState<'month' | 'custom'>('month');
  const [monthKey, setMonthKey] = useState(getMonthKey(today));
  const [fromDate, setFromDate] = useState(`${getMonthKey(today)}-01`);
  const [toDate, setToDate] = useState(today);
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

  const matchesDateFilter = React.useCallback(
    (dateStr: string) => {
      if (rangeMode === 'month') return dateStr.startsWith(monthKey);
      return dateStr >= fromDate && dateStr <= toDate;
    },
    [rangeMode, monthKey, fromDate, toDate]
  );

  const periodReferrals = useMemo(
    () =>
      snapshot.referrals.filter((r) => {
        if (!isHospitalAllowed(r.hospital_id) || r.status === 'dropped_absent') return false;
        if (rangeMode === 'month') return r.quota_month === monthKey;
        return matchesDateFilter(r.created_at.slice(0, 10));
      }),
    [snapshot.referrals, isHospitalAllowed, rangeMode, monthKey, matchesDateFilter]
  );

  const periodCompletedSessions = useMemo(
    () =>
      snapshot.sessions.filter(
        (s) =>
          isHospitalAllowed(s.hospital_id) &&
          s.status === 'completed' &&
          matchesDateFilter(s.scheduled_date)
      ),
    [snapshot.sessions, isHospitalAllowed, matchesDateFilter]
  );

  const totalGenerated = periodReferrals.reduce((sum, r) => sum + r.total_fee, 0);
  const totalCollected = periodReferrals.reduce((sum, r) => sum + r.paid_fee, 0);
  const totalPending = Math.max(0, totalGenerated - totalCollected);

  const doctorBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; patients: number; sessions: number; revenue: number }
    >();
    for (const r of periodReferrals) {
      const docKey = r.doctor_id ?? '__unassigned__';
      const doc = r.doctor_id ? userMap.get(r.doctor_id) : undefined;
      const prev = map.get(docKey) ?? {
        name: doc?.name ?? 'Doctor',
        patients: 0,
        sessions: 0,
        revenue: 0,
      };
      map.set(docKey, {
        name: prev.name,
        patients: prev.patients + 1,
        sessions: prev.sessions + r.total_days,
        revenue: prev.revenue + r.paid_fee,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [periodReferrals, userMap]);

  const therapistBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        sessions: number;
        longCount: number;
        shortCount: number;
        totalMinutes: number;
        revenue: number;
      }
    >();
    for (const s of periodCompletedSessions) {
      if (!s.performed_by_user_id) continue;
      const u = userMap.get(s.performed_by_user_id);
      if (!u || u.role !== 'therapist') continue;
      const ref = refMap.get(s.referral_id);
      const refTherapies = ref ? getReferralTherapies(ref, therapyMap) : [];
      const therapistList = refTherapies.filter((t) => t.performed_by !== 'doctor');
      const visitMins =
        typeof s.daily_visit_minutes === 'number' && s.daily_visit_minutes > 0
          ? s.daily_visit_minutes
          : ref
            ? getReferralVisitMinutes(ref, therapyMap)
            : 0;
      const prev = map.get(u.id) ?? {
        id: u.id,
        name: u.name,
        sessions: 0,
        longCount: 0,
        shortCount: 0,
        totalMinutes: 0,
        revenue: 0,
      };
      map.set(u.id, {
        id: u.id,
        name: u.name,
        sessions: prev.sessions + 1,
        longCount: prev.longCount + therapistList.filter((t) => t.category === 'long').length,
        shortCount: prev.shortCount + therapistList.filter((t) => t.category === 'short').length,
        totalMinutes: prev.totalMinutes + visitMins,
        revenue: prev.revenue + s.daily_fee_amount,
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.revenue - a.revenue || b.sessions - a.sessions
    );
  }, [periodCompletedSessions, userMap, refMap, therapyMap]);

  const therapyBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; category: string; sessions: number; revenue: number }>();
    for (const s of periodCompletedSessions) {
      const ref = refMap.get(s.referral_id);
      if (!ref) continue;
      const refTherapies = getReferralTherapies(ref, therapyMap);
      for (const th of refTherapies) {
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
          revenue: prev.revenue + th.rate,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.sessions - a.sessions);
  }, [periodCompletedSessions, refMap, therapyMap]);

  const eom = computeEmployeeOfTheMonth({
    hospitalId: hospitalId === 'ALL_DISTRICT' ? undefined : hospitalId,
    hospitals: snapshot.hospitals,
    users: snapshot.users,
    referrals: snapshot.referrals,
    sessions: snapshot.sessions,
    monthKey: rangeMode === 'month' ? monthKey : getMonthKey(toDate),
  });

  // Global Patient / Therapy / Reg # Search
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return snapshot.referrals
      .filter((r) => {
        if (!isHospitalAllowed(r.hospital_id)) return false;
        const th = therapyMap.get(r.therapy_id);
        return (
          r.patient_name.toLowerCase().includes(q) ||
          (r.registration_no?.toLowerCase().includes(q) ?? false) ||
          r.patient_mobile.includes(q) ||
          (th?.name.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 15);
  }, [query, snapshot.referrals, therapyMap, isHospitalAllowed]);

  const reportPeriodLabel =
    rangeMode === 'month'
      ? formatMonthLabel(monthKey)
      : `${formatDisplayDate(fromDate)} – ${formatDisplayDate(toDate)}`;

  return (
    <div className="space-y-4">
      {/* Screen Controls (Hidden on Print / PDF) */}
      <div className="ios-card p-3.5 space-y-3 no-print">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-teal-700" />
              Reports &amp; PDF Export
            </h2>
            <p className="text-[11px] text-slate-500">मासिक या कस्टम दिनांक पीडीएफ रिपोर्ट</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <Printer className="w-4 h-4" />
            Save PDF / Print
          </button>
        </div>

        {/* Monthly vs Custom Date Range Segmented Toggle */}
        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setRangeMode('month')}
            className={`py-1.5 rounded-lg ${
              rangeMode === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            Monthly Report
          </button>
          <button
            type="button"
            onClick={() => setRangeMode('custom')}
            className={`py-1.5 rounded-lg ${
              rangeMode === 'custom' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            Custom Date Range
          </button>
        </div>

        {rangeMode === 'month' ? (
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
                  placeholder="Patient, Reg #, therapy..."
                  className="w-full h-10 pl-8 pr-2.5 rounded-xl bg-slate-100 text-xs"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-100 text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-100 text-xs font-bold tabular-nums"
                />
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Global search patient, Reg #, therapy..."
                className="w-full h-10 pl-8 pr-2.5 rounded-xl bg-slate-100 text-xs"
              />
            </div>
          </div>
        )}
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
                const refTherapies = getReferralTherapies(r, therapyMap);
                const doc = r.doctor_id ? userMap.get(r.doctor_id) : undefined;
                return (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {r.patient_name} ({r.age}
                        {r.gender === 'male' ? 'M' : 'F'}){' '}
                        {r.registration_no ? `• Reg #${r.registration_no}` : ''}
                      </p>
                      <p className="text-teal-800 font-medium truncate">
                        {refTherapies.map((t) => t.name).join(' + ')} • {r.total_days}d • Ref:{' '}
                        {doc?.name}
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

      {/* A4 Printable / PDF Summary */}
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
              Panchakarma Report • {reportPeriodLabel}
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
              {periodCompletedSessions.length}{' '}
              <span className="text-xs font-medium">sessions</span>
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
                  Panchkrama Therapist of the Month • माह का श्रेष्ठ पंचकर्म सहायक ({formatMonthLabel(eom.monthKey)})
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
              <p className="p-3 text-xs text-slate-500">No referrals for this period.</p>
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
                    <span className="text-slate-500 tabular-nums">
                      ({t.longCount}L + {t.shortCount}S • {formatMinutesAsHours(t.totalMinutes)})
                    </span>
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
              <p className="p-3 text-xs text-slate-500">No completed therapies in this period.</p>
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

        {/* Detailed Completed Session Log (included in PDF) */}
        {periodCompletedSessions.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Completed Sessions Log ({periodCompletedSessions.length})
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl">
              {periodCompletedSessions.map((s) => {
                const ref = refMap.get(s.referral_id);
                const th = ref ? therapyMap.get(ref.therapy_id) : undefined;
                const perf = s.performed_by_user_id ? userMap.get(s.performed_by_user_id) : undefined;
                return (
                  <div key={s.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">
                        {ref?.patient_name}{' '}
                        {ref?.registration_no ? `(Reg #${ref.registration_no})` : ''} — {th?.name}
                      </p>
                      <p className="text-slate-500 tabular-nums">
                        {formatDisplayDate(s.scheduled_date)}
                        {s.slot_time ? ` • ${formatSlotRangeDisplay(s.slot_time)}` : ''} •{' '}
                        {th?.duration_minutes ?? 30}m • {perf?.name ?? 'Staff'}
                      </p>
                    </div>
                    <span className="font-bold text-slate-800 tabular-nums shrink-0">
                      ₹{s.daily_fee_amount}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Print Footer Signatures */}
        <div className="hidden print:grid grid-cols-3 gap-8 pt-10 text-center text-xs text-slate-700">
          <div className="border-t border-slate-400 pt-1.5">Panchakarma Therapist</div>
          <div className="border-t border-slate-400 pt-1.5">Hospital Admin</div>
          <div className="border-t border-slate-400 pt-1.5">
            Hospital In-Charge / Medical Supdt.
          </div>
        </div>
        <p className="hidden print:block text-[10px] text-slate-400 text-right">
          Generated on {formatDisplayDate(today)} via पंचक्रम (PanchKram)
        </p>
      </div>
    </div>
  );
}
