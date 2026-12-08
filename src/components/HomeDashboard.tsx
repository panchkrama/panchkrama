'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Building2,
  CalendarCheck2,
  ChevronRight,
  Flame,
  IndianRupee,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  computeDoctorQuota,
  computeEmployeeOfTheMonth,
  computeMonthlyWorkingDays,
  computeTopTherapies,
  formatMinutesAsHours,
  formatMonthLabel,
  getAddedTherapistCounts,
  getDailyGenderMinutesCapacity,
  getMonthKey,
  getTodayISO,
} from '@/lib/engine';
import {
  Hospital,
  PanchkramDataSnapshot,
  User,
} from '@/lib/types';
import { Avatar } from './ui/Avatar';

interface HomeDashboardProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  activeHospitalId: string | 'ALL_DISTRICT';
  onChangeHospitalFilter: (val: string) => void;
  onNavigateTab: (tab: string) => void;
}

export function HomeDashboard({
  user,
  snapshot,
  activeHospitalId,
  onChangeHospitalFilter,
  onNavigateTab,
}: HomeDashboardProps) {
  const today = getTodayISO();
  const monthKey = getMonthKey(today);
  const currentHospital = snapshot.hospitals.find((h) => h.id === user.hospital_id);
  const districtHospitals = snapshot.hospitals.filter(
    (h) => h.district.toLowerCase() === (currentHospital?.district ?? '').toLowerCase()
  );

  const scopedHospitalId =
    activeHospitalId === 'ALL_DISTRICT' ? undefined : activeHospitalId;
  const isHospitalAllowed = (hId: string) => {
    if (scopedHospitalId) return hId === scopedHospitalId;
    return districtHospitals.some((dh) => dh.id === hId);
  };

  const scopedReferrals = snapshot.referrals.filter((r) => isHospitalAllowed(r.hospital_id));
  const scopedSessions = snapshot.sessions.filter((s) => isHospitalAllowed(s.hospital_id));

  const employeeOfMonth = computeEmployeeOfTheMonth({
    hospitalId: scopedHospitalId,
    hospitals: scopedHospitalId ? snapshot.hospitals : districtHospitals,
    users: snapshot.users,
    referrals: snapshot.referrals,
    sessions: snapshot.sessions,
    monthKey,
  });

  const topTherapies = computeTopTherapies({
    hospitalId: scopedHospitalId,
    referrals: snapshot.referrals,
    sessions: snapshot.sessions,
    therapies: snapshot.therapies,
    monthKey,
  });

  const todaySessions = scopedSessions.filter(
    (s) => s.scheduled_date === today && (s.status === 'scheduled' || s.status === 'completed')
  );
  const todayCompleted = todaySessions.filter((s) => s.status === 'completed').length;
  const pendingPlanCount = scopedReferrals.filter((r) => r.status === 'pending_plan').length;
  const activePatientsCount = scopedReferrals.filter(
    (r) => r.status === 'active' || r.status === 'pending_plan'
  ).length;
  const droppedCount = scopedReferrals.filter((r) => r.status === 'dropped_absent').length;

  const monthReferrals = scopedReferrals.filter(
    (r) => r.quota_month === monthKey && r.status !== 'dropped_absent'
  );
  const monthGenerated = monthReferrals.reduce((sum, r) => sum + r.total_fee, 0);
  const monthCollected = monthReferrals.reduce((sum, r) => sum + r.paid_fee, 0);

  const selectedHospitalObj: Hospital | undefined = scopedHospitalId
    ? snapshot.hospitals.find((h) => h.id === scopedHospitalId)
    : undefined;
  const activeSettings = scopedHospitalId
    ? snapshot.settings.find((s) => s.hospital_id === scopedHospitalId)
    : undefined;

  const maleDailyMinutes = getDailyGenderMinutesCapacity(
    activeSettings,
    'male',
    snapshot.users,
    scopedHospitalId
  );
  const femaleDailyMinutes = getDailyGenderMinutesCapacity(
    activeSettings,
    'female',
    snapshot.users,
    scopedHospitalId
  );
  const addedTherapists = scopedHospitalId
    ? getAddedTherapistCounts(snapshot.users, scopedHospitalId)
    : { male: 0, female: 0, total: 0 };
  const monthWorkingDays = scopedHospitalId
    ? computeMonthlyWorkingDays(monthKey, scopedHospitalId, snapshot.holidays).workingDays
    : activeSettings?.working_days_per_month ?? 24;

  const doctorQuota =
    user.role === 'doctor'
      ? computeDoctorQuota(
          user.hospital_id,
          user.id,
          monthKey,
          snapshot.settings.find((s) => s.hospital_id === user.hospital_id),
          snapshot.users,
          snapshot.referrals,
          snapshot.therapies,
          snapshot.holidays
        )
      : null;

  return (
    <div className="space-y-4">
      {/* District Officer Multi-Hospital Selector */}
      {user.role === 'district_officer' && (
        <div className="ios-card p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-teal-700" />
              {currentHospital?.district} District Monitoring
            </span>
            <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
              {districtHospitals.length} Hospitals
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => onChangeHospitalFilter('ALL_DISTRICT')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                activeHospitalId === 'ALL_DISTRICT'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All District Hospitals
            </button>
            {districtHospitals.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => onChangeHospitalFilter(h.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeHospitalId === h.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {h.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Contextual Greeting Strip */}
      <div className="px-1 flex items-end justify-between gap-2">
        <div>
          <p className="text-[12px] font-semibold text-teal-700">
            {selectedHospitalObj
              ? selectedHospitalObj.name
              : `${currentHospital?.district ?? 'District'} Consolidated View`}
          </p>
          <h2 className="text-[20px] font-extrabold tracking-tight text-slate-900 leading-tight mt-0.5">
            Namaste, {user.name.split(' (')[0]}
          </h2>
        </div>
        <span className="text-[11px] font-semibold text-slate-500 bg-white border border-slate-200/80 px-2.5 py-1 rounded-full shrink-0">
          {formatMonthLabel(monthKey)}
        </span>
      </div>

      {/* 🏆 EMPLOYEE OF THE MONTH SPOTLIGHT CARD */}
      <div className="ios-card overflow-hidden border-amber-200/80">
        <div className="bg-gradient-to-r from-amber-50/90 via-amber-50/50 to-white px-4 py-2.5 border-b border-amber-100 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-600" />
            <span className="text-[12px] font-extrabold tracking-wide uppercase text-amber-900">
              Panchkrama Therapist of the Month • माह का श्रेष्ठ पंचकर्म सहायक
            </span>
          </div>
          {employeeOfMonth?.isFallbackPreviousMonth && (
            <span className="text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
              {formatMonthLabel(employeeOfMonth.monthKey)}
            </span>
          )}
        </div>

        {employeeOfMonth ? (
          <div className="p-4 flex items-center gap-3.5">
            <div className="relative">
              <Avatar
                name={employeeOfMonth.therapist.name}
                photoUrl={employeeOfMonth.therapist.photo_url}
                size="xl"
                ringClassName="ring-2 ring-amber-400 ring-offset-2"
              />
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center shadow-sm">
                🏆
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-extrabold text-slate-900 truncate">
                {employeeOfMonth.therapist.name}
              </p>
              <p className="text-[12px] text-slate-500 truncate">
                {employeeOfMonth.hospitalName}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold tabular-nums">
                  <IndianRupee className="w-3 h-3" />
                  {employeeOfMonth.totalRevenue.toLocaleString('en-IN')} Revenue
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold tabular-nums">
                  <CalendarCheck2 className="w-3 h-3 text-teal-700" />
                  {employeeOfMonth.completedSessions} Sessions
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 text-xs text-slate-500">
            Complete therapy sessions this month to crown the Panchkrama Therapist of the Month.
          </div>
        )}
      </div>

      {/* Clinical KPI 2x2 Grid (Tremor-inspired) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab(user.role === 'doctor' ? 'doctor' : 'floor')}
          className="ios-card p-3.5 text-left hover:bg-slate-50/70 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Today&apos;s Floor</span>
            <Activity className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-1.5 text-[22px] font-extrabold text-slate-900 tabular-nums leading-none">
            {todayCompleted}
            <span className="text-sm font-semibold text-slate-400">/{todaySessions.length}</span>
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {pendingPlanCount > 0
              ? `${pendingPlanCount} awaiting slot plan`
              : 'Sessions done today'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('reports')}
          className="ios-card p-3.5 text-left hover:bg-slate-50/70 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Month Fee</span>
            <IndianRupee className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 text-[22px] font-extrabold text-slate-900 tabular-nums leading-none">
            ₹{monthCollected.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            of ₹{monthGenerated.toLocaleString('en-IN')} billed
          </p>
        </button>

        <div className="ios-card p-3.5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Active Cases</span>
            <Users className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-1.5 text-[22px] font-extrabold text-slate-900 tabular-nums leading-none">
            {activePatientsCount}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500">Ongoing Panchakarma plans</p>
        </div>

        <div className="ios-card p-3.5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">3-Strike Drops</span>
            <AlertTriangle
              className={`w-4 h-4 ${droppedCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}
            />
          </div>
          <p className="mt-1.5 text-[22px] font-extrabold text-slate-900 tabular-nums leading-none">
            {droppedCount}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500">Needs re-planning</p>
        </div>
      </div>

      {/* Doctor Personal Quota Quick Strip */}
      {doctorQuota && (
        <div className="ios-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-700" />
              <h3 className="text-[14px] font-bold text-slate-900">
                My Monthly Quota • मेरा मासिक कोटा
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('doctor')}
              className="text-xs font-semibold text-teal-700 flex items-center gap-0.5"
            >
              Refer <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: 'Male Quota', pool: doctorQuota.malePool },
              { label: 'Female Quota', pool: doctorQuota.femalePool },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
              >
                <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
                <p className="text-[15px] font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatMinutesAsHours(item.pool.remainingMinutesForDoctor)}{' '}
                  <span className="text-xs font-medium text-slate-400">
                    / {formatMinutesAsHours(item.pool.perDoctorMinutesQuota)} left
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Daily Capacity Bar (when scoped to single hospital) */}
      {activeSettings && (
        <div className="ios-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-bold text-slate-900">
              Daily Therapist Time Pool ({monthWorkingDays} working days)
            </h3>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {addedTherapists.male}M + {addedTherapists.female}F
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-sky-50/70 border border-sky-100 px-3 py-2">
              <span className="font-semibold text-sky-900">Male Pool/Day</span>
              <p className="font-bold text-sky-950 tabular-nums mt-0.5">
                {maleDailyMinutes > 0
                  ? `${formatMinutesAsHours(maleDailyMinutes)} (${maleDailyMinutes}m)`
                  : '0 mins (No Therapist)'}
              </p>
            </div>
            <div className="rounded-xl bg-pink-50/70 border border-pink-100 px-3 py-2">
              <span className="font-semibold text-pink-900">Female Pool/Day</span>
              <p className="font-bold text-pink-950 tabular-nums mt-0.5">
                {femaleDailyMinutes > 0
                  ? `${formatMinutesAsHours(femaleDailyMinutes)} (${femaleDailyMinutes}m)`
                  : '0 mins (No Therapist)'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top 5 Most Popular Therapies */}
      <div className="ios-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-600" />
            <h3 className="text-[14px] font-bold text-slate-900">
              Top 5 Therapies This Month • प्रमुख चिकित्साएँ
            </h3>
          </div>
        </div>

        {topTherapies.length === 0 ? (
          <p className="text-xs text-slate-500">No completed sessions recorded this month yet.</p>
        ) : (
          <div className="space-y-2.5">
            {topTherapies.map((item, idx) => (
              <div key={item.therapy.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-semibold text-slate-800 truncate">
                    {idx + 1}. {item.therapy.name}
                  </span>
                  <span className="text-xs font-bold text-slate-700 tabular-nums shrink-0">
                    {item.sessionCount} ({item.sharePercent}%) • ₹{item.revenue.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all duration-700 ease-out"
                    style={{ width: `${Math.max(8, item.sharePercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
