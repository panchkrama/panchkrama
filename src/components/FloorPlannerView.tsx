'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  Pencil,
  Phone,
  Search,
  XCircle,
} from 'lucide-react';
import {
  computeConsecutiveWorkingDates,
  formatDisplayDate,
  getTodayISO,
} from '@/lib/engine';
import {
  adminEditPastSession,
  closeReferralCourse,
  markSessionAbsent,
  markSessionCompleted,
  planReferralSlots,
  recordSessionOrReferralPayment,
} from '@/lib/store';
import {
  PanchkramDataSnapshot,
  PatientReferral,
  PaymentMode,
  TherapySession,
  User,
} from '@/lib/types';
import { SheetModal } from './ui/SheetModal';

interface FloorPlannerViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string;
  onRefresh: () => Promise<void>;
}

type FloorFilter = 'today' | 'pending_plan' | 'all_active' | 'dropped';

export function FloorPlannerView({
  user,
  snapshot,
  hospitalId,
  onRefresh,
}: FloorPlannerViewProps) {
  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [filter, setFilter] = useState<FloorFilter>('today');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>(
    user.role === 'therapist' && (user.gender === 'male' || user.gender === 'female')
      ? user.gender
      : 'all'
  );
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Plan Consecutive Dates Sheet
  const [planningRef, setPlanningRef] = useState<PatientReferral | null>(null);
  const [planStartDate, setPlanStartDate] = useState(today);
  const [planSlotTime, setPlanSlotTime] = useState('09:30 AM');

  // Payment / Complete Sheet
  const [payingTarget, setPayingTarget] = useState<{
    session?: TherapySession;
    referral: PatientReferral;
    mode: 'complete_and_pay' | 'pay_only';
  } | null>(null);
  const [payMode, setPayMode] = useState<PaymentMode>('cash');
  const [payReceipt, setPayReceipt] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [collectFeeOnComplete, setCollectFeeOnComplete] = useState(true);

  // Admin Edit Session Sheet
  const [editingSession, setEditingSession] = useState<{
    session: TherapySession;
    referral: PatientReferral;
  } | null>(null);
  const [editStatus, setEditStatus] = useState<TherapySession['status']>('completed');
  const [editDate, setEditDate] = useState('');
  const [editPaid, setEditPaid] = useState(false);
  const [editPayMode, setEditPayMode] = useState<PaymentMode>('cash');
  const [editReceipt, setEditReceipt] = useState('');
  const [editReason, setEditReason] = useState('');

  const therapyMap = useMemo(
    () => new Map(snapshot.therapies.map((t) => [t.id, t])),
    [snapshot.therapies]
  );
  const refMap = useMemo(
    () => new Map(snapshot.referrals.map((r) => [r.id, r])),
    [snapshot.referrals]
  );
  const userMap = useMemo(
    () => new Map(snapshot.users.map((u) => [u.id, u])),
    [snapshot.users]
  );
  const settings = snapshot.settings.find((s) => s.hospital_id === hospitalId);

  const isReadOnly = user.role === 'incharge' || user.role === 'district_officer';

  const hospitalReferrals = useMemo(
    () => snapshot.referrals.filter((r) => r.hospital_id === hospitalId),
    [snapshot.referrals, hospitalId]
  );

  const pendingPlanRefs = useMemo(
    () =>
      hospitalReferrals.filter((r) => {
        if (r.status !== 'pending_plan') return false;
        if (genderFilter !== 'all' && r.gender !== genderFilter) return false;
        const th = therapyMap.get(r.therapy_id);
        if (th?.performed_by === 'doctor') return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            r.patient_name.toLowerCase().includes(q) ||
            (th?.name.toLowerCase().includes(q) ?? false)
          );
        }
        return true;
      }),
    [hospitalReferrals, genderFilter, therapyMap, search]
  );

  const droppedRefs = useMemo(
    () => hospitalReferrals.filter((r) => r.status === 'dropped_absent'),
    [hospitalReferrals]
  );

  const visibleSessions = useMemo(() => {
    return snapshot.sessions
      .filter((s) => {
        if (s.hospital_id !== hospitalId) return false;
        const ref = refMap.get(s.referral_id);
        if (!ref) return false;
        const th = therapyMap.get(ref.therapy_id);
        if (!th) return false;
        // Therapists primarily operate therapist-administered sessions
        if (user.role === 'therapist' && th.performed_by === 'doctor') return false;
        if (genderFilter !== 'all' && ref.gender !== genderFilter) return false;

        if (filter === 'today') {
          if (s.scheduled_date !== selectedDate) return false;
          if (s.status === 'cancelled') return false;
        } else if (filter === 'all_active') {
          if (s.status === 'cancelled') return false;
        }

        if (search.trim()) {
          const q = search.toLowerCase();
          if (
            !ref.patient_name.toLowerCase().includes(q) &&
            !th.name.toLowerCase().includes(q) &&
            !ref.patient_mobile.includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date) || a.day_number - b.day_number);
  }, [
    snapshot.sessions,
    hospitalId,
    refMap,
    therapyMap,
    user.role,
    genderFilter,
    filter,
    selectedDate,
    search,
  ]);

  // Live consecutive dates preview for planning sheet
  const planPreview = useMemo(() => {
    if (!planningRef) return null;
    const th = therapyMap.get(planningRef.therapy_id);
    if (!th) return null;
    const completedCount = snapshot.sessions.filter(
      (s) => s.referral_id === planningRef.id && s.status === 'completed'
    ).length;
    const remainingDays = Math.max(1, planningRef.total_days - completedCount);

    return computeConsecutiveWorkingDates({
      startDateISO: planStartDate,
      totalDays: remainingDays,
      hospitalId,
      gender: planningRef.gender,
      category: th.category,
      performedBy: th.performed_by,
      holidays: snapshot.holidays,
      settings,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
  }, [planningRef, planStartDate, hospitalId, snapshot, settings, therapyMap]);

  function showToast(type: 'ok' | 'warn', msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4500);
  }

  async function handleConfirmPlanDates() {
    if (!planningRef) return;
    setBusyId(planningRef.id);
    try {
      const res = await planReferralSlots(planningRef.id, planStartDate, planSlotTime);
      await onRefresh();
      setPlanningRef(null);
      showToast('ok', `Blocked ${res.dates.length} consecutive working slots for ${planningRef.patient_name}.`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to block dates');
    } finally {
      setBusyId(null);
    }
  }

  function openCompleteSheet(session: TherapySession, referral: PatientReferral) {
    setPayingTarget({ session, referral, mode: 'complete_and_pay' });
    setCollectFeeOnComplete(!session.is_fee_paid && session.daily_fee_amount > 0);
    setPayMode('cash');
    setPayReceipt('');
    setPayAmount(String(session.daily_fee_amount));
  }

  function openPaySheet(referral: PatientReferral, session?: TherapySession) {
    const balance = Math.max(0, referral.total_fee - referral.paid_fee);
    setPayingTarget({ session, referral, mode: 'pay_only' });
    setPayMode('cash');
    setPayReceipt('');
    setPayAmount(String(session ? Math.min(balance, session.daily_fee_amount) : balance));
  }

  async function handleSubmitPayOrComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!payingTarget) return;
    setBusyId(payingTarget.session?.id ?? payingTarget.referral.id);
    try {
      if (payingTarget.mode === 'complete_and_pay' && payingTarget.session) {
        await markSessionCompleted(payingTarget.session.id, user.id, {
          collectFee: collectFeeOnComplete,
          paymentMode: payMode,
          receiptNo: payReceipt,
        });
        showToast('ok', `Marked Day ${payingTarget.session.day_number} Completed.`);
      } else {
        const amt = Number(payAmount) || 0;
        if (amt <= 0) throw new Error('Enter a valid amount > ₹0');
        await recordSessionOrReferralPayment({
          referralId: payingTarget.referral.id,
          sessionId: payingTarget.session?.id,
          amount: amt,
          paymentMode: payMode,
          receiptNo: payReceipt,
        });
        showToast('ok', `Recorded ₹${amt} (${payMode.toUpperCase()}).`);
      }
      await onRefresh();
      setPayingTarget(null);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAbsent(session: TherapySession, referral: PatientReferral) {
    setBusyId(session.id);
    try {
      const res = await markSessionAbsent(session.id, user.id);
      await onRefresh();
      if (res.dropped) {
        showToast(
          'warn',
          `${referral.patient_name}: 3/3 Absences reached! All remaining slots auto-cancelled.`
        );
      } else {
        showToast(
          'warn',
          `${referral.patient_name}: Strike ${res.newAbsentCount}/3. Missed day shifted to ${formatDisplayDate(res.rescheduledTo!)}.`
        );
      }
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to mark absent');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCloseCourse(referral: PatientReferral) {
    setBusyId(referral.id);
    try {
      await closeReferralCourse(referral.id);
      await onRefresh();
      showToast('ok', `${referral.patient_name} course closed & cleared (Balance ₹0).`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Cannot close course');
    } finally {
      setBusyId(null);
    }
  }

  function openAdminEdit(session: TherapySession, referral: PatientReferral) {
    setEditingSession({ session, referral });
    setEditStatus(session.status);
    setEditDate(session.scheduled_date);
    setEditPaid(session.is_fee_paid);
    setEditPayMode(session.payment_mode === 'none' ? 'cash' : session.payment_mode);
    setEditReceipt(session.receipt_no ?? '');
    setEditReason('');
  }

  async function handleSaveAdminEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSession) return;
    setBusyId(editingSession.session.id);
    try {
      await adminEditPastSession({
        sessionId: editingSession.session.id,
        status: editStatus,
        scheduled_date: editDate,
        is_fee_paid: editPaid,
        payment_mode: editPaid ? editPayMode : 'none',
        receipt_no: editReceipt,
        remarks: `Edited by Admin (${user.name})`,
        actor: user,
        reason: editReason,
      });
      await onRefresh();
      setEditingSession(null);
      showToast('ok', 'Past entry updated and logged to Audit Trail.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Top Controls: Search + Gender Filter + Segmented Tabs */}
      <div className="ios-card p-3.5 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, therapy, mobile..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-100/80 text-[13px] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25"
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as 'all' | 'male' | 'female')}
            className="h-10 px-2.5 rounded-xl bg-slate-100/80 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Pool</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </div>

        {/* iOS Segmented Filter Bar */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
          {(
            [
              { id: 'today', label: 'Daily' },
              { id: 'pending_plan', label: `Plan (${pendingPlanRefs.length})` },
              { id: 'all_active', label: 'All Log' },
              { id: 'dropped', label: `Drops (${droppedRefs.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`py-1.5 rounded-lg transition-all ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filter === 'today' && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-teal-700" />
              <span>Schedule Date:</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  selectedDate === today
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                Today
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      {/* Pending Plan Queue (shows at top in Daily if items exist, or in Plan tab) */}
      {(filter === 'pending_plan' || (filter === 'today' && pendingPlanRefs.length > 0)) && (
        <div className="space-y-2.5">
          <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Awaiting Consecutive Date Blocking ({pendingPlanRefs.length})
          </p>
          {pendingPlanRefs.map((ref) => {
            const th = therapyMap.get(ref.therapy_id);
            const doc = userMap.get(ref.doctor_id);
            return (
              <div key={ref.id} className="ios-card p-4 border-l-4 border-l-amber-500 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-[15px] font-bold text-slate-900 truncate">
                        {ref.patient_name}
                      </h4>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {ref.age}
                        {ref.gender === 'male' ? 'M' : 'F'}
                      </span>
                    </div>
                    <p className="text-[13px] font-semibold text-teal-800 mt-0.5">
                      {th?.name} • {th?.duration_minutes} mins
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Ref: {doc?.name} • {ref.total_days} Days • ₹{ref.total_fee} Total
                    </p>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-full bg-amber-50 text-amber-800 shrink-0">
                    Needs Plan
                  </span>
                </div>

                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlanningRef(ref);
                      setPlanStartDate(today);
                    }}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    Block {ref.total_days} Consecutive Working Dates
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Dropped (3 Absences) Tab */}
      {filter === 'dropped' && (
        <div className="space-y-3">
          {droppedRefs.length === 0 ? (
            <div className="ios-card p-6 text-center text-xs text-slate-500">
              No patients dropped under the 3-Absence rule.
            </div>
          ) : (
            droppedRefs.map((ref) => {
              const th = therapyMap.get(ref.therapy_id);
              return (
                <div key={ref.id} className="ios-card p-4 border-l-4 border-l-rose-600 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-[15px] font-bold text-slate-900">
                        {ref.patient_name}{' '}
                        <span className="text-xs font-semibold text-slate-500">
                          ({ref.age}
                          {ref.gender === 'male' ? 'M' : 'F'})
                        </span>
                      </h4>
                      <p className="text-[13px] font-medium text-slate-700">{th?.name}</p>
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-800">
                      Dropped (3 Absences) - Needs Re-planning
                    </span>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlanningRef(ref);
                        setPlanStartDate(today);
                      }}
                      className="w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                    >
                      Re-plan Remaining Slots
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Stacked Mobile Patient Session Cards (Zero Horizontal Scroll Tables) */}
      {(filter === 'today' || filter === 'all_active') && (
        <div className="space-y-3">
          <div className="px-1 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {filter === 'today'
                ? `Floor Schedule • ${formatDisplayDate(selectedDate)}`
                : 'All Therapy Sessions'}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {visibleSessions.length} sessions
            </span>
          </div>

          {visibleSessions.length === 0 ? (
            <div className="ios-card p-8 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-700">No sessions scheduled</p>
              <p className="text-xs text-slate-500">
                Sundays &amp; Gazetted Holidays are automatically skipped.
              </p>
            </div>
          ) : (
            visibleSessions.map((ses) => {
              const ref = refMap.get(ses.referral_id)!;
              const th = therapyMap.get(ref.therapy_id)!;
              const perfUser = ses.performed_by_user_id
                ? userMap.get(ses.performed_by_user_id)
                : null;
              const balance = Math.max(0, ref.total_fee - ref.paid_fee);
              const isBusy = busyId === ses.id || busyId === ref.id;

              return (
                <div key={ses.id} className="ios-card p-4 space-y-3">
                  {/* Top Row: Patient + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-[16px] font-bold text-slate-900 leading-snug">
                          {ref.patient_name}
                        </h4>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {ref.age}
                          {ref.gender === 'male' ? 'M' : 'F'}
                        </span>
                        {ref.absent_count > 0 && ref.absent_count < 3 && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            {ref.absent_count}/3 Absent
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] font-semibold text-teal-800 mt-0.5">
                        {th.name}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Clock className="w-3.5 h-3.5 text-teal-700" />
                          {ses.slot_time ? `${ses.slot_time} • ` : ''}
                          {th.duration_minutes} mins
                        </span>
                        <span>
                          Day {ses.day_number}/{ref.total_days}
                        </span>
                        <span>{formatDisplayDate(ses.scheduled_date)}</span>
                        {ref.patient_mobile && (
                          <a
                            href={`tel:${ref.patient_mobile}`}
                            className="inline-flex items-center gap-1 text-teal-700 font-medium"
                          >
                            <Phone className="w-3 h-3" />
                            {ref.patient_mobile}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                          ses.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : ses.status === 'absent'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {ses.status === 'completed'
                          ? 'Completed'
                          : ses.status === 'absent'
                            ? 'Absent'
                            : 'Scheduled'}
                      </span>

                      {user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => openAdminEdit(ses, ref)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fee Strip */}
                  <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 tabular-nums">
                      <IndianRupee className="w-3.5 h-3.5 text-slate-500" />
                      <span className="font-bold text-slate-800">
                        {ses.daily_fee_amount === 0 ? '₹0 (Exempt)' : `₹${ses.daily_fee_amount}/day`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ses.is_fee_paid
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {ses.is_fee_paid
                          ? `Paid (${ses.payment_mode.toUpperCase()})`
                          : 'Fee Pending'}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      Course Bal: ₹{balance}
                    </span>
                  </div>

                  {perfUser && ses.status === 'completed' && (
                    <p className="text-[11px] text-slate-500">
                      Performed by <span className="font-semibold text-slate-700">{perfUser.name}</span>
                      {ses.receipt_no ? ` • Rcpt #${ses.receipt_no}` : ''}
                    </p>
                  )}

                  {/* Thumb-Zone Action Buttons */}
                  {!isReadOnly && ses.status === 'scheduled' && (
                    <div className="grid grid-cols-3 gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openCompleteSheet(ses, ref)}
                        className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Done
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAbsent(ses, ref)}
                        className="h-11 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        Absent
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || balance <= 0}
                        onClick={() => openPaySheet(ref, ses)}
                        className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1 transition-colors"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        {balance <= 0 ? 'Cleared' : 'Pay'}
                      </button>
                    </div>
                  )}

                  {/* Course Close Lock / Button when all days done but unpaid */}
                  {!isReadOnly &&
                    ref.status === 'active' &&
                    ses.day_number === ref.total_days &&
                    ses.status === 'completed' && (
                      <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-100">
                        {balance > 0 ? (
                          <>
                            <span className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                              <Lock className="w-3.5 h-3.5" />
                              ₹{balance} due before closing course
                            </span>
                            <button
                              type="button"
                              onClick={() => openPaySheet(ref)}
                              className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold"
                            >
                              Collect ₹{balance}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCloseCourse(ref)}
                            className="w-full h-10 rounded-xl bg-teal-700 text-white text-xs font-bold"
                          >
                            Close &amp; Clear Course (Balance ₹0)
                          </button>
                        )}
                      </div>
                    )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Plan Consecutive Working Dates Sheet */}
      <SheetModal
        open={Boolean(planningRef)}
        onClose={() => setPlanningRef(null)}
        title="Plan Consecutive Working Dates"
        subtitle={
          planningRef
            ? `${planningRef.patient_name} • ${therapyMap.get(planningRef.therapy_id)?.name}`
            : ''
        }
      >
        {planningRef && planPreview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Start Date • प्रारंभ तिथि
                </label>
                <input
                  type="date"
                  value={planStartDate}
                  onChange={(e) => setPlanStartDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Slot Time • समय
                </label>
                <input
                  type="text"
                  value={planSlotTime}
                  onChange={(e) => setPlanSlotTime(e.target.value)}
                  placeholder="09:30 AM"
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Blocked Working Dates ({planPreview.dates.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {planPreview.dates.map((d, i) => (
                  <span
                    key={d}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 tabular-nums"
                  >
                    D{i + 1}: {formatDisplayDate(d)}
                  </span>
                ))}
              </div>
              {planPreview.skippedNotes.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 text-[11px] text-amber-800 space-y-0.5">
                  <p className="font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Auto-Skipped Dates:
                  </p>
                  {planPreview.skippedNotes.map((n) => (
                    <p key={n}>• {n}</p>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busyId === planningRef.id || planPreview.dates.length === 0}
              onClick={handleConfirmPlanDates}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              Confirm &amp; Lock {planPreview.dates.length} Slots
            </button>
          </div>
        )}
      </SheetModal>

      {/* Complete Session / Record Payment Sheet */}
      <SheetModal
        open={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        title={
          payingTarget?.mode === 'complete_and_pay'
            ? `Complete Day ${payingTarget.session?.day_number}`
            : 'Record Fee Payment'
        }
        subtitle={payingTarget?.referral.patient_name}
      >
        {payingTarget && (
          <form onSubmit={handleSubmitPayOrComplete} className="space-y-4">
            {payingTarget.mode === 'complete_and_pay' &&
              (payingTarget.session?.daily_fee_amount ?? 0) > 0 &&
              !payingTarget.session?.is_fee_paid && (
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-bold text-emerald-950">
                      Collect Today&apos;s Fee: ₹{payingTarget.session?.daily_fee_amount}
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Fixed Master Rate • Check to mark paid now
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={collectFeeOnComplete}
                    onChange={(e) => setCollectFeeOnComplete(e.target.checked)}
                    className="w-5 h-5 accent-emerald-700"
                  />
                </label>
              )}

            {payingTarget.mode === 'pay_only' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Amount (₹) • Max Balance ₹
                  {Math.max(0, payingTarget.referral.total_fee - payingTarget.referral.paid_fee)}
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, payingTarget.referral.total_fee - payingTarget.referral.paid_fee)}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base font-bold tabular-nums"
                />
              </div>
            )}

            {(payingTarget.mode === 'pay_only' || collectFeeOnComplete) && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Payment Mode
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['cash', 'upi', 'receipt'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPayMode(m)}
                        className={`h-10 rounded-xl text-xs font-bold uppercase border ${
                          payMode === m
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Receipt / UPI Ref No. (Optional)
                  </label>
                  <input
                    type="text"
                    value={payReceipt}
                    onChange={(e) => setPayReceipt(e.target.value)}
                    placeholder="e.g. HDW-504"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
            >
              {payingTarget.mode === 'complete_and_pay'
                ? 'Confirm Session Completed'
                : 'Save Fee Payment'}
            </button>
          </form>
        )}
      </SheetModal>

      {/* Admin Past Entry Edit Sheet (with Audit Log) */}
      <SheetModal
        open={Boolean(editingSession)}
        onClose={() => setEditingSession(null)}
        title="Admin Edit Entry (Audit Logged)"
        subtitle={editingSession?.referral.patient_name}
      >
        {editingSession && (
          <form onSubmit={handleSaveAdminEdit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TherapySession['status'])}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="absent">Absent</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-xs font-bold text-slate-800">
                Fee Paid (₹{editingSession.session.daily_fee_amount})
              </span>
              <input
                type="checkbox"
                checked={editPaid}
                onChange={(e) => setEditPaid(e.target.checked)}
                className="w-5 h-5 accent-teal-700"
              />
            </label>

            {editPaid && (
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={editPayMode}
                  onChange={(e) => setEditPayMode(e.target.value as PaymentMode)}
                  className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="receipt">Receipt</option>
                </select>
                <input
                  type="text"
                  value={editReceipt}
                  onChange={(e) => setEditReceipt(e.target.value)}
                  placeholder="Receipt No."
                  className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Audit Reason *
              </label>
              <input
                type="text"
                required
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for correcting this entry"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-slate-900 text-white font-bold text-sm"
            >
              Save Correction &amp; Write Audit Log
            </button>
          </form>
        )}
      </SheetModal>
    </div>
  );
}
