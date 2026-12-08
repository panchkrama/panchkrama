'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  MessageCircle,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  computeAvailableStartSlots,
  computeConsecutiveWorkingDates,
  computeDoctorQuota,
  computeHospitalDailyWorkload,
  computeUpcomingDaysSpace,
  findCompanionSlot,
  formatDisplayDate,
  formatMinutesAsHours,
  formatMonthLabel,
  formatSlotRangeDisplay,
  formatTime12h,
  getBookedTimingsForDate,
  getHospitalHoursForMonth,
  getMonthKey,
  getRemainingPoolQuota,
  getTodayISO,
} from '@/lib/engine';
import {
  filterRealItems,
  getTherapyBlueprint,
  isNoneItemsList,
  isNoneOil,
} from '@/lib/panchakarma-items';
import {
  adminEditPastSession,
  closeReferralCourse,
  createReferral,
  deletePatientReferral,
  markSessionAbsent,
  markSessionCompleted,
  planReferralSlots,
  recordSessionOrReferralPayment,
  sendChatMessage,
  updateReferralSamagri,
} from '@/lib/store';
import {
  formatPerformedByLabel,
  Gender,
  PanchkramDataSnapshot,
  PatientReferral,
  PaymentMode,
  RequiredItem,
  TherapyMaster,
  TherapySession,
  User,
} from '@/lib/types';
import {
  buildDoctorNotificationMessage,
  WhatsAppDispatchPayload,
} from '@/lib/whatsapp';
import { SamagriFields } from './SamagriEditorSheet';
import { WhatsAppDispatchSheet } from './WhatsAppDispatchSheet';
import { AnimatedCheckmark } from './ui/AnimatedCheckmark';
import { PatientMobileField } from './ui/PatientMobileField';
import { SheetModal } from './ui/SheetModal';

interface FloorPlannerViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string;
  onRefresh: () => Promise<void>;
}

type FloorFilter = 'today' | 'pending_plan' | 'all_active' | 'dropped' | 'peers';

