'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  IndianRupee,
  PackageCheck,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  computeAvailableStartSlots,
  computeConsecutiveWorkingDates,
  computeDoctorQuota,
  computeVisitTimingBreakdown,
  findEarliestAvailableDateInMonth,
  formatDisplayDate,
  formatMinutesAsHours,
  formatMonthLabel,
  getMonthKey,
  getNextMonthKey,
  getReferralTherapies,
  getReferralVisitMinutes,
  getRemainingGenderQuota,
  getTodayISO,
} from '@/lib/engine';
import {
  filterRealItems,
  getTherapyBlueprint,
  isNoneItemsList,
  isNoneOil,
} from '@/lib/panchakarma-items';
import { createReferral, markSessionCompleted, updateReferralSamagri } from '@/lib/store';
import {
  formatPerformedByLabel,
  formatTherapyCategoryLabel,
  Gender,
  PanchkramDataSnapshot,
  PatientReferral,
  PaymentMode,
  RequiredItem,
  TherapyMaster,
  User,
} from '@/lib/types';
import { SamagriFields } from './SamagriEditorSheet';
import { WhatsAppDispatchSheet } from './WhatsAppDispatchSheet';
import { WhatsAppDispatchPayload } from '@/lib/whatsapp';
import { AnimatedCheckmark } from './ui/AnimatedCheckmark';
import { PatientMobileField } from './ui/PatientMobileField';
import { SheetModal } from './ui/SheetModal';

interface DoctorPortalViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string;
  onRefresh: () => Promise<void>;
}

export function DoctorPortalView({
  user,
  snapshot,
  hospitalId,
  onRefresh,
}: DoctorPortalViewProps) {
  const today = getTodayISO();
  const currentMonth = getMonthKey(today);
  const nextMonth = getNextMonthKey(currentMonth);

  const [subTab, setSubTab] = useState<'my_cases' | 'doctor_procs' | 'fellow_docs'>('my_cases');
  const [showReferSheet, setShowReferSheet] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);

  // Referral Form State
  const [registrationNo, setRegistrationNo] = useState('');
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('42');
  const [gender, setGender] = useState<Gender>('male');
  const [patientMobile, setPatientMobile] = useState('');
  const [therapySearch, setTherapySearch] = useState('');
  const [selectedTherapyIds, setSelectedTherapyIds] = useState<string[]>([]);
  const [totalDays, setTotalDays] = useState('7');
  const [startDate, setStartDate] = useState(today);
  const [autoSchedule, setAutoSchedule] = useState(true);
  const [notes, setNotes] = useState('');
  const [prescribedOil, setPrescribedOil] = useState('');
  const [requiredItems, setRequiredItems] = useState<RequiredItem[]>([]);
  const [patientInstructions, setPatientInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit Samagri/Diet Sheet for an existing referral
  const [editingSamagriRef, setEditingSamagriRef] = useState<PatientReferral | null>(null);
  const [editOil, setEditOil] = useState('');
  const [editItems, setEditItems] = useState<RequiredItem[]>([]);
  const [editInstructions, setEditInstructions] = useState('');
  const [waDispatch, setWaDispatch] = useState<WhatsAppDispatchPayload | null>(null);

  // Complete Doctor Procedure Sheet
  const [completingProcSessionId, setCompletingProcSessionId] = useState<string | null>(null);
  const [procPayMode, setProcPayMode] = useState<PaymentMode>('cash');
  const [procReceipt, setProcReceipt] = useState('');

  // If Admin/Incharge visits Doctor Portal, allow inspecting first active doctor
  const activeDoctors = useMemo(
    () =>
      snapshot.users.filter(
        (u) => u.hospital_id === hospitalId && u.role === 'doctor' && u.is_active
      ),
    [snapshot.users, hospitalId]
  );

  const effectiveDoctor = useMemo(() => {
    if (user.role === 'doctor') return user;
    return activeDoctors[0] ?? user;
  }, [user, activeDoctors]);

  const settings = snapshot.settings.find((s) => s.hospital_id === hospitalId);
  const activeTherapists = useMemo(
    () =>
      snapshot.users.filter(
        (u) => u.hospital_id === hospitalId && u.role === 'therapist' && u.is_active
      ),
    [snapshot.users, hospitalId]
  );

  const quota = useMemo(
    () =>
      computeDoctorQuota(
        hospitalId,
        effectiveDoctor.id,
        currentMonth,
        settings,
        snapshot.users,
        snapshot.referrals,
        snapshot.therapies,
        snapshot.holidays
      ),
    [hospitalId, effectiveDoctor.id, currentMonth, settings, snapshot]
  );

  const nextMonthQuota = useMemo(
    () =>
      computeDoctorQuota(
        hospitalId,
        effectiveDoctor.id,
        nextMonth,
        settings,
        snapshot.users,
        snapshot.referrals,
        snapshot.therapies,
        snapshot.holidays
      ),
    [hospitalId, effectiveDoctor.id, nextMonth, settings, snapshot]
  );

  const hospitalTherapies = useMemo(
    () =>
      snapshot.therapies
        .filter((t) => t.hospital_id === hospitalId && t.is_active)
        .sort((a, b) => a.sr_no - b.sr_no),
    [snapshot.therapies, hospitalId]
  );

  const filteredTherapies = useMemo(() => {
    const q = therapySearch.trim().toLowerCase();
    if (!q) return hospitalTherapies;
    return hospitalTherapies.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.includes(q) ||
        String(t.sr_no) === q
    );
  }, [hospitalTherapies, therapySearch]);

  const therapyMap = useMemo(
    () => new Map(snapshot.therapies.map((t) => [t.id, t])),
    [snapshot.therapies]
  );

  const selectedTherapies: TherapyMaster[] = useMemo(() => {
    const resolved = selectedTherapyIds
      .map((id) => therapyMap.get(id))
      .filter((t): t is TherapyMaster => Boolean(t));
    if (resolved.length > 0) return resolved;
    return hospitalTherapies[0] ? [hospitalTherapies[0]] : [];
  }, [selectedTherapyIds, therapyMap, hospitalTherapies]);

  const primaryTherapy = selectedTherapies[0];
  const requestedDays = Math.max(1, Number(totalDays) || 1);

  const visitBreakdown = useMemo(
    () => computeVisitTimingBreakdown(selectedTherapies, settings),
    [selectedTherapies, settings]
  );
  const totalCourseMinutes = visitBreakdown.dailyVisitMinutes * requestedDays;
  const totalCourseFee = Number((visitBreakdown.dailyFeeTotal * requestedDays).toFixed(2));

  const currentPool = getRemainingGenderQuota(
    quota,
    gender,
    visitBreakdown.hasTherapistWork
  );
  const isCurrentMonthExhausted =
    Boolean(currentPool) && currentPool!.remainingMinutesForDoctor < totalCourseMinutes;

  const earliestNextMonthDate = useMemo(() => {
    if (!visitBreakdown.hasTherapistWork || !isCurrentMonthExhausted) {
      return null;
    }
    return findEarliestAvailableDateInMonth({
      monthKey: nextMonth,
      hospitalId,
      gender,
      visitMinutes: visitBreakdown.dailyVisitMinutes,
      visitLongCount: visitBreakdown.longCountInVisit,
      holidays: snapshot.holidays,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
  }, [
    visitBreakdown.hasTherapistWork,
    visitBreakdown.dailyVisitMinutes,
    visitBreakdown.longCountInVisit,
    isCurrentMonthExhausted,
    nextMonth,
    hospitalId,
    gender,
    snapshot,
    settings,
  ]);

  const myReferrals = useMemo(
    () =>
      snapshot.referrals.filter(
        (r) => r.hospital_id === hospitalId && r.doctor_id === effectiveDoctor.id
      ),
    [snapshot.referrals, hospitalId, effectiveDoctor.id]
  );

  const doctorProcedureSessions = useMemo(() => {
    const myProcRefs = new Set(
      myReferrals
        .filter((r) =>
          getReferralTherapies(r, therapyMap).some((t) => t.performed_by === 'doctor')
        )
        .map((r) => r.id)
    );
    return snapshot.sessions.filter((s) => myProcRefs.has(s.referral_id));
  }, [myReferrals, therapyMap, snapshot.sessions]);

  function handleToggleTherapy(t: TherapyMaster) {
    setSelectedTherapyIds((prev) => {
      const base =
        prev.length === 0 && hospitalTherapies[0] ? [hospitalTherapies[0].id] : prev;
      const exists = base.includes(t.id);
      const nextIds = exists
        ? base.length > 1
          ? base.filter((id) => id !== t.id)
          : base
        : [...base, t.id];

      const nextList = nextIds
        .map((id) => therapyMap.get(id))
        .filter((x): x is TherapyMaster => Boolean(x));
      if (nextList.length > 0) {
        const first = nextList[0];
        const bp = getTherapyBlueprint(first.name, first);
        setPrescribedOil(isNoneOil(bp.defaultOil) ? '' : bp.defaultOil);
        setRequiredItems(bp.items);
        if (
          nextList.every((x) => x.performed_by === 'doctor') ||
          first.name.toLowerCase().includes('full course')
        ) {
          setTotalDays('1');
        } else if (totalDays === '1' && !exists) {
          setTotalDays('7');
        }
      }
      return nextIds;
    });
  }

  async function handleSubmitReferral(e: React.FormEvent) {
    e.preventDefault();
    if (selectedTherapies.length === 0) return;
    if (activeTherapists.length === 0 && visitBreakdown.hasTherapistWork) {
      setFormError(
        'जब तक Admin कम से कम 1 सक्रिय Therapist ऐड नहीं करेगा, तब तक थेरेपिस्ट द्वारा की जाने वाली थेरेपी रेफर/शेड्यूल नहीं की जा सकती।'
      );
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const effectiveStart =
        isCurrentMonthExhausted && earliestNextMonthDate ? earliestNextMonthDate : startDate;
      let autoSlotTime = '';
      if (autoSchedule && visitBreakdown.hasTherapistWork) {
        const { dates } = computeConsecutiveWorkingDates({
          startDateISO: effectiveStart,
          totalDays: requestedDays,
          hospitalId,
          gender,
          visitMinutes: visitBreakdown.dailyVisitMinutes,
          visitLongCount: visitBreakdown.longCountInVisit,
          performedBy: 'therapist',
          holidays: snapshot.holidays,
          settings,
          users: snapshot.users,
          sessions: snapshot.sessions,
          referrals: snapshot.referrals,
          therapies: snapshot.therapies,
        });
        const slots = computeAvailableStartSlots({
          dates,
          hospitalId,
          gender,
          durationMinutes: visitBreakdown.dailyVisitMinutes,
          patientMobile,
          hospitalTimings: snapshot.hospitalTimings,
          settings,
          users: snapshot.users,
          sessions: snapshot.sessions,
          referrals: snapshot.referrals,
          therapies: snapshot.therapies,
        });
        autoSlotTime = slots[0]?.value ?? '';
      }
      const res = await createReferral({
        hospital_id: hospitalId,
        registration_no: registrationNo,
        patient_name: patientName,
        age: Number(age) || 35,
        gender,
        patient_mobile: patientMobile,
        doctor_id: effectiveDoctor.id,
        created_by_user_id: user.id,
        therapies: selectedTherapies,
        total_days: requestedDays,
        start_date: effectiveStart,
        slot_time: autoSlotTime,
        auto_schedule: autoSchedule,
        prescribed_oil: prescribedOil,
        required_items: requiredItems,
        patient_instructions: patientInstructions,
        notes,
      });

      const hospObj = snapshot.hospitals.find((h) => h.id === hospitalId);
      setWaDispatch({
        hospitalName: hospObj?.name ?? 'PanchKram AYUSH Hospital',
        patientName: res.referral.patient_name,
        patientAge: res.referral.age,
        patientGender: res.referral.gender,
        patientMobile: res.referral.patient_mobile,
        registrationNo: res.referral.registration_no,
        therapyName: selectedTherapies.map((t) => t.name).join(' + '),
        durationMinutes:
          visitBreakdown.hasTherapistWork
            ? visitBreakdown.dailyVisitMinutes
            : selectedTherapies.reduce((s, t) => s + t.duration_minutes, 0),
        totalDays: requestedDays,
        scheduledDates: res.scheduledDates,
        slotTime: autoSlotTime,
        prescribedOil,
        requiredItems,
        patientInstructions,
        doctorName: effectiveDoctor.name,
        senderName: `Dr. ${effectiveDoctor.name}`,
        senderMobile: effectiveDoctor.mobile,
      });
      await onRefresh();
      setShowReferSheet(false);
      setRegistrationNo('');
      setPatientName('');
      setPatientMobile('');
      setSelectedTherapyIds(hospitalTherapies[0] ? [hospitalTherapies[0].id] : []);
      setPrescribedOil('');
      setRequiredItems([]);
      setPatientInstructions('');
      setNotes('');
      const comboLabel = selectedTherapies.map((t) => t.name).join(' + ');
      setToast({
        type: res.rolledOverToNextMonth ? 'warn' : 'ok',
        msg: res.rolledOverToNextMonth
          ? `Current month quota full — scheduled in Next Month (${formatMonthLabel(res.quotaMonthUsed)}).`
          : `${res.referral.patient_name} planned for ${comboLabel} (${requestedDays}d).`,
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create referral');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteDoctorProc(e: React.FormEvent) {
    e.preventDefault();
    if (!completingProcSessionId) return;
    const ses = snapshot.sessions.find((s) => s.id === completingProcSessionId);
    await markSessionCompleted(completingProcSessionId, effectiveDoctor.id, {
      collectFee: (ses?.daily_fee_amount ?? 0) > 0,
      paymentMode: procPayMode,
      receiptNo: procReceipt,
    });
    await onRefresh();
    setCompletingProcSessionId(null);
    setToast({ type: 'ok', msg: 'Doctor-performed procedure marked completed & billed.' });
    setTimeout(() => setToast(null), 4000);
  }

  const nextPoolCheck = getRemainingGenderQuota(
    nextMonthQuota,
    gender,
    visitBreakdown.hasTherapistWork
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border animate-card-in flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          {toast.type === 'ok' && <AnimatedCheckmark size={20} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Primary CTA: New Patient Referral / Doctor Procedure */}
      {activeTherapists.length === 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">
              0 Active Therapists Added — Hospital Capacity is 0
            </p>
            <p className="text-[11px] text-amber-900 mt-0.5">
              Admin द्वारा कम से कम 1 सक्रिय Therapist ऐड करने के बाद ही Therapist-performed थेरेपी की क्षमता और बुकिंग सक्रिय होगी। (Doctor-only procedures अभी भी कर सकते हैं।)
            </p>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          if (selectedTherapyIds.length === 0 && hospitalTherapies[0]) {
            setSelectedTherapyIds([hospitalTherapies[0].id]);
          }
          setShowReferSheet(true);
        }}
        className="w-full h-12 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
      >
        <Plus className="w-4 h-4" />
        New Patient Therapy / Doctor Procedure
      </button>

      {/* Doctor Monthly Time-Bucket Quota Card */}
      <div className="ios-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[14px] font-bold text-slate-900">
              {effectiveDoctor.name} • Quota ({formatMonthLabel(currentMonth)})
            </h3>
            <p className="text-[11px] text-slate-500">
              Equal split across {quota.activeDoctorsCount} active doctors • Based on{' '}
              <strong>{quota.workingDaysInMonth} working days</strong>
            </p>
          </div>
          <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-full">
            {quota.doctorProceduresCount} Doc Procs
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            { title: 'Male Quota', pool: quota.malePool },
            { title: 'Female Quota', pool: quota.femalePool },
          ].map((item) => {
            const pct =
              item.pool.perDoctorMinutesQuota > 0
                ? Math.min(
                    100,
                    Math.round(
                      (item.pool.remainingMinutesForDoctor / item.pool.perDoctorMinutesQuota) * 100
                    )
                  )
                : 0;
            const exhausted = item.pool.remainingMinutesForDoctor <= 0;
            return (
              <div
                key={item.title}
                className={`rounded-2xl p-3.5 border ${
                  exhausted
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-slate-50 border-slate-100'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>{item.title}</span>
                  <span className="tabular-nums text-slate-500">
                    {item.pool.activeGenderTherapists} Th • Pool{' '}
                    {formatMinutesAsHours(item.pool.totalMinutesCapacity)}÷{quota.activeDoctorsCount}
                  </span>
                </div>
                <p className="text-[18px] font-extrabold text-slate-900 tabular-nums mt-1">
                  {formatMinutesAsHours(item.pool.remainingMinutesForDoctor)}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    left / {formatMinutesAsHours(item.pool.perDoctorMinutesQuota)}
                  </span>
                </p>
                <div className="h-2.5 rounded-full bg-slate-200/80 mt-2 overflow-hidden p-0.5">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      exhausted
                        ? 'bg-rose-600'
                        : pct < 25
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs: Referred Patients | Doctor Procedures | Fellow Doctors */}
      <div className="grid grid-cols-3 gap-1 bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSubTab('my_cases')}
          className={`py-2 rounded-lg transition-all ${
            subTab === 'my_cases' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          My Referrals ({myReferrals.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('doctor_procs')}
          className={`py-2 rounded-lg transition-all ${
            subTab === 'doctor_procs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Doc Case Log ({doctorProcedureSessions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fellow_docs')}
          className={`py-2 rounded-lg transition-all ${
            subTab === 'fellow_docs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Fellow Doctors
        </button>
      </div>

      {/* Tab 1: My Referred Patients Progress */}
      {subTab === 'my_cases' && (
        <div className="space-y-3">
          {myReferrals.length === 0 ? (
            <div className="ios-card p-6 text-center text-xs text-slate-500">
              No referrals created yet. Tap the button above to refer a patient.
            </div>
          ) : (
            myReferrals.map((ref) => {
              const refTherapies = getReferralTherapies(ref, therapyMap);
              const visitMins = getReferralVisitMinutes(ref, therapyMap, settings);
              const sessions = snapshot.sessions.filter((s) => s.referral_id === ref.id);
              const completed = sessions.filter((s) => s.status === 'completed').length;
              const pct = Math.min(100, Math.round((completed / Math.max(1, ref.total_days)) * 100));
              return (
                <div key={ref.id} className="ios-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-[15px] font-bold text-slate-900">{ref.patient_name}</h4>
                        {ref.registration_no && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 tabular-nums">
                            Reg #{ref.registration_no}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {ref.age}
                          {ref.gender === 'male' ? 'M' : 'F'}
                        </span>
                        {refTherapies.length > 1 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800">
                            Combo ({refTherapies.length})
                          </span>
                        )}
                        {ref.absent_count > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            {ref.absent_count}/3 Absent
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] font-semibold text-teal-800 mt-0.5">
                        {refTherapies.map((t) => `${t.name} (${t.duration_minutes}m)`).join(' + ')}
                        {visitMins > 0 ? ` • ${visitMins}m/day` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        Quota Month: {formatMonthLabel(ref.quota_month)} • Fee: ₹{ref.paid_fee}/₹
                        {ref.total_fee}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full shrink-0 ${
                        ref.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : ref.status === 'dropped_absent'
                            ? 'bg-rose-50 text-rose-700'
                            : ref.status === 'pending_plan'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {ref.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                      <span>Daily Progress</span>
                      <span>
                        {completed} / {ref.total_days} sessions
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-700 ease-out"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                    <span className="text-slate-500 truncate">
                      {!isNoneOil(ref.prescribed_oil)
                        ? `Oil: ${ref.prescribed_oil}`
                        : isNoneItemsList(ref.required_items)
                          ? 'None Required • कोई सामग्री नहीं'
                          : filterRealItems(ref.required_items).length > 0
                            ? `${filterRealItems(ref.required_items).length} items tagged`
                            : 'No oil/items tagged'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSamagriRef(ref);
                        setEditOil(ref.prescribed_oil ?? '');
                        setEditItems(ref.required_items ?? []);
                        setEditInstructions(ref.patient_instructions ?? '');
                      }}
                      className="text-teal-700 font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      Items &amp; Diet
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Doctor-Performed Procedures Case Log */}
      {subTab === 'doctor_procs' && (
        <div className="space-y-3">
          {doctorProcedureSessions.length === 0 ? (
            <div className="ios-card p-6 text-center text-xs text-slate-500">
              No Doctor-Performed procedures logged yet (e.g. Agnikarma, Jaloukavacharana, Kshara Sootra, Vamana, Virechana).
            </div>
          ) : (
            doctorProcedureSessions.map((ses) => {
              const ref = snapshot.referrals.find((r) => r.id === ses.referral_id)!;
              const refTherapies = getReferralTherapies(ref, therapyMap);
              const th =
                refTherapies.find((t) => t.performed_by === 'doctor') ?? refTherapies[0];
              return (
                <div key={ses.id} className="ios-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-[15px] font-bold text-slate-900">
                        {ref.patient_name} ({ref.age}
                        {ref.gender === 'male' ? 'M' : 'F'})
                      </h4>
                      <p className="text-[13px] font-semibold text-teal-800">{th?.name}</p>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {th?.duration_minutes ?? 15} mins
                        </span>
                        <span>{formatDisplayDate(ses.scheduled_date)}</span>
                        <span className="font-bold text-slate-700">₹{ses.daily_fee_amount}</span>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        ses.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {ses.status === 'completed' ? 'Completed' : 'Planned'}
                    </span>
                  </div>
                  {ses.status === 'scheduled' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompletingProcSessionId(ses.id);
                        setProcPayMode('cash');
                        setProcReceipt('');
                      }}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Mark Procedure Completed &amp; Collect ₹{ses.daily_fee_amount}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 3: Fellow Doctors Quota & Patient Summary (Read-Only) */}
      {subTab === 'fellow_docs' && (
        <div className="ios-card divide-y divide-slate-100">
          {activeDoctors.map((doc) => {
            const docRefs = snapshot.referrals.filter(
              (r) => r.hospital_id === hospitalId && r.doctor_id === doc.id && r.quota_month === currentMonth
            );
            const docQ = computeDoctorQuota(
              hospitalId,
              doc.id,
              currentMonth,
              settings,
              snapshot.users,
              snapshot.referrals,
              snapshot.therapies,
              snapshot.holidays
            );
            return (
              <div key={doc.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <p className="text-[14px] font-bold text-slate-900 truncate">
                      {doc.name} {doc.id === effectiveDoctor.id ? '(You)' : ''}
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-teal-800 tabular-nums shrink-0">
                    {docRefs.length} pts
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 tabular-nums pl-10">
                  Used Quota: Male {formatMinutesAsHours(docQ.malePool.usedMinutesByDoctor)}/
                  {formatMinutesAsHours(docQ.malePool.perDoctorMinutesQuota)} • Female{' '}
                  {formatMinutesAsHours(docQ.femalePool.usedMinutesByDoctor)}/
                  {formatMinutesAsHours(docQ.femalePool.perDoctorMinutesQuota)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* New Patient Referral / Procedure Sheet */}
      <SheetModal
        open={showReferSheet}
        onClose={() => setShowReferSheet(false)}
        title="Plan Patient Therapy"
        subtitle="Select from 95 Master AYUSH Therapies & Procedures"
      >
        <form onSubmit={handleSubmitReferral} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Reg No. • पंजीकरण
              </label>
              <input
                type="text"
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                placeholder="OPD-101"
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Patient Name *
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Full Name"
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Age *</label>
              <input
                type="number"
                min={1}
                max={120}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Gender Pool *
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`h-11 rounded-xl text-xs font-bold capitalize border ${
                      gender === g
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <PatientMobileField
              value={patientMobile}
              onChange={setPatientMobile}
              onAutoFillPatient={(info) => {
                setPatientName(info.patient_name);
                setAge(String(info.age));
                setGender(info.gender);
                if (info.registration_no) setRegistrationNo(info.registration_no);
              }}
            />
          </div>

          {/* Multi-Therapy Combo Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Select Therapies / Combo ({hospitalTherapies.length} items) *
            </label>
            {selectedTherapies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedTherapies.map((st) => (
                  <span
                    key={st.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-bold text-teal-900"
                  >
                    {st.name} ({st.duration_minutes}m)
                    {selectedTherapies.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleToggleTherapy(st)}
                        className="ml-0.5 text-rose-600 hover:text-rose-800"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={therapySearch}
                onChange={(e) => setTherapySearch(e.target.value)}
                placeholder="Search & tap multiple therapies (e.g. Abhyanga + Nasya)..."
                className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredTherapies.map((t) => {
                const selected = selectedTherapies.some((x) => x.id === t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleToggleTherapy(t)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      selected ? 'bg-teal-50 text-teal-950 font-bold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] shrink-0 ${
                          selected
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected ? '✓' : ''}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate">
                          {t.sr_no}. {t.name}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {formatTherapyCategoryLabel(t.category)} •{' '}
                          {formatPerformedByLabel(t.performed_by)} • {t.duration_minutes} mins
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-slate-800 tabular-nums shrink-0">
                      ₹{t.rate}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {primaryTherapy && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-xs">
              <div className="rounded-xl bg-teal-700 text-white px-3 py-2 text-[11px] font-bold flex flex-wrap items-center justify-between gap-1 tabular-nums">
                {visitBreakdown.hasTherapistWork ? (
                  <span>
                    Daily Time: {visitBreakdown.dailyVisitMinutes}m (incl.{' '}
                    {visitBreakdown.transitionMinutes}m gap) | Total Course:{' '}
                    {formatMinutesAsHours(totalCourseMinutes)}
                  </span>
                ) : (
                  <span>Doctor Procedure • 0 Therapist Mins</span>
                )}
                <span>Total Fee: ₹{totalCourseFee}</span>
              </div>

              {!visitBreakdown.hasTherapistWork ? (
                <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                  <Stethoscope className="w-3.5 h-3.5" />
                  Doctor-Performed Procedure: Logged directly in your case log (zero therapist minutes consumed).
                </p>
              ) : isCurrentMonthExhausted ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 space-y-1">
                  <p className="font-extrabold flex items-center gap-1 text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Current Month Quota Exhausted (कोटा पूर्ण)
                  </p>
                  <p>
                    Remaining {gender} time quota this month:{' '}
                    <strong>{formatMinutesAsHours(currentPool?.remainingMinutesForDoctor ?? 0)}</strong>{' '}
                    (needs {formatMinutesAsHours(totalCourseMinutes)}). Automatically offering earliest
                    available date in <strong>{formatMonthLabel(nextMonth)}</strong> (
                    {earliestNextMonthDate ? formatDisplayDate(earliestNextMonthDate) : nextMonth},{' '}
                    {formatMinutesAsHours(nextPoolCheck?.remainingMinutesForDoctor ?? 0)} left).
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-teal-800 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Available Quota:{' '}
                    {formatMinutesAsHours(currentPool?.remainingMinutesForDoctor ?? 0)} left in{' '}
                    {formatMonthLabel(currentMonth)}.
                  </p>
                  {selectedTherapies.some((t) => t.performed_by === 'doctor_supervision') && (
                    <p className="text-[11px] font-semibold text-indigo-800 flex items-center gap-1">
                      <Stethoscope className="w-3.5 h-3.5" />
                      Includes procedure under Doctor Supervision • डॉक्टर की देखरेख में
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-600">
                Total Days / Sittings
              </label>
              <div className="flex gap-1">
                {['1', '3', '5', '7', '14', '21'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTotalDays(d)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums tap-spring ${
                      totalDays === d
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                min={1}
                max={30}
                required
                value={totalDays}
                onChange={(e) => setTotalDays(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
              />
              <input
                type="date"
                value={
                  isCurrentMonthExhausted && earliestNextMonthDate
                    ? earliestNextMonthDate
                    : startDate
                }
                onChange={(e) => setStartDate(e.target.value)}
                disabled={isCurrentMonthExhausted}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
          </div>

          {visitBreakdown.hasTherapistWork && (
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Auto-Block Consecutive Working Dates
                </p>
                <p className="text-[11px] text-slate-500">
                  Skips Sundays &amp; Holidays automatically (or leave unchecked for Therapist Queue)
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoSchedule}
                onChange={(e) => setAutoSchedule(e.target.checked)}
                className="w-5 h-5 accent-teal-700"
              />
            </label>
          )}

          {primaryTherapy && (
            <SamagriFields
              therapyName={primaryTherapy.name}
              therapy={primaryTherapy}
              prescribedOil={prescribedOil}
              onChangeOil={setPrescribedOil}
              requiredItems={requiredItems}
              onChangeItems={setRequiredItems}
              instructions={patientInstructions}
              onChangeInstructions={setPatientInstructions}
            />
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Diagnosis / Clinical Note (Select or Optional)
            </label>
            <select
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              <option value="">-- Select Diagnosis (Optional) --</option>
              <option value="Sandhivata / Joint Pain">Sandhivata / Joint Pain</option>
              <option value="Gridhrasi / Sciatica">Gridhrasi / Sciatica</option>
              <option value="Katisoola / Low Back Pain">Katisoola / Low Back Pain</option>
              <option value="Manyastambha / Cervical">Manyastambha / Cervical</option>
              <option value="Anidra / Stress & Migraine">Anidra / Stress &amp; Migraine</option>
              <option value="Pakshaghata / Neurological">Pakshaghata / Neurological</option>
              <option value="Skin / Kushtha">Skin / Kushtha</option>
              <option value="Post-OP / Wound Care">Post-OP / Wound Care</option>
            </select>
          </div>

          {formError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || selectedTherapies.length === 0 || patientMobile.length !== 10}
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm"
          >
            {submitting ? 'Saving...' : 'Confirm Referral & Reserve Quota'}
          </button>
        </form>
      </SheetModal>

      {/* Complete Doctor Procedure Sheet */}
      <SheetModal
        open={Boolean(completingProcSessionId)}
        onClose={() => setCompletingProcSessionId(null)}
        title="Complete Doctor Procedure"
      >
        <form onSubmit={handleCompleteDoctorProc} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['cash', 'upi', 'receipt'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setProcPayMode(m)}
                className={`h-10 rounded-xl text-xs font-bold uppercase border ${
                  procPayMode === m
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={procReceipt}
            onChange={(e) => setProcReceipt(e.target.value)}
            placeholder="OPD Receipt / Ref No."
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          />
          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-1.5"
          >
            <IndianRupee className="w-4 h-4" />
            Mark Procedure Completed
          </button>
        </form>
      </SheetModal>

      {/* Edit Prescribed Oil, Items & Diet Sheet */}
      <SheetModal
        open={Boolean(editingSamagriRef)}
        onClose={() => setEditingSamagriRef(null)}
        title="Update Patient Items, Oil & Diet"
        subtitle={editingSamagriRef?.patient_name}
      >
        {editingSamagriRef && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateReferralSamagri(editingSamagriRef.id, {
                prescribed_oil: editOil,
                required_items: editItems,
                patient_instructions: editInstructions,
              });
              await onRefresh();
              setEditingSamagriRef(null);
              setToast({ type: 'ok', msg: 'Updated items, oil & patient diet note.' });
              setTimeout(() => setToast(null), 4000);
            }}
            className="space-y-4"
          >
            <SamagriFields
              therapyName={therapyMap.get(editingSamagriRef.therapy_id)?.name ?? ''}
              therapy={therapyMap.get(editingSamagriRef.therapy_id)}
              prescribedOil={editOil}
              onChangeOil={setEditOil}
              requiredItems={editItems}
              onChangeItems={setEditItems}
              instructions={editInstructions}
              onChangeInstructions={setEditInstructions}
            />
            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-teal-700 text-white font-bold text-sm"
            >
              Save Items &amp; Diet Note
            </button>
          </form>
        )}
      </SheetModal>

      {/* 1-Tap WhatsApp Dispatch to Patient */}
      <WhatsAppDispatchSheet payload={waDispatch} onClose={() => setWaDispatch(null)} />
    </div>
  );
}