export function FloorPlannerView({
  user,
  snapshot,
  hospitalId,
  onRefresh,
}: FloorPlannerViewProps) {
  const today = getTodayISO();
  const currentMonth = getMonthKey(today);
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
  const [planSlotTime, setPlanSlotTime] = useState('');

  // Therapist Add Therapy Search Sheet + Direct Registration/Schedule Sheet
  const [addTherapyOpen, setAddTherapyOpen] = useState(false);
  const [addTherapySearch, setAddTherapySearch] = useState('');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regModalMode, setRegModalMode] = useState<'patient' | 'therapy'>('patient');
  const [regMarkDay1Done, setRegMarkDay1Done] = useState(false);
  const [regDay1PayMode, setRegDay1PayMode] = useState<PaymentMode>('cash');
  const [regNo, setRegNo] = useState('');
  const [regName, setRegName] = useState('');
  const [regAge, setRegAge] = useState('40');
  const [regGender, setRegGender] = useState<Gender>(
    user.gender === 'female' ? 'female' : 'male'
  );
  const [regMobile, setRegMobile] = useState('');
  const [regDoctorId, setRegDoctorId] = useState('');
  const [regTherapySearch, setRegTherapySearch] = useState('');
  const [regTherapyId, setRegTherapyId] = useState('');
  const [regAddSecond, setRegAddSecond] = useState(false);
  const [regTherapy2Search, setRegTherapy2Search] = useState('');
  const [regTherapy2Id, setRegTherapy2Id] = useState('');
  const [regDays, setRegDays] = useState('7');
  const [regStartDate, setRegStartDate] = useState(today);
  const [regSlotTime, setRegSlotTime] = useState('');
  const [regOil, setRegOil] = useState('');
  const [regItems, setRegItems] = useState<RequiredItem[]>([]);
  const [regInstructions, setRegInstructions] = useState('');
  const [regError, setRegError] = useState('');

  // Edit Samagri/Diet Sheet for an existing session's referral
  const [editingSamagriRef, setEditingSamagriRef] = useState<PatientReferral | null>(null);
  const [editOil, setEditOil] = useState('');
  const [editItems, setEditItems] = useState<RequiredItem[]>([]);
  const [editInstructions, setEditInstructions] = useState('');
  const [waDispatch, setWaDispatch] = useState<WhatsAppDispatchPayload | null>(null);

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

  // Double-Check Delete Referral Sheet
  const [deleteRefTarget, setDeleteRefTarget] = useState<{
    referral: PatientReferral;
    therapyName: string;
    completedSessionsCount: number;
    totalSessionsCount: number;
    paidAmount: number;
  } | null>(null);
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false);
  const [deleteRefBusy, setDeleteRefBusy] = useState(false);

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
  const canRegisterPatients =
    user.role === 'therapist' ||
    user.role === 'nodal' ||
    (user.role !== 'admin' && Boolean(user.can_register_patients));

  const activeDoctors = useMemo(
    () =>
      snapshot.users.filter(
        (u) => u.hospital_id === hospitalId && u.role === 'doctor' && u.is_active
      ),
    [snapshot.users, hospitalId]
  );

  const activeTherapists = useMemo(
    () =>
      snapshot.users.filter(
        (u) => u.hospital_id === hospitalId && u.role === 'therapist' && u.is_active
      ),
    [snapshot.users, hospitalId]
  );
  const hasActiveTherapist = activeTherapists.length > 0;

  const therapistTherapies = useMemo(
    () =>
      snapshot.therapies
        .filter((t) => t.hospital_id === hospitalId && t.is_active && t.performed_by !== 'doctor')
        .sort((a, b) => a.sr_no - b.sr_no),
    [snapshot.therapies, hospitalId]
  );

  const filteredRegTherapies = useMemo(() => {
    const q = regTherapySearch.trim().toLowerCase();
    if (!q) return therapistTherapies;
    return therapistTherapies.filter(
      (t) => t.name.toLowerCase().includes(q) || String(t.sr_no) === q
    );
  }, [therapistTherapies, regTherapySearch]);

  const selectedRegTherapy = useMemo(
    () => therapistTherapies.find((t) => t.id === regTherapyId) ?? therapistTherapies[0],
    [therapistTherapies, regTherapyId]
  );

  const filteredRegTherapies2 = useMemo(() => {
    const q = regTherapy2Search.trim().toLowerCase();
    if (!q) return therapistTherapies;
    return therapistTherapies.filter(
      (t) => t.name.toLowerCase().includes(q) || String(t.sr_no) === q
    );
  }, [therapistTherapies, regTherapy2Search]);

  const selectedRegTherapy2 = useMemo(
    () => (regTherapy2Id ? therapistTherapies.find((t) => t.id === regTherapy2Id) : undefined),
    [therapistTherapies, regTherapy2Id]
  );

  const dailyWorkload = useMemo(
    () =>
      computeHospitalDailyWorkload({
        dateISO: selectedDate,
        hospitalId,
        settings,
        users: snapshot.users,
        sessions: snapshot.sessions,
        referrals: snapshot.referrals,
        therapies: snapshot.therapies,
      }),
    [selectedDate, hospitalId, settings, snapshot]
  );

  const hospitalReferrals = useMemo(
    () => snapshot.referrals.filter((r) => r.hospital_id === hospitalId),
    [snapshot.referrals, hospitalId]
  );

  // Search results inside "Add Therapy" modal (by mobile, name, or serial / OPD Reg No.)
  const addTherapyMatchedReferrals = useMemo(() => {
    const q = addTherapySearch.trim().toLowerCase();
    const list = hospitalReferrals.filter((r) => r.status !== 'dropped_absent');
    const filtered = q
      ? list.filter(
          (r) =>
            r.patient_name.toLowerCase().includes(q) ||
            r.patient_mobile.includes(q) ||
            (r.registration_no?.toLowerCase().includes(q) ?? false) ||
            (therapyMap.get(r.therapy_id)?.name.toLowerCase().includes(q) ?? false)
        )
      : list;

    return filtered
      .sort((a, b) => {
        const aToday = snapshot.sessions.some(
          (s) => s.referral_id === a.id && s.scheduled_date === selectedDate && s.status === 'scheduled'
        );
        const bToday = snapshot.sessions.some(
          (s) => s.referral_id === b.id && s.scheduled_date === selectedDate && s.status === 'scheduled'
        );
        if (aToday !== bToday) return aToday ? -1 : 1;
        return (b.created_at ?? '').localeCompare(a.created_at ?? '');
      })
      .slice(0, 30);
  }, [hospitalReferrals, addTherapySearch, therapyMap, snapshot.sessions, selectedDate]);

  const regUpcomingSpace = useMemo(() => {
    if (!registerOpen || !selectedRegTherapy) return [];
    return computeUpcomingDaysSpace({
      fromDateISO: getTodayISO(),
      workingDaysCount: 10,
      hospitalId,
      gender: regGender,
      category: selectedRegTherapy.category,
      holidays: snapshot.holidays,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
  }, [registerOpen, selectedRegTherapy, hospitalId, regGender, snapshot, settings]);

  const regDateBookedTimings = useMemo(() => {
    if (!registerOpen) return [];
    return getBookedTimingsForDate({
      dateISO: regStartDate,
      hospitalId,
      gender: regGender,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
  }, [registerOpen, regStartDate, hospitalId, regGender, snapshot]);

  const activeRegDoctorId = regDoctorId || activeDoctors[0]?.id || '';

  const activeDateHours = getHospitalHoursForMonth(
    hospitalId,
    getMonthKey(selectedDate),
    snapshot.hospitalTimings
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
            (r.registration_no?.toLowerCase().includes(q) ?? false) ||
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
            !(ref.registration_no?.toLowerCase().includes(q) ?? false) &&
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

  // Live consecutive dates + collision-free available time slots for Planning Sheet
  const planPreview = useMemo(() => {
    if (!planningRef) return null;
    const th = therapyMap.get(planningRef.therapy_id);
    if (!th) return null;
    const completedCount = snapshot.sessions.filter(
      (s) => s.referral_id === planningRef.id && s.status === 'completed'
    ).length;
    const remainingDays = Math.max(1, planningRef.total_days - completedCount);

    const dateRes = computeConsecutiveWorkingDates({
      startDateISO: planStartDate,
      totalDays: remainingDays,
      hospitalId,
      gender: planningRef.gender,
      category: th.category,
      performedBy: th.performed_by,
      holidays: snapshot.holidays,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });

    const slots = computeAvailableStartSlots({
      dates: dateRes.dates,
      hospitalId,
      gender: planningRef.gender,
      durationMinutes: th.duration_minutes,
      patientMobile: planningRef.patient_mobile,
      hospitalTimings: snapshot.hospitalTimings,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });

    return { ...dateRes, slots, therapy: th };
  }, [planningRef, planStartDate, hospitalId, snapshot, settings, therapyMap]);

  // Live consecutive dates + collision-free slots for Therapist Registration Sheet
  const regPreview = useMemo(() => {
    if (!registerOpen || !selectedRegTherapy) return null;
    const days = Math.max(1, Number(regDays) || 1);
    const dateRes = computeConsecutiveWorkingDates({
      startDateISO: regStartDate,
      totalDays: days,
      hospitalId,
      gender: regGender,
      category: selectedRegTherapy.category,
      performedBy: selectedRegTherapy.performed_by,
      holidays: snapshot.holidays,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
    const slots = computeAvailableStartSlots({
      dates: dateRes.dates,
      hospitalId,
      gender: regGender,
      durationMinutes: selectedRegTherapy.duration_minutes,
      patientMobile: regMobile,
      hospitalTimings: snapshot.hospitalTimings,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
    return { ...dateRes, slots };
  }, [registerOpen, selectedRegTherapy, regDays, regStartDate, hospitalId, regGender, regMobile, snapshot, settings]);

  const regCompanionPreview = useMemo(() => {
    if (!registerOpen || !regAddSecond || !selectedRegTherapy2 || !regPreview) return null;
    const days = Math.max(1, Number(regDays) || 1);
    const primarySlot = regSlotTime || regPreview.slots[0]?.value || '';
    const dateRes2 = computeConsecutiveWorkingDates({
      startDateISO: regStartDate,
      totalDays: days,
      hospitalId,
      gender: regGender,
      category: selectedRegTherapy2.category,
      performedBy: selectedRegTherapy2.performed_by,
      holidays: snapshot.holidays,
      settings,
      users: snapshot.users,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
    const slot2 = findCompanionSlot({
      primarySlotValue: primarySlot,
      primaryDates: regPreview.dates,
      secondaryDates: dateRes2.dates,
      secondaryDuration: selectedRegTherapy2.duration_minutes,
      hospitalId,
      gender: regGender,
      patientMobile: regMobile,
      hospitalTimings: snapshot.hospitalTimings,
      settings,
      sessions: snapshot.sessions,
      referrals: snapshot.referrals,
      therapies: snapshot.therapies,
    });
    return { dates: dateRes2.dates, slot: slot2 };
  }, [
    registerOpen,
    regAddSecond,
    selectedRegTherapy2,
    regPreview,
    regSlotTime,
    regDays,
    regStartDate,
    hospitalId,
    regGender,
    regMobile,
    snapshot,
    settings,
  ]);

  function showToast(type: 'ok' | 'warn', msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4500);
  }

  const hospitalObj = snapshot.hospitals.find((h) => h.id === hospitalId);

  function buildPayloadForReferral(
    ref: PatientReferral,
    th: TherapyMaster | undefined,
    dates: string[],
    slotTime?: string
  ): WhatsAppDispatchPayload {
    const doc = ref.doctor_id ? userMap.get(ref.doctor_id) : undefined;
    return {
      hospitalName: hospitalObj?.name ?? 'PanchKram AYUSH Hospital',
      patientName: ref.patient_name,
      patientAge: ref.age,
      patientGender: ref.gender,
      patientMobile: ref.patient_mobile,
      registrationNo: ref.registration_no,
      therapyName: th?.name ?? 'Panchakarma Therapy',
      durationMinutes: th?.duration_minutes ?? 30,
      totalDays: ref.total_days,
      scheduledDates: dates,
      slotTime,
      prescribedOil: ref.prescribed_oil,
      requiredItems: ref.required_items,
      patientInstructions: ref.patient_instructions,
      doctorName: doc?.name,
      doctorMobile: doc?.mobile,
      senderName: user.name,
      senderMobile: user.mobile,
    };
  }

  async function dispatchInAppAndWhatsApp(
    ref: PatientReferral,
    th: TherapyMaster | undefined,
    dates: string[],
    slotTime?: string,
    companionTherapy?: WhatsAppDispatchPayload['companionTherapy']
  ) {
    const payload = buildPayloadForReferral(ref, th, dates, slotTime);
    payload.companionTherapy = companionTherapy;
    let doctorInAppNotified = false;
    if (ref.doctor_id && ref.doctor_id !== user.id) {
      try {
        await sendChatMessage({
          hospitalId,
          senderType: 'staff',
          senderId: user.id,
          senderName: user.name,
          senderRole: user.role,
          recipientType: 'staff',
          recipientId: ref.doctor_id,
          referralId: ref.id,
          message: buildDoctorNotificationMessage(payload),
        });
        doctorInAppNotified = true;
      } catch {
        // Non-blocking: registration is already saved
      }
    }
    setWaDispatch({ ...payload, doctorInAppNotified });
  }

  async function handleConfirmPlanDates() {
    if (!planningRef || !planPreview) return;
    const chosenSlot = planSlotTime || planPreview.slots[0]?.value || '';
    if (planPreview.slots.length > 0 && !chosenSlot) {
      showToast('warn', 'Select an available start time slot.');
      return;
    }
    setBusyId(planningRef.id);
    try {
      const targetRef = planningRef;
      const targetTherapy = therapyMap.get(targetRef.therapy_id);
      const res = await planReferralSlots(targetRef.id, planStartDate, chosenSlot);
      await dispatchInAppAndWhatsApp(targetRef, targetTherapy, res.dates, chosenSlot);
      await onRefresh();
      setPlanningRef(null);
      showToast(
        'ok',
        `Blocked ${res.dates.length} slots (${formatSlotRangeDisplay(chosenSlot)}) for ${targetRef.patient_name}.`
      );
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to block dates');
    } finally {
      setBusyId(null);
    }
  }

  async function handleTherapistRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hasActiveTherapist) {
      setRegError(
        'जब तक Admin कम से कम 1 सक्रिय Therapist ऐड नहीं करेगा, तब तक नया मरीज़ या थेरेपी शेड्यूल नहीं की जा सकती।'
      );
      return;
    }
    if (!selectedRegTherapy || !activeRegDoctorId) {
      setRegError('Doctor and Therapy are required.');
      return;
    }
    const chosenSlot = regSlotTime || regPreview?.slots[0]?.value || '';
    if ((regPreview?.slots.length ?? 0) === 0) {
      setRegError('No available time slots fit inside hospital hours for these dates.');
      return;
    }
    setRegError('');
    setBusyId('register');
    try {
      const totalDays = Math.max(1, Number(regDays) || 1);
      const res = await createReferral({
        hospital_id: hospitalId,
        registration_no: regNo,
        patient_name: regName,
        age: Number(regAge) || 35,
        gender: regGender,
        patient_mobile: regMobile,
        doctor_id: activeRegDoctorId,
        created_by_user_id: user.id,
        therapy: selectedRegTherapy,
        total_days: totalDays,
        start_date: regStartDate,
        slot_time: chosenSlot,
        auto_schedule: true,
        prescribed_oil: regOil,
        required_items: regItems,
        patient_instructions: regInstructions,
      });

      const day1Primary = res.createdSessions[0];
      if (regMarkDay1Done && day1Primary) {
        await markSessionCompleted(day1Primary.id, user.id, {
          collectFee: selectedRegTherapy.rate > 0,
          paymentMode: regDay1PayMode,
        });
      }

      let companionSummary: WhatsAppDispatchPayload['companionTherapy'];
      if (regAddSecond && selectedRegTherapy2) {
        if (!regCompanionPreview?.slot) {
          throw new Error(
            `Primary therapy booked, but no back-to-back slot was free for ${selectedRegTherapy2.name}.`
          );
        }
        const bp2 = getTherapyBlueprint(selectedRegTherapy2.name, selectedRegTherapy2);
        const res2 = await createReferral({
          hospital_id: hospitalId,
          registration_no: regNo,
          patient_name: regName,
          age: Number(regAge) || 35,
          gender: regGender,
          patient_mobile: regMobile,
          doctor_id: activeRegDoctorId,
          created_by_user_id: user.id,
          therapy: selectedRegTherapy2,
          total_days: totalDays,
          start_date: regStartDate,
          slot_time: regCompanionPreview.slot.value,
          auto_schedule: true,
          prescribed_oil: isNoneOil(bp2.defaultOil) ? '' : bp2.defaultOil,
          required_items: bp2.items,
          patient_instructions: regInstructions,
        });
        const day1Companion = res2.createdSessions[0];
        if (regMarkDay1Done && day1Companion) {
          await markSessionCompleted(day1Companion.id, user.id, {
            collectFee: selectedRegTherapy2.rate > 0,
            paymentMode: regDay1PayMode,
          });
        }
        companionSummary = {
          therapyName: selectedRegTherapy2.name,
          durationMinutes: selectedRegTherapy2.duration_minutes,
          totalDays,
          scheduledDates: res2.scheduledDates,
          slotTime: regCompanionPreview.slot.value,
        };
      }

      await dispatchInAppAndWhatsApp(
        res.referral,
        selectedRegTherapy,
        res.scheduledDates,
        chosenSlot,
        companionSummary
      );
      await onRefresh();
      setRegisterOpen(false);
      setRegMarkDay1Done(false);
      setRegNo('');
      setRegName('');
      setRegMobile('');
      setRegSlotTime('');
      setRegAddSecond(false);
      setRegTherapy2Id('');
      setRegTherapy2Search('');
      setRegOil('');
      setRegItems([]);
      setRegInstructions('');
      showToast(
        res.rolledOverToNextMonth ? 'warn' : 'ok',
        companionSummary
          ? `${res.referral.patient_name}: ${selectedRegTherapy.name} + ${companionSummary.therapyName} scheduled!`
          : `${res.referral.patient_name} registered & scheduled (${formatSlotRangeDisplay(chosenSlot)}).`
      );
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Registration failed');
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

  function canDeleteReferral(ref: PatientReferral): boolean {
    if (user.role === 'admin') return true;
    if (!canRegisterPatients) return false;
    if (ref.created_by_user_id === user.id) return true;
    return snapshot.sessions.some(
      (s) => s.referral_id === ref.id && s.performed_by_user_id === user.id
    );
  }

  function openDeleteReferralConfirm(ref: PatientReferral) {
    const th = therapyMap.get(ref.therapy_id);
    const refSessions = snapshot.sessions.filter((s) => s.referral_id === ref.id);
    const completedCount = refSessions.filter((s) => s.status === 'completed').length;
    setDeleteRefTarget({
      referral: ref,
      therapyName: th?.name ?? 'Panchakarma Therapy',
      completedSessionsCount: completedCount,
      totalSessionsCount: refSessions.length,
      paidAmount: ref.paid_fee,
    });
    setDeleteConfirmChecked(false);
  }

  async function handleConfirmDeleteReferral() {
    if (!deleteRefTarget || !deleteConfirmChecked) return;
    setDeleteRefBusy(true);
    try {
      await deletePatientReferral({
        referralId: deleteRefTarget.referral.id,
        patientName: deleteRefTarget.referral.patient_name,
        therapyName: deleteRefTarget.therapyName,
        hospitalId,
        actor: user,
      });
      const removedName = deleteRefTarget.referral.patient_name;
      setDeleteRefTarget(null);
      setDeleteConfirmChecked(false);
      await onRefresh();
      showToast('ok', `Deleted ${removedName} and all related therapy & fee records.`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to delete patient');
    } finally {
      setDeleteRefBusy(false);
    }
  }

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

      {canRegisterPatients && !hasActiveTherapist && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">
              Patient Registration &amp; Scheduling Locked (0 Therapists Added)
            </p>
            <p className="text-[11px] text-amber-900 mt-0.5">
              जब तक Admin कम से कम 1 सक्रिय Panchakarma Therapist ऐड नहीं करेगा, तब तक Registration Nodal या Therapist कोई भी नया मरीज़ / थेरेपी ऐड या शेड्यूल नहीं कर सकता।
            </p>
          </div>
        </div>
      )}

      {/* Dual Primary Actions for Panchakarma Therapist / Registration Nodal */}
      {canRegisterPatients && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!hasActiveTherapist}
            onClick={() => {
              setAddTherapySearch('');
              setAddTherapyOpen(true);
            }}
            className="h-12 rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors px-3"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Therapy</span>
          </button>
          <button
            type="button"
            disabled={!hasActiveTherapist}
            onClick={() => {
              if (!regTherapyId && therapistTherapies[0]) setRegTherapyId(therapistTherapies[0].id);
              if (!regDoctorId && activeDoctors[0]) setRegDoctorId(activeDoctors[0].id);
              setRegModalMode('patient');
              setRegMarkDay1Done(false);
              setRegNo('');
              setRegName('');
              setRegMobile('');
              setRegStartDate(today);
              setRegDays('7');
              setRegSlotTime('');
              setRegError('');
              setRegisterOpen(true);
            }}
            className="h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors px-3"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>Add Patient</span>
          </button>
        </div>
      )}

      {/* Top Controls: Search + Gender Filter + Segmented Tabs + Hospital Hours Pill */}
      <div className="ios-card p-3.5 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-teal-700" />
            Hospital Hours ({formatMonthLabel(getMonthKey(selectedDate))}):{' '}
            <strong className="text-slate-800">
              {formatTime12h(activeDateHours.openTime)} – {formatTime12h(activeDateHours.closeTime)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, Reg #, therapy..."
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
        <div className="grid grid-cols-5 gap-1 bg-slate-100 p-1 rounded-xl text-[10.5px] font-semibold">
          {(
            [
              { id: 'today', label: 'Daily' },
              { id: 'pending_plan', label: `Plan (${pendingPlanRefs.length})` },
              { id: 'all_active', label: 'All' },
              { id: 'dropped', label: `Drop (${droppedRefs.length})` },
              { id: 'peers', label: 'Peers/Quota' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`py-1.5 rounded-lg transition-all truncate px-0.5 ${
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

      {/* Peers & Remaining Quota View (Read-Only for Therapists) */}
      {filter === 'peers' && (
        <div className="space-y-4">
          <div className="ios-card p-4 space-y-3">
            <h3 className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-teal-700" />
              Peer Therapists Activity (Read-Only)
            </h3>
            {activeTherapists.length === 0 ? (
              <p className="text-xs text-slate-500">No active therapists configured.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                {activeTherapists.map((th) => {
                  const completed = snapshot.sessions.filter(
                    (s) =>
                      s.hospital_id === hospitalId &&
                      s.performed_by_user_id === th.id &&
                      s.status === 'completed' &&
                      s.scheduled_date.startsWith(currentMonth)
                  );
                  let thLong = 0;
                  let thShort = 0;
                  let thMinutes = 0;
                  for (const s of completed) {
                    const r = refMap.get(s.referral_id);
                    const therapy = r ? therapyMap.get(r.therapy_id) : undefined;
                    if (therapy?.category === 'long') thLong++;
                    else if (therapy?.category === 'short') thShort++;
                    thMinutes += therapy?.duration_minutes ?? 0;
                  }
                  const rev = completed.reduce((sum, s) => sum + s.daily_fee_amount, 0);
                  return (
                    <div key={th.id} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {th.name} {th.id === user.id ? '(You)' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {th.gender === 'male' ? 'Male Pool' : 'Female Pool'} • {thLong} Long +{' '}
                          {thShort} Short ({formatMinutesAsHours(thMinutes)})
                        </p>
                      </div>
                      <span className="font-bold text-teal-800 tabular-nums">
                        {completed.length} sessions • ₹{rev.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ios-card p-4 space-y-3">
            <h3 className="text-[14px] font-bold text-slate-900">
              Doctor-Wise Remaining Monthly Quota ({formatMonthLabel(currentMonth)})
            </h3>
            {activeDoctors.length === 0 ? (
              <p className="text-xs text-slate-500">No doctors registered yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                {activeDoctors.map((doc) => {
                  const q = computeDoctorQuota(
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
                    <div key={doc.id} className="p-3 text-xs space-y-1">
                      <p className="font-bold text-slate-900">{doc.name}</p>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        Remaining: M-Long <strong>{q.maleLong.remainingForDoctor}</strong>/
                        {q.maleLong.perDoctorQuota} • M-Short{' '}
                        <strong>{q.maleShort.remainingForDoctor}</strong>/{q.maleShort.perDoctorQuota}{' '}
                        • F-Long <strong>{q.femaleLong.remainingForDoctor}</strong>/
                        {q.femaleLong.perDoctorQuota} • F-Short{' '}
                        <strong>{q.femaleShort.remainingForDoctor}</strong>/
                        {q.femaleShort.perDoctorQuota}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pending Plan Queue */}
      {(filter === 'pending_plan' || (filter === 'today' && pendingPlanRefs.length > 0)) && (
        <div className="space-y-2.5">
          <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Awaiting Slot &amp; Time Blocking ({pendingPlanRefs.length})
          </p>
          {pendingPlanRefs.map((ref) => {
            const th = therapyMap.get(ref.therapy_id);
            const doc = ref.doctor_id ? userMap.get(ref.doctor_id) : undefined;
            return (
              <div key={ref.id} className="ios-card p-4 border-l-4 border-l-amber-500 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-[15px] font-bold text-slate-900 truncate">
                        {ref.patient_name}
                      </h4>
                      {ref.registration_no && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                          Reg #{ref.registration_no}
                        </span>
                      )}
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
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!hasActiveTherapist}
                      onClick={() => {
                        setPlanningRef(ref);
                        setPlanStartDate(today);
                        setPlanSlotTime('');
                      }}
                      className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      Block {ref.total_days} Dates &amp; Pick Time Slot
                    </button>
                    {canDeleteReferral(ref) && (
                      <button
                        type="button"
                        onClick={() => openDeleteReferralConfirm(ref)}
                        className="h-11 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1"
                        title="Delete Patient & Therapy"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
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
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!hasActiveTherapist}
                        onClick={() => {
                          setPlanningRef(ref);
                          setPlanStartDate(today);
                          setPlanSlotTime('');
                        }}
                        className="flex-1 h-10 rounded-xl bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold"
                      >
                        Re-plan Remaining Slots
                      </button>
                      {canDeleteReferral(ref) && (
                        <button
                          type="button"
                          onClick={() => openDeleteReferralConfirm(ref)}
                          className="h-10 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center"
                          title="Delete Patient & Therapy"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Stacked Mobile Patient Session Cards */}
      {(filter === 'today' || filter === 'all_active') && (
        <div className="space-y-3">
          {filter === 'today' && (
            <div className="ios-card p-3.5 space-y-2 bg-gradient-to-br from-white to-teal-50/40">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800">
                  Daily Therapist Target ({dailyWorkload.activeTherapistsCount}{' '}
                  {dailyWorkload.activeTherapistsCount === 1 ? 'Therapist' : 'Therapists'})
                </span>
                <span className="text-[11px] font-extrabold text-teal-800 tabular-nums">
                  {formatMinutesAsHours(dailyWorkload.totalPlannedMinutes)} /{' '}
                  {formatMinutesAsHours(dailyWorkload.targetMinutesPerDay)} (6h/day)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] tabular-nums">
                <div className="rounded-xl bg-teal-50 border border-teal-100 py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-teal-800">Long (Min 5/th)</p>
                  <p className="font-extrabold text-teal-950">
                    {dailyWorkload.plannedLongCount} / {dailyWorkload.targetLongPerDay}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 border border-sky-100 py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-sky-800">Short (Min 5/th)</p>
                  <p className="font-extrabold text-sky-950">
                    {dailyWorkload.plannedShortCount} / {dailyWorkload.targetShortPerDay}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-emerald-800">Done Time</p>
                  <p className="font-extrabold text-emerald-950">
                    {formatMinutesAsHours(dailyWorkload.totalCompletedMinutes)}
                  </p>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (dailyWorkload.totalPlannedMinutes /
                          Math.max(1, dailyWorkload.targetMinutesPerDay)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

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
              const doc = ref.doctor_id ? userMap.get(ref.doctor_id) : undefined;
              const perfUser = ses.performed_by_user_id
                ? userMap.get(ses.performed_by_user_id)
                : null;
              const balance = Math.max(0, ref.total_fee - ref.paid_fee);
              const isBusy = busyId === ses.id || busyId === ref.id;

              // Peer protection: therapists cannot edit sessions already completed by another therapist
              const lockedByPeer =
                user.role === 'therapist' &&
                Boolean(ses.performed_by_user_id) &&
                ses.performed_by_user_id !== user.id;

              return (
                <div key={ses.id} className="ios-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-[16px] font-bold text-slate-900 leading-snug">
                          {ref.patient_name}
                        </h4>
                        {ref.registration_no && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 tabular-nums">
                            Reg #{ref.registration_no}
                          </span>
                        )}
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

                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <p className="text-[13px] font-semibold text-teal-800">
                          {th.name}
                        </p>
                        {th.performed_by === 'doctor_supervision' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800">
                            {formatPerformedByLabel(th.performed_by)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Clock className="w-3.5 h-3.5 text-teal-700" />
                          {ses.slot_time ? `${formatSlotRangeDisplay(ses.slot_time)} • ` : ''}
                          {th.duration_minutes} mins
                        </span>
                        <span>
                          Day {ses.day_number}/{ref.total_days}
                        </span>
                        <span>{formatDisplayDate(ses.scheduled_date)}</span>
                        {doc && <span>Ref: {doc.name}</span>}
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
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                          ses.is_fee_paid
                            ? 'bg-emerald-100 text-emerald-800 animate-pop-bounce'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {ses.is_fee_paid ? (
                          <>
                            <AnimatedCheckmark size={14} />
                            Paid ({ses.payment_mode.toUpperCase()})
                          </>
                        ) : (
                          'Fee Pending'
                        )}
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

                  {!isReadOnly && (
                    <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                      <span className="text-slate-500 truncate">
                        {!isNoneOil(ref.prescribed_oil)
                          ? `Oil: ${ref.prescribed_oil}`
                          : isNoneItemsList(ref.required_items)
                            ? 'None Required • कोई सामग्री नहीं'
                            : filterRealItems(ref.required_items).length > 0
                              ? `${filterRealItems(ref.required_items).length} items tagged`
                              : 'No oil/items tagged'}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const refDates = snapshot.sessions
                              .filter((s) => s.referral_id === ref.id && s.status !== 'cancelled')
                              .map((s) => s.scheduled_date)
                              .sort();
                            setWaDispatch(
                              buildPayloadForReferral(
                                ref,
                                th,
                                refDates.length > 0 ? refDates : [ses.scheduled_date],
                                ses.slot_time
                              )
                            );
                          }}
                          className="text-emerald-700 font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSamagriRef(ref);
                            setEditOil(ref.prescribed_oil ?? '');
                            setEditItems(ref.required_items ?? []);
                            setEditInstructions(ref.patient_instructions ?? '');
                          }}
                          className="text-teal-700 font-bold inline-flex items-center gap-1"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          Items &amp; Diet
                        </button>
                        {canDeleteReferral(ref) && (
                          <button
                            type="button"
                            onClick={() => openDeleteReferralConfirm(ref)}
                            className="text-rose-600 hover:text-rose-700 font-bold inline-flex items-center gap-1"
                            title="Delete Patient & Related Therapy Data"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {!isReadOnly && !lockedByPeer && ses.status === 'scheduled' && (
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

      {/* Therapist Direct Patient Registration + Doctor Quota + Collision-Free Slot Picker */}
      <SheetModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title={
          regModalMode === 'therapy'
            ? 'Add Therapy Entry • मैन्युअल / आज की एंट्री'
            : 'Add & Schedule Patient • नया मरीज़ शेड्यूल करें'
        }
        subtitle={
          regModalMode === 'therapy'
            ? 'बिना शेड्यूल / पुराने मरीज़ या अतिरिक्त थेरेपी की एंट्री करें'
            : 'प्लानर स्पेस व खाली समय देखकर तारीख और स्लॉट शेड्यूल करें'
        }
      >
        <form onSubmit={handleTherapistRegisterSubmit} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Reg No.
              </label>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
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
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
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
                value={regAge}
                onChange={(e) => setRegAge(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gender *</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setRegGender(g);
                      setRegSlotTime('');
                    }}
                    className={`h-11 rounded-xl text-xs font-bold capitalize border ${
                      regGender === g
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
              value={regMobile}
              onChange={setRegMobile}
              onAutoFillPatient={(info) => {
                setRegName(info.patient_name);
                setRegAge(String(info.age));
                setRegGender(info.gender);
                if (info.registration_no) setRegNo(info.registration_no);
                setRegSlotTime('');
              }}
            />
          </div>

          {/* Referring Doctor Selector (from Admin-created Doctors with live Quota) */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Referred By Doctor • रेफर करने वाले डॉक्टर *
            </label>
            <select
              required
              value={activeRegDoctorId}
              onChange={(e) => setRegDoctorId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
            >
              {activeDoctors.length === 0 ? (
                <option value="">No active doctors (Admin must add Doctors)</option>
              ) : (
                activeDoctors.map((doc) => {
                  const dq = computeDoctorQuota(
                    hospitalId,
                    doc.id,
                    getMonthKey(regStartDate),
                    settings,
                    snapshot.users,
                    snapshot.referrals,
                    snapshot.therapies,
                    snapshot.holidays
                  );
                  const pool = selectedRegTherapy
                    ? getRemainingPoolQuota(dq, regGender, selectedRegTherapy.category, selectedRegTherapy.performed_by)
                    : null;
                  return (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                      {pool ? ` (Quota left: ${pool.remainingForDoctor}/${pool.perDoctorQuota})` : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* Therapy Picker (Auto-sets Duration & Rate) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600">
              Select Therapy (Auto Duration &amp; Rate) *
            </label>
            <input
              type="text"
              value={regTherapySearch}
              onChange={(e) => setRegTherapySearch(e.target.value)}
              placeholder="Search Abhyanga, Upanaha, Shirodhara..."
              className="w-full h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <div className="max-h-32 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredRegTherapies.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setRegTherapyId(t.id);
                    setRegSlotTime('');
                    const bp = getTherapyBlueprint(t.name, t);
                    setRegOil(isNoneOil(bp.defaultOil) ? '' : bp.defaultOil);
                    setRegItems(bp.items);
                  }}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs ${
                    selectedRegTherapy?.id === t.id ? 'bg-teal-50 font-bold text-teal-950' : ''
                  }`}
                >
                  <span className="truncate">
                    {t.sr_no}. {t.name} ({t.duration_minutes}m
                    {t.performed_by === 'doctor_supervision' ? ' • Dr. Sup.' : ''})
                  </span>
                  <span className="tabular-nums shrink-0 font-bold">₹{t.rate}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Live Planner Space & Booked Status Overview (Remaining Space + Booked Till When) */}
          {selectedRegTherapy && (
            <div className="rounded-2xl bg-teal-50/70 border border-teal-200/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-teal-950 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-teal-700" />
                  Planner Space ({regGender === 'male' ? 'Male' : 'Female'}{' '}
                  {selectedRegTherapy.category === 'long' ? 'Long' : 'Short'})
                </span>
                <span className="text-[10px] font-bold text-teal-800">Tap date to pick start</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {regUpcomingSpace.map((ds) => {
                  const selected = ds.dateISO === regStartDate;
                  const full = ds.freeCount <= 0;
                  return (
                    <button
                      key={ds.dateISO}
                      type="button"
                      onClick={() => {
                        setRegStartDate(ds.dateISO);
                        setRegSlotTime('');
                      }}
                      className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-left text-[10px] tabular-nums transition-colors ${
                        selected
                          ? 'bg-teal-700 text-white border-teal-700'
                          : full
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="font-extrabold">{ds.shortLabel}</p>
                      <p className={selected ? 'text-teal-100' : full ? 'text-rose-700' : 'text-emerald-700 font-bold'}>
                        {full ? 'FULL' : `${ds.freeCount}/${ds.capacity} Free`}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div className="rounded-xl bg-white/90 border border-teal-100 px-2.5 py-1.5 text-[11px] text-slate-700">
                {regDateBookedTimings.length === 0 ? (
                  <p className="text-emerald-800 font-semibold">
                    ✓ {formatDisplayDate(regStartDate)}: Full day space available (0 bookings yet)
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    <p className="font-bold text-slate-800">
                      Booked on {formatDisplayDate(regStartDate)} (till{' '}
                      {formatTime12h(
                        regDateBookedTimings[regDateBookedTimings.length - 1].endHHmm
                      )}
                      ):
                    </p>
                    <p className="text-[10px] text-slate-500 line-clamp-2">
                      {regDateBookedTimings
                        .map((b) => `${b.slotLabel} (${b.patientName})`)
                        .join(' • ')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-600">
                Duration (Days) &amp; Start Date • कितने दिन व कब से
              </label>
              <div className="flex gap-1">
                {['1', '3', '5', '7', '14'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setRegDays(d);
                      setRegSlotTime('');
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums tap-spring ${
                      regDays === d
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
                value={regDays}
                onChange={(e) => {
                  setRegDays(e.target.value);
                  setRegSlotTime('');
                }}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
              />
              <input
                type="date"
                value={regStartDate}
                onChange={(e) => {
                  setRegStartDate(e.target.value);
                  setRegSlotTime('');
                }}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
            {regPreview && regPreview.dates.length > 0 && (
              <p className="text-[11px] font-bold text-teal-800 bg-teal-50/70 rounded-lg px-2.5 py-1.5 tabular-nums">
                📅 Therapy Period:{' '}
                {formatDisplayDate(regPreview.dates[0])} →{' '}
                {formatDisplayDate(regPreview.dates[regPreview.dates.length - 1])} (
                {regPreview.dates.length} working days)
              </p>
            )}
          </div>

          {/* Available Non-Overlapping Start Times (Already-booked hidden) */}
          {selectedRegTherapy && regPreview && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Available Time Slots ({selectedRegTherapy.duration_minutes} mins auto-assigned)
                </span>
              </div>
              {regPreview.slots.length === 0 ? (
                <p className="text-xs text-rose-700 font-semibold">
                  No free slots within hospital hours for these dates.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {regPreview.slots.map((slot) => {
                    const active = (regSlotTime || regPreview.slots[0]?.value) === slot.value;
                    return (
                      <button
                        key={slot.value}
                        type="button"
                        onClick={() => setRegSlotTime(slot.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold tabular-nums border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Optional 2nd Companion Therapy (e.g. 1 Long + 1 Short or 2 Short) */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  + Add 2nd Therapy (1 Long + 1 Short / 2 Short)
                </p>
                <p className="text-[10px] text-slate-500">
                  एक ही मरीज़ के लिए दूसरी थेरेपी साथ शेड्यूल करें (बैक-टू-बैक स्लॉट)
                </p>
              </div>
              <input
                type="checkbox"
                checked={regAddSecond}
                onChange={(e) => setRegAddSecond(e.target.checked)}
                className="w-4 h-4 accent-teal-700"
              />
            </label>
            {regAddSecond && (
              <div className="space-y-2 pt-1 border-t border-slate-200">
                <input
                  type="text"
                  value={regTherapy2Search}
                  onChange={(e) => setRegTherapy2Search(e.target.value)}
                  placeholder="Search 2nd therapy (Nadi Sweda, Nasya, Januvasti)..."
                  className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs"
                />
                <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {filteredRegTherapies2.map((t2) => {
                    const active2 = selectedRegTherapy2?.id === t2.id;
                    return (
                      <button
                        key={t2.id}
                        type="button"
                        onClick={() => setRegTherapy2Id(t2.id)}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between text-xs ${
                          active2 ? 'bg-teal-50 text-teal-950 font-bold' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">
                          {t2.sr_no}. {t2.name} ({t2.category === 'long' ? 'Long' : 'Short'} • {t2.duration_minutes}m)
                        </span>
                        <span className="font-bold shrink-0 tabular-nums">₹{t2.rate}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedRegTherapy2 && regCompanionPreview && (
                  <p className="text-[11px] font-semibold text-teal-800">
                    {regCompanionPreview.slot
                      ? `✓ Slot #2 auto-assigned: ${regCompanionPreview.slot.label}`
                      : 'No back-to-back slot available inside hospital hours'}
                  </p>
                )}
              </div>
            )}
          </div>

          {regError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {regError}
            </div>
          )}

          {selectedRegTherapy && (
            <SamagriFields
              therapyName={selectedRegTherapy.name}
              therapy={selectedRegTherapy}
              prescribedOil={regOil}
              onChangeOil={setRegOil}
              requiredItems={regItems}
              onChangeItems={setRegItems}
              instructions={regInstructions}
              onChangeInstructions={setRegInstructions}
            />
          )}

          {/* Option to immediately mark Day 1 completed (great for today's walk-in / manual entry) */}
          {selectedRegTherapy && (
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3 space-y-2">
              <label className="flex items-center justify-between cursor-pointer gap-2">
                <div>
                  <p className="text-xs font-bold text-emerald-950">
                    Mark Today&apos;s Session Done Now (आज की थेरेपी एंट्री पूरी करें)
                  </p>
                  <p className="text-[10px] text-emerald-800">
                    अगर मरीज़ ने आज थेरेपी करा ली है तो Day 1 तुरंत Completed मार्क होगा
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={regMarkDay1Done}
                  onChange={(e) => setRegMarkDay1Done(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700 shrink-0"
                />
              </label>
              {regMarkDay1Done && selectedRegTherapy.rate > 0 && (
                <div className="flex items-center gap-1.5 pt-1 border-t border-emerald-200/70">
                  <span className="text-[10px] font-bold text-emerald-900 mr-1">
                    Day 1 Fee (₹{selectedRegTherapy.rate}):
                  </span>
                  {(['cash', 'upi', 'receipt'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setRegDay1PayMode(m)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase border ${
                        regDay1PayMode === m
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-emerald-900 border-emerald-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={
              busyId === 'register' ||
              !activeRegDoctorId ||
              regMobile.length !== 10 ||
              (regPreview?.slots.length ?? 0) === 0
            }
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm"
          >
            {busyId === 'register'
              ? 'Saving...'
              : regMarkDay1Done
                ? 'Save Schedule & Mark Day 1 Done'
                : regModalMode === 'therapy'
                  ? 'Add Therapy & Schedule Slots'
                  : 'Add Patient & Lock Time Slots'}
          </button>
        </form>
      </SheetModal>

      {/* Plan Consecutive Working Dates + Collision-Free Time Slot Sheet */}
      <SheetModal
        open={Boolean(planningRef)}
        onClose={() => setPlanningRef(null)}
        title="Plan Dates & Time Slot"
        subtitle={
          planningRef
            ? `${planningRef.patient_name} • ${therapyMap.get(planningRef.therapy_id)?.name} (${therapyMap.get(planningRef.therapy_id)?.duration_minutes}m)`
            : ''
        }
      >
        {planningRef && planPreview && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Start Date • प्रारंभ तिथि
              </label>
              <input
                type="date"
                value={planStartDate}
                onChange={(e) => {
                  setPlanStartDate(e.target.value);
                  setPlanSlotTime('');
                }}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold tabular-nums"
              />
            </div>

            {/* Available Non-Overlapping Time Slots */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Select Start Time (Auto End-Time: +{planPreview.therapy.duration_minutes} mins)
              </p>
              <p className="text-[11px] text-slate-500">
                Already-booked slots &amp; out-of-hours times are automatically hidden.
              </p>
              {planPreview.slots.length === 0 ? (
                <p className="text-xs font-semibold text-rose-700">
                  All time slots are booked or outside hospital hours for these dates.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {planPreview.slots.map((slot) => {
                    const active = (planSlotTime || planPreview.slots[0]?.value) === slot.value;
                    return (
                      <button
                        key={slot.value}
                        type="button"
                        onClick={() => setPlanSlotTime(slot.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold tabular-nums border ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-800 border-slate-200'
                        }`}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              )}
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
              disabled={
                busyId === planningRef.id ||
                planPreview.dates.length === 0 ||
                planPreview.slots.length === 0
              }
              onClick={handleConfirmPlanDates}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm"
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
              <select
                required
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
              >
                <option value="">-- Select Correction Reason --</option>
                <option value="Date Correction">Date Correction</option>
                <option value="Payment Mode / Receipt Updated">Payment Mode / Receipt Updated</option>
                <option value="Marked Absent by Mistake">Marked Absent by Mistake</option>
                <option value="Patient Rescheduled">Patient Rescheduled</option>
                <option value="Other Admin Correction">Other Admin Correction</option>
              </select>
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

      {/* Edit Patient Oil, Items & Diet Sheet */}
      <SheetModal
        open={Boolean(editingSamagriRef)}
        onClose={() => setEditingSamagriRef(null)}
        title="Patient Samagri, Oil & Diet"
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
              showToast('ok', 'Updated patient oil, items & diet instructions.');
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
              Save Samagri &amp; Diet Note
            </button>
          </form>
        )}
      </SheetModal>

      {/* Add Therapy Modal — Search by Mobile/Name/Serial No OR Add Old/Unscheduled Patient Manually */}
      <SheetModal
        open={addTherapyOpen}
        onClose={() => setAddTherapyOpen(false)}
        title="Add Therapy • आज की थेरेपी एंट्री"
        subtitle="मोबाइल नंबर, नाम या पर्चा/सीरियल नंबर से मरीज़ खोजें या पुराना मरीज़ मैन्युअली जोड़ें"
      >
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={addTherapySearch}
              onChange={(e) => setAddTherapySearch(e.target.value)}
              placeholder="Search Mobile No, Patient Name, or Serial / Parcha No..."
              className="w-full h-11 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setAddTherapyOpen(false);
              if (!regTherapyId && therapistTherapies[0]) setRegTherapyId(therapistTherapies[0].id);
              if (!regDoctorId && activeDoctors[0]) setRegDoctorId(activeDoctors[0].id);
              setRegModalMode('therapy');
              setRegMarkDay1Done(true);
              setRegNo('');
              setRegName('');
              setRegMobile('');
              setRegStartDate(selectedDate || today);
              setRegDays('7');
              setRegSlotTime('');
              setRegError('');
              setRegisterOpen(true);
            }}
            className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Manual Entry (Unscheduled / Old Patient) • पुराना मरीज़ मैन्युअली जोड़ें
          </button>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            {addTherapyMatchedReferrals.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-500">
                No scheduled patient matched &ldquo;{addTherapySearch}&rdquo;. Use{' '}
                <strong>Manual Entry</strong> above to add them directly.
              </div>
            ) : (
              addTherapyMatchedReferrals.map((ref) => {
                const th = therapyMap.get(ref.therapy_id);
                const doc = ref.doctor_id ? userMap.get(ref.doctor_id) : undefined;
                const refSessions = snapshot.sessions
                  .filter((s) => s.referral_id === ref.id && s.status !== 'cancelled')
                  .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
                const doneCount = refSessions.filter((s) => s.status === 'completed').length;
                const todaySes = refSessions.find(
                  (s) => s.scheduled_date === selectedDate && s.status === 'scheduled'
                );
                const nextScheduledSes =
                  todaySes ?? refSessions.find((s) => s.status === 'scheduled');
                const firstDate = refSessions[0]?.scheduled_date;
                const lastDate = refSessions[refSessions.length - 1]?.scheduled_date;

                return (
                  <div
                    key={ref.id}
                    className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-extrabold text-slate-900">
                            {ref.patient_name}
                          </p>
                          {ref.registration_no && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                              #{ref.registration_no}
                            </span>
                          )}
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {ref.age}
                            {ref.gender === 'male' ? 'M' : 'F'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-teal-800 mt-0.5">
                          {th?.name} • {doneCount}/{ref.total_days} days
                          {firstDate && lastDate
                            ? ` (${formatDisplayDate(firstDate)} – ${formatDisplayDate(lastDate)})`
                            : ''}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Mob: {ref.patient_mobile} • Dr. {doc?.name ?? 'Doctor'}
                        </p>
                      </div>
                      {todaySes && (
                        <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                          Scheduled Today
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      {nextScheduledSes && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddTherapyOpen(false);
                            openCompleteSheet(nextScheduledSes, ref);
                          }}
                          className="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {todaySes
                            ? `Done Today (Day ${todaySes.day_number})`
                            : `Done Day ${nextScheduledSes.day_number} (${formatDisplayDate(nextScheduledSes.scheduled_date)})`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAddTherapyOpen(false);
                          if (th) {
                            setRegTherapyId(th.id);
                            const bp = getTherapyBlueprint(th.name, th);
                            setRegOil(isNoneOil(bp.defaultOil) ? '' : bp.defaultOil);
                            setRegItems(bp.items);
                          } else if (therapistTherapies[0]) {
                            setRegTherapyId(therapistTherapies[0].id);
                          }
                          setRegModalMode('therapy');
                          setRegMarkDay1Done(true);
                          setRegNo(ref.registration_no ?? '');
                          setRegName(ref.patient_name);
                          setRegAge(String(ref.age));
                          setRegGender(ref.gender);
                          setRegMobile(ref.patient_mobile);
                          setRegDoctorId(ref.doctor_id ?? activeDoctors[0]?.id ?? '');
                          setRegStartDate(selectedDate || today);
                          setRegDays('1');
                          setRegSlotTime('');
                          setRegError('');
                          setRegisterOpen(true);
                        }}
                        className="flex-1 h-9 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        + Add Therapy Sitting
                      </button>
                      {canDeleteReferral(ref) && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddTherapyOpen(false);
                            openDeleteReferralConfirm(ref);
                          }}
                          className="h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center justify-center"
                          title="Delete Patient & Therapy"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </SheetModal>

      {/* Double-Check Delete Patient & Related Therapy Data Pop-Up */}
      <SheetModal
        open={Boolean(deleteRefTarget)}
        onClose={() => setDeleteRefTarget(null)}
        title={`Delete Patient & Therapy? • ${deleteRefTarget?.referral.patient_name ?? ''}`}
        subtitle={
          deleteRefTarget
            ? `${deleteRefTarget.therapyName} • Mobile: ${deleteRefTarget.referral.patient_mobile}`
            : ''
        }
      >
        {deleteRefTarget && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-4 space-y-2 text-xs text-rose-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-extrabold text-sm text-rose-900">
                    Double-Check Warning • स्थायी डिलीट चेतावनी
                  </p>
                  {deleteRefTarget.completedSessionsCount > 0 ||
                  deleteRefTarget.paidAmount > 0 ? (
                    <p className="font-semibold leading-relaxed">
                      इस मरीज़ की पहले से{' '}
                      <strong className="text-rose-800">
                        {deleteRefTarget.completedSessionsCount} Completed Therapy Session(s)
                      </strong>{' '}
                      (कुल {deleteRefTarget.totalSessionsCount} स्लॉट्स) और{' '}
                      <strong className="text-rose-800">
                        ₹{deleteRefTarget.paidAmount} Payment
                      </strong>{' '}
                      दर्ज हो चुकी है। यदि आप इस मरीज़ को डिलीट करते हैं, तो{' '}
                      <strong className="underline">
                        इससे जुड़ा सारा थेरेपी रिकॉर्ड और पेमेंट डेटा भी हमेशा के लिए डिलीट हो जाएगा!
                      </strong>
                    </p>
                  ) : (
                    <p className="font-semibold leading-relaxed">
                      इस मरीज़ ({deleteRefTarget.referral.patient_name}) को डिलीट करने पर इसकी{' '}
                      <strong>{deleteRefTarget.totalSessionsCount} Scheduled Therapy Session(s)</strong>{' '}
                      और संबंधित सारा डेटा भी स्थायी रूप से डिलीट हो जाएगा।
                    </p>
                  )}
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={deleteConfirmChecked}
                onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-rose-600"
              />
              <span className="font-semibold text-slate-800">
                हाँ, मैं समझता/समझती हूँ कि इस मरीज़ और इससे जुड़े सभी थेरेपी डेटा स्थायी रूप से डिलीट हो जाएंगे। (Confirm permanent deletion)
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteRefTarget(null)}
                className="h-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
              >
                Cancel • रद्द करें
              </button>
              <button
                type="button"
                disabled={!deleteConfirmChecked || deleteRefBusy}
                onClick={handleConfirmDeleteReferral}
                className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs"
              >
                {deleteRefBusy ? 'Deleting...' : 'Delete Patient & Therapy Data'}
              </button>
            </div>
          </div>
        )}
      </SheetModal>

      {/* 1-Tap Instant WhatsApp Dispatch Modal */}
      <WhatsAppDispatchSheet payload={waDispatch} onClose={() => setWaDispatch(null)} />
    </div>
  );
}
