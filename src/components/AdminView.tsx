'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarOff,
  Camera,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  History,
  ImagePlus,
  KeyRound,
  ListChecks,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  computeDoctorQuota,
  computeMonthlyWorkingDays,
  DEFAULT_DAILY_WORKING_MINUTES,
  DEFAULT_MAX_LONG_CAP,
  DEFAULT_TRANSITION_GAP_MINUTES,
  formatDisplayDate,
  formatMinutesAsHours,
  formatMonthLabel,
  formatTime12h,
  getAddedTherapistCounts,
  getHospitalHoursForMonth,
  getMonthKey,
  getNextMonthKey,
  getPreviousMonthKey,
  getTodayISO,
} from '@/lib/engine';
import { getTherapyBlueprint } from '@/lib/panchakarma-items';
import {
  addGalleryPhoto,
  addHoliday,
  batchUpsertHolidays,
  bulkImportTherapies,
  deleteGalleryPhoto,
  deleteHoliday,
  deleteStaffUser,
  saveStaffUser,
  syncTherapyDefaultsToActiveReferrals,
  updateHospitalProfile,
  updateSystemSettings,
  updateUserPin,
  upsertHospitalTiming,
  upsertTherapy,
} from '@/lib/store';
import { uploadAssetFile } from '@/lib/supabase/client';
import {
  compressTherapyPhotoFile,
  getTherapyThumbnailUrl,
  THERAPY_PHOTO_PRESETS,
} from '@/lib/therapy-images';
import {
  DoctorDesignation,
  enforceDurationCategory,
  formatPerformedByLabel,
  formatTherapyCategoryLabel,
  PanchkramDataSnapshot,
  PerformedBy,
  RequiredItem,
  TherapyCategory,
  TherapyMaster,
  User,
  UserRole,
  UTTARAKHAND_DISTRICTS,
} from '@/lib/types';
import { SamagriFields } from './SamagriEditorSheet';
import { Avatar } from './ui/Avatar';
import { RotaryDurationDial } from './ui/RotaryDurationDial';
import { SheetModal } from './ui/SheetModal';

interface AdminViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string;
  onRefresh: () => Promise<void>;
}

type AdminSection = 'capacity' | 'staff' | 'holidays' | 'therapies' | 'gallery' | 'audit';

export function AdminView({
  user,
  snapshot,
  hospitalId,
  onRefresh,
}: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>('capacity');
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);

  const hospital = snapshot.hospitals.find((h) => h.id === hospitalId);
  const settings = snapshot.settings.find((s) => s.hospital_id === hospitalId);

  // Hospital & Capacity State
  const [hospName, setHospName] = useState(hospital?.name ?? '');
  const [hospDistrict, setHospDistrict] = useState(hospital?.district ?? '');
  const [hospAddress, setHospAddress] = useState(hospital?.address ?? '');
  const [dailyWorkMins, setDailyWorkMins] = useState(
    String(settings?.daily_working_minutes_per_therapist ?? DEFAULT_DAILY_WORKING_MINUTES)
  );
  const [transitionGapMins, setTransitionGapMins] = useState(
    String(settings?.transition_gap_minutes ?? DEFAULT_TRANSITION_GAP_MINUTES)
  );
  const [enableMaxLongCap, setEnableMaxLongCap] = useState(
    Boolean(settings?.enable_max_long_cap ?? false)
  );
  const [maxLongPerDay, setMaxLongPerDay] = useState(
    String(settings?.max_long_therapies_per_therapist_per_day ?? DEFAULT_MAX_LONG_CAP)
  );

  // Month-Wise Hospital Operating Hours State
  const currentMonth = getMonthKey(getTodayISO());
  const [timingMonth, setTimingMonth] = useState(currentMonth);
  const effectiveMonthHours = getHospitalHoursForMonth(
    hospitalId,
    timingMonth,
    snapshot.hospitalTimings
  );
  const [openTimeInput, setOpenTimeInput] = useState(effectiveMonthHours.openTime);
  const [closeTimeInput, setCloseTimeInput] = useState(effectiveMonthHours.closeTime);

  // Staff Sheet State
  const [staffSheetOpen, setStaffSheetOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | undefined>(undefined);
  const [stName, setStName] = useState('');
  const [stMobile, setStMobile] = useState('');
  const [stPin, setStPin] = useState('1234');
  const [stRole, setStRole] = useState<UserRole>('therapist');
  const [stGender, setStGender] = useState<'male' | 'female' | 'na'>('male');
  const [stDesignation, setStDesignation] = useState<DoctorDesignation>('MO');
  const [stPhotoUrl, setStPhotoUrl] = useState<string | null>(null);
  const [stCanRegister, setStCanRegister] = useState(false);
  const [stActive, setStActive] = useState(true);

  // Quick Change PIN State (for any Staff or Admin's own PIN)
  const [pinTargetUser, setPinTargetUser] = useState<User | null>(null);
  const [newPinValue, setNewPinValue] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [ownPinValue, setOwnPinValue] = useState(user.pin);
  const [ownPinSaving, setOwnPinSaving] = useState(false);

  // Holiday State
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holCalMonth, setHolCalMonth] = useState(currentMonth);
  const [calSelectedDates, setCalSelectedDates] = useState<string[]>([]);
  const [calOccasion, setCalOccasion] = useState('Gazetted Hospital Holiday');
  const [calSaving, setCalSaving] = useState(false);

  // Staff Delete State
  const [deletingStaffTarget, setDeletingStaffTarget] = useState<User | null>(null);
  const [staffDeleting, setStaffDeleting] = useState(false);

  // Gallery State
  const [galTitle, setGalTitle] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galFile, setGalFile] = useState<File | null>(null);
  const [galSaving, setGalSaving] = useState(false);

  // Therapies Master State
  const [thSearch, setThSearch] = useState('');
  const [thCatFilter, setThCatFilter] = useState<'all' | TherapyCategory>('all');
  const [therapySheetOpen, setTherapySheetOpen] = useState(false);
  const [editingTherapy, setEditingTherapy] = useState<TherapyMaster | null>(null);
  const [thSr, setThSr] = useState('');
  const [thName, setThName] = useState('');
  const [thCat, setThCat] = useState<TherapyCategory>('short');
  const [thPerf, setThPerf] = useState<PerformedBy>('therapist');
  const [thDur, setThDur] = useState('25');
  const [thRate, setThRate] = useState('60');
  const [thActive, setThActive] = useState(true);
  const [thImageUrl, setThImageUrl] = useState('');
  const [thPhotoUploading, setThPhotoUploading] = useState(false);
  const [thSummary, setThSummary] = useState('');
  const [thDefaultOil, setThDefaultOil] = useState('');
  const [thDefaultItems, setThDefaultItems] = useState<RequiredItem[]>([]);
  const [thDefaultInstructions, setThDefaultInstructions] = useState('');
  const [thSyncActive, setThSyncActive] = useState(false);

  // Bulk Import Sheet
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsv, setBulkCsv] = useState('');

  function showToast(type: 'ok' | 'warn', msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  }

  const hospitalStaff = useMemo(
    () => snapshot.users.filter((u) => u.hospital_id === hospitalId),
    [snapshot.users, hospitalId]
  );
  const hasExistingAdmin = useMemo(
    () => hospitalStaff.some((u) => u.role === 'admin' && u.is_active),
    [hospitalStaff]
  );
  const activeDoctorsCount = Math.max(
    1,
    hospitalStaff.filter((u) => u.role === 'doctor' && u.is_active).length
  );

  const hospitalHolidays = useMemo(
    () =>
      snapshot.holidays
        .filter((h) => h.hospital_id === hospitalId)
        .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)),
    [snapshot.holidays, hospitalId]
  );

  const hospitalTherapies = useMemo(
    () =>
      snapshot.therapies
        .filter((t) => t.hospital_id === hospitalId)
        .filter((t) => (thCatFilter === 'all' ? true : t.category === thCatFilter))
        .filter((t) =>
          thSearch.trim()
            ? t.name.toLowerCase().includes(thSearch.toLowerCase()) ||
              String(t.sr_no) === thSearch.trim()
            : true
        )
        .sort((a, b) => a.sr_no - b.sr_no),
    [snapshot.therapies, hospitalId, thCatFilter, thSearch]
  );

  const hospitalAuditLogs = useMemo(
    () => snapshot.auditLogs.filter((a) => a.hospital_id === hospitalId),
    [snapshot.auditLogs, hospitalId]
  );

  const activeDoctorsList = useMemo(
    () => hospitalStaff.filter((u) => u.role === 'doctor' && u.is_active),
    [hospitalStaff]
  );

  const activeTherapistsList = useMemo(
    () => hospitalStaff.filter((u) => u.role === 'therapist' && u.is_active),
    [hospitalStaff]
  );

  const addedTherapistCounts = useMemo(
    () => getAddedTherapistCounts(snapshot.users, hospitalId),
    [snapshot.users, hospitalId]
  );

  const calWorkingSummary = useMemo(
    () => computeMonthlyWorkingDays(holCalMonth, hospitalId, snapshot.holidays),
    [holCalMonth, hospitalId, snapshot.holidays]
  );

  const calSavedHolidayMap = useMemo(() => {
    const map = new Map<string, (typeof hospitalHolidays)[number]>();
    for (const h of hospitalHolidays) {
      if (h.holiday_date.startsWith(holCalMonth)) {
        map.set(h.holiday_date, h);
      }
    }
    return map;
  }, [hospitalHolidays, holCalMonth]);

  const calMonthCells = useMemo(() => {
    const [yStr, mStr] = holCalMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const firstDow = new Date(year, month - 1, 1).getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const cells: { iso: string; day: number; isSunday: boolean }[] = [];
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSunday = new Date(year, month - 1, d).getDay() === 0;
      cells.push({ iso, day: d, isSunday });
    }
    return { firstDow, cells };
  }, [holCalMonth]);

  function handleTimingMonthChange(nextM: string) {
    setTimingMonth(nextM);
    const hrs = getHospitalHoursForMonth(hospitalId, nextM, snapshot.hospitalTimings);
    setOpenTimeInput(hrs.openTime);
    setCloseTimeInput(hrs.closeTime);
  }

  async function handleSaveMonthlyTiming(e: React.FormEvent) {
    e.preventDefault();
    try {
      await upsertHospitalTiming({
        hospitalId,
        monthKey: timingMonth,
        openTime: openTimeInput,
        closeTime: closeTimeInput,
        actor: user,
      });
      await onRefresh();
      showToast(
        'ok',
        `${formatMonthLabel(timingMonth)} hospital hours saved: ${formatTime12h(openTimeInput)} – ${formatTime12h(closeTimeInput)}.`
      );
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Failed to save timings');
    }
  }

  async function handleSaveHospitalAndCapacity(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateHospitalProfile(hospitalId, {
        name: hospName,
        district: hospDistrict,
        address: hospAddress,
      });
      await updateSystemSettings(
        hospitalId,
        {
          active_male_therapists: addedTherapistCounts.male,
          active_female_therapists: addedTherapistCounts.female,
          working_days_per_month: calWorkingSummary.workingDays,
          daily_working_minutes_per_therapist: Math.max(
            60,
            Math.min(720, Number(dailyWorkMins) || DEFAULT_DAILY_WORKING_MINUTES)
          ),
          transition_gap_minutes: Math.max(
            0,
            Math.min(30, Number(transitionGapMins) ?? DEFAULT_TRANSITION_GAP_MINUTES)
          ),
          enable_max_long_cap: enableMaxLongCap,
          max_long_therapies_per_therapist_per_day: Math.max(
            1,
            Number(maxLongPerDay) || DEFAULT_MAX_LONG_CAP
          ),
        },
        user
      );
      await onRefresh();
      showToast('ok', 'Hospital profile & therapist-synced capacity rules saved.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleHospitalLogoUpload(file: File) {
    try {
      const url = await uploadAssetFile('hospital-logos', file, `hosp-${hospitalId}`);
      await updateHospitalProfile(hospitalId, { logo_url: url });
      await onRefresh();
      showToast('ok', 'Hospital logo updated.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Logo upload failed');
    }
  }

  function openNewStaff() {
    setEditingStaffId(undefined);
    setStName('');
    setStMobile('');
    setStPin('1234');
    setStRole('therapist');
    setStGender('male');
    setStDesignation('MO');
    setStPhotoUrl(null);
    setStCanRegister(false);
    setStActive(true);
    setStaffSheetOpen(true);
  }

  function openEditStaff(u: User) {
    setEditingStaffId(u.id);
    setStName(u.name);
    setStMobile(u.mobile);
    setStPin(u.pin);
    setStRole(u.role);
    setStGender(u.gender);
    setStDesignation(u.designation === 'SMO' ? 'SMO' : 'MO');
    setStPhotoUrl(u.photo_url ?? null);
    setStCanRegister(Boolean(u.can_register_patients) || u.role === 'nodal');
    setStActive(u.is_active);
    setStaffSheetOpen(true);
  }

  async function handleStaffPhotoChange(file: File) {
    try {
      const url = await uploadAssetFile('therapist-photos', file, `staff-${hospitalId}`);
      setStPhotoUrl(url);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Photo upload failed');
    }
  }

  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveStaffUser({
        id: editingStaffId,
        hospital_id: hospitalId,
        name: stName,
        mobile: stMobile,
        pin: stPin,
        role: stRole,
        gender: stRole === 'doctor' ? 'na' : stGender,
        designation: stRole === 'doctor' ? (stDesignation || 'MO') : '',
        photo_url: stPhotoUrl,
        can_register_patients: stRole === 'nodal' || (stRole !== 'admin' && stCanRegister),
        is_active: stActive,
      });
      await onRefresh();
      setStaffSheetOpen(false);
      showToast('ok', 'Staff account saved.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Save failed');
    }
  }

  function openChangePinModal(target: User) {
    setPinTargetUser(target);
    setNewPinValue(target.pin);
  }

  async function submitPinValue(target: User, pinVal: string, labelVerb: string) {
    setPinSaving(true);
    try {
      await updateUserPin({
        targetUserId: target.id,
        targetUserName: target.name,
        newPin: pinVal,
        hospitalId,
        actor: user,
      });
      await onRefresh();
      if (target.id === user.id) {
        setOwnPinValue(pinVal);
      }
      const changedName = target.id === user.id ? 'your Admin account' : target.name;
      setPinTargetUser(null);
      showToast('ok', `4-digit PIN ${labelVerb} (${pinVal}) for ${changedName}.`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to update PIN');
    } finally {
      setPinSaving(false);
    }
  }

  async function handleSaveTargetPin(e: React.FormEvent) {
    e.preventDefault();
    if (!pinTargetUser) return;
    await submitPinValue(pinTargetUser, newPinValue, 'updated');
  }

  async function handleSaveOwnPin(e: React.FormEvent) {
    e.preventDefault();
    setOwnPinSaving(true);
    try {
      await updateUserPin({
        targetUserId: user.id,
        targetUserName: user.name,
        newPin: ownPinValue,
        hospitalId,
        actor: user,
      });
      await onRefresh();
      showToast('ok', 'Your Admin login PIN has been updated.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Unable to update your PIN');
    } finally {
      setOwnPinSaving(false);
    }
  }

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    try {
      await addHoliday(hospitalId, holDate, holName);
      setHolDate('');
      setHolName('');
      await onRefresh();
      showToast('ok', 'Holiday added and working days recalculated.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Could not add holiday');
    }
  }

  function toggleCalendarDateSelection(iso: string) {
    setCalSelectedDates((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort()
    );
  }

  async function handleBatchAddCalendarHolidays() {
    if (calSelectedDates.length === 0) return;
    setCalSaving(true);
    try {
      const occasion = calOccasion.trim() || 'Gazetted Hospital Holiday';
      await batchUpsertHolidays(
        hospitalId,
        calSelectedDates.map((d) => ({ holidayDate: d, occasionName: occasion })),
        user
      );
      const count = calSelectedDates.length;
      setCalSelectedDates([]);
      await onRefresh();
      showToast(
        'ok',
        `${count} Gazetted Holiday${count > 1 ? 's' : ''} saved & working days auto-recalculated.`
      );
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Could not save calendar holidays');
    } finally {
      setCalSaving(false);
    }
  }

  async function handleConfirmDeleteStaff() {
    if (!deletingStaffTarget) return;
    setStaffDeleting(true);
    try {
      await deleteStaffUser({
        staffId: deletingStaffTarget.id,
        staffName: deletingStaffTarget.name,
        staffRole: deletingStaffTarget.role,
        hospitalId,
        actor: user,
      });
      const removedName = deletingStaffTarget.name;
      setDeletingStaffTarget(null);
      await onRefresh();
      showToast('ok', `${removedName} deleted & hospital therapy capacity recalculated.`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Could not delete staff member');
    } finally {
      setStaffDeleting(false);
    }
  }

  async function handleUploadGalleryPhoto(e: React.FormEvent) {
    e.preventDefault();
    if (!galFile || !galTitle.trim()) return;
    setGalSaving(true);
    try {
      const imageUrl = await uploadAssetFile('panchakarma-gallery', galFile, `gal-${hospitalId}`);
      await addGalleryPhoto({
        hospitalId,
        title: galTitle,
        caption: galCaption,
        imageUrl,
      });
      setGalTitle('');
      setGalCaption('');
      setGalFile(null);
      await onRefresh();
      showToast('ok', 'Panchakarma photo published to Public Home Page.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setGalSaving(false);
    }
  }

  function handleThDurationChange(nextVal: string) {
    const prevNum = Number(thDur) || 0;
    const nextNum = Number(nextVal) || 0;
    setThDur(nextVal);
    if (nextNum >= 30) {
      setThCat('long');
    } else if (prevNum >= 30 && nextNum > 0 && nextNum < 30) {
      setThCat('short');
    }
  }

  function openEditTherapy(t?: TherapyMaster) {
    if (t) {
      setEditingTherapy(t);
      setThSr(String(t.sr_no));
      setThName(t.name);
      setThCat(enforceDurationCategory(t.duration_minutes, t.category));
      setThPerf(t.performed_by);
      setThDur(String(t.duration_minutes));
      setThRate(String(t.rate));
      setThActive(t.is_active);
      const bp = getTherapyBlueprint(t.name, t);
      setThImageUrl(t.image_url || '');
      setThSummary(bp.summary);
      setThDefaultOil(bp.defaultOil);
      setThDefaultItems(bp.items);
      setThDefaultInstructions(bp.defaultInstructions);
      setThSyncActive(false);
    } else {
      setEditingTherapy(null);
      const nextSr =
        Math.max(0, ...snapshot.therapies.filter((x) => x.hospital_id === hospitalId).map((x) => x.sr_no)) + 1;
      setThSr(String(nextSr));
      setThName('');
      setThCat('short');
      setThPerf('therapist');
      setThDur('15');
      setThRate('60');
      setThActive(true);
      setThImageUrl('');
      setThSummary('');
      setThDefaultOil('');
      setThDefaultItems([]);
      setThDefaultInstructions('');
      setThSyncActive(false);
    }
    setTherapySheetOpen(true);
  }

  async function handleSaveTherapy(e: React.FormEvent) {
    e.preventDefault();
    try {
      const durationMinutes = Math.max(5, Number(thDur) || 20);
      await upsertTherapy({
        id: editingTherapy?.id,
        hospital_id: hospitalId,
        sr_no: Number(thSr) || 96,
        name: thName.trim(),
        category: enforceDurationCategory(durationMinutes, thCat),
        performed_by: thPerf,
        duration_minutes: durationMinutes,
        rate: Math.max(0, Number(thRate) || 0),
        is_active: thActive,
        image_url: thImageUrl.trim(),
        therapy_summary: thSummary.trim(),
        default_oil: thDefaultOil.trim(),
        default_required_items: thDefaultItems,
        default_instructions: thDefaultInstructions.trim(),
      });
      if (editingTherapy?.id && thSyncActive) {
        await syncTherapyDefaultsToActiveReferrals({
          therapyId: editingTherapy.id,
          hospitalId,
          prescribedOil: thDefaultOil.trim(),
          requiredItems: thDefaultItems,
          patientInstructions: thDefaultInstructions.trim(),
        });
      }
      await onRefresh();
      setTherapySheetOpen(false);
      showToast(
        'ok',
        thSyncActive
          ? 'Therapy updated uniformly across hospital & active patients.'
          : 'Master therapy & uniform defaults saved.'
      );
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    try {
      const lines = bulkCsv
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const nextBaseSr =
        Math.max(0, ...snapshot.therapies.filter((x) => x.hospital_id === hospitalId).map((x) => x.sr_no)) + 1;

      const parsed = lines.map((line, i) => {
        const parts = line.split(',').map((p) => p.trim());
        const name = parts[0];
        const rawCat = (parts[1] ?? '').toLowerCase();
        const duration_minutes = Number(parts[3]) || 30;
        const parsedCategory: TherapyCategory =
          rawCat === 'long' ? 'long' : rawCat === 'short' ? 'short' : duration_minutes >= 30 ? 'long' : 'short';
        const category = enforceDurationCategory(duration_minutes, parsedCategory);
        const rawPerf = (parts[2] ?? '').toLowerCase();
        const performed_by: PerformedBy =
          rawPerf === 'doctor_supervision' || rawPerf.includes('supervis')
            ? 'doctor_supervision'
            : rawPerf === 'doctor' || rawCat === 'doctor_procedure'
              ? 'doctor'
              : 'therapist';
        const rate = Number(parts[4]) || 0;
        return {
          sr_no: nextBaseSr + i,
          name,
          category,
          performed_by,
          duration_minutes,
          rate,
          is_active: true,
        };
      });

      if (parsed.length === 0) throw new Error('Paste at least 1 CSV line');
      await bulkImportTherapies(hospitalId, parsed);
      await onRefresh();
      setBulkOpen(false);
      setBulkCsv('');
      showToast('ok', `Imported ${parsed.length} therapies.`);
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Import failed');
    }
  }

  const effectiveDailyMins = Math.max(
    60,
    Math.min(720, Number(dailyWorkMins) || DEFAULT_DAILY_WORKING_MINUTES)
  );
  const effectiveTransitionMins = Math.max(
    0,
    Math.min(30, Number(transitionGapMins) ?? DEFAULT_TRANSITION_GAP_MINUTES)
  );
  const mMonthlyMins = addedTherapistCounts.male * effectiveDailyMins * calWorkingSummary.workingDays;
  const fMonthlyMins = addedTherapistCounts.female * effectiveDailyMins * calWorkingSummary.workingDays;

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

      {/* iOS Scrollable Section Pills (1 Hospital = 1 Admin) */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'capacity', label: 'Capacity', icon: Settings2 },
            { id: 'staff', label: `Staff (${hospitalStaff.length})`, icon: UserPlus },
            { id: 'holidays', label: `Holidays (${hospitalHolidays.length})`, icon: CalendarOff },
            { id: 'therapies', label: `Therapies (${hospitalTherapies.length})`, icon: ListChecks },
            { id: 'gallery', label: 'Photos', icon: ImagePlus },
            { id: 'audit', label: 'Audit', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                active
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200/80'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Section 1: Hospital Profile & Dynamic Capacity */}
      {section === 'capacity' && (
        <div className="space-y-4">
          {/* Month-Wise Hospital Operating Hours (Admin Only) */}
          <form onSubmit={handleSaveMonthlyTiming} className="ios-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-bold text-slate-900">
                  Monthly Hospital Timings • मासिक समय सारिणी
                </h3>
                <p className="text-[11px] text-slate-500">
                  Oct–Feb default 9:00 AM–3:00 PM • Mar–Sep default 8:00 AM–2:00 PM (Extendable)
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 shrink-0">
                {effectiveMonthHours.isCustom ? 'Custom' : 'Seasonal'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Month</label>
                <input
                  type="month"
                  value={timingMonth}
                  onChange={(e) => handleTimingMonthChange(e.target.value)}
                  className="w-full h-10 px-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Open</label>
                <input
                  type="time"
                  required
                  value={openTimeInput}
                  onChange={(e) => setOpenTimeInput(e.target.value)}
                  className="w-full h-10 px-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Close</label>
                <input
                  type="time"
                  required
                  value={closeTimeInput}
                  onChange={(e) => setCloseTimeInput(e.target.value)}
                  className="w-full h-10 px-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 h-10 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                Save / Extend Month Hours
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = Number(timingMonth.split('-')[1] || 1);
                  setOpenTimeInput(m >= 3 && m <= 9 ? '08:00' : '09:00');
                  setCloseTimeInput(m >= 3 && m <= 9 ? '14:00' : '15:00');
                }}
                className="px-3 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
              >
                Seasonal Default
              </button>
            </div>
          </form>

          {/* Doctor-Wise & Therapist-Wise Monthly Quota Overview for Admin */}
          <div className="ios-card p-4 space-y-3">
            <h3 className="text-[14px] font-bold text-slate-900">
              Doctor Quota &amp; Therapist Activity ({formatMonthLabel(currentMonth)})
            </h3>
            {activeDoctorsList.length === 0 ? (
              <p className="text-xs text-slate-500">Add Doctors in Staff tab to track quotas.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                {activeDoctorsList.map((doc) => {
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
                    <div key={doc.id} className="p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>{doc.name}</span>
                        <span className="text-teal-800 tabular-nums">
                          {q.totalReferredPatients} refs • {q.doctorProceduresCount} doc procs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 tabular-nums">
                        Male: {formatMinutesAsHours(q.malePool.usedMinutesByDoctor)}/
                        {formatMinutesAsHours(q.malePool.perDoctorMinutesQuota)} • Female:{' '}
                        {formatMinutesAsHours(q.femalePool.usedMinutesByDoctor)}/
                        {formatMinutesAsHours(q.femalePool.perDoctorMinutesQuota)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTherapistsList.length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                {activeTherapistsList.map((th) => {
                  const completed = snapshot.sessions.filter(
                    (s) =>
                      s.hospital_id === hospitalId &&
                      s.performed_by_user_id === th.id &&
                      s.status === 'completed' &&
                      s.scheduled_date.startsWith(currentMonth)
                  );
                  const rev = completed.reduce((sum, s) => sum + s.daily_fee_amount, 0);
                  return (
                    <div key={th.id} className="p-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        {th.name} ({th.gender === 'male' ? 'M' : 'F'})
                      </span>
                      <span className="font-semibold text-emerald-800 tabular-nums">
                        {completed.length} done • ₹{rev.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        <form onSubmit={handleSaveHospitalAndCapacity} className="space-y-4">
          <div className="ios-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-teal-700" />
                Hospital Profile
              </h3>
              <label className="text-xs font-bold text-teal-700 cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleHospitalLogoUpload(f);
                  }}
                />
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Hospital Name
              </label>
              <input
                type="text"
                value={hospName}
                onChange={(e) => setHospName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  District • जिला
                </label>
                <select
                  value={hospDistrict}
                  onChange={(e) => setHospDistrict(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium"
                >
                  <option value="">-- Select District --</option>
                  {hospDistrict && !UTTARAKHAND_DISTRICTS.includes(hospDistrict) && (
                    <option value={hospDistrict}>{hospDistrict}</option>
                  )}
                  {UTTARAKHAND_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={hospAddress}
                  onChange={(e) => setHospAddress(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="ios-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-slate-900">
                Dynamic Therapist Capacity &amp; Auto-Quota Rules
              </h3>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  addedTherapistCounts.total > 0
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-rose-50 text-rose-800'
                }`}
              >
                {addedTherapistCounts.total} Active Therapists
              </span>
            </div>

            {addedTherapistCounts.total === 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    0 Therapists Added — Hospital Capacity is Currently 0
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    जब तक Admin कम से कम 1 सक्रिय थेरेपिस्ट (Staff tab) ऐड नहीं करेगा, तब तक अस्पताल की थेरेपी क्षमता 0 रहेगी और Registration Nodal या Therapist कोई नया मरीज़ / थेरेपी शेड्यूल नहीं कर पाएगा।
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase">
                  Male Therapists
                </p>
                <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {addedTherapistCounts.male}
                </p>
                <p className="text-[10px] text-slate-500">Auto from Staff</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase">
                  Female Therapists
                </p>
                <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {addedTherapistCounts.female}
                </p>
                <p className="text-[10px] text-slate-500">Auto from Staff</p>
              </div>
              <div className="rounded-xl bg-teal-50/70 border border-teal-200 px-3 py-2">
                <p className="text-[10px] font-semibold text-teal-800 uppercase">
                  Working Days
                </p>
                <p className="text-lg font-extrabold text-teal-900 tabular-nums mt-0.5">
                  {calWorkingSummary.workingDays}
                </p>
                <p className="text-[10px] text-teal-700 tabular-nums">
                  {formatMonthLabel(holCalMonth)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Daily Mins / Therapist (Default 360)
                </label>
                <input
                  type="number"
                  min={60}
                  max={720}
                  value={dailyWorkMins}
                  onChange={(e) => setDailyWorkMins(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Transition Gap / Visit (Default 5m)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={transitionGapMins}
                  onChange={(e) => setTransitionGapMins(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Optional Fatigue Safety Cap on Heavy / Long Therapies
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Optionally limit max Long therapies per therapist/day without wasting remaining minutes for Short therapies.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enableMaxLongCap}
                  onChange={(e) => setEnableMaxLongCap(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 shrink-0"
                />
              </label>
              {enableMaxLongCap && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Max Long Therapies / Therapist / Day (Default 8)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={maxLongPerDay}
                    onChange={(e) => setMaxLongPerDay(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm font-bold tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl bg-teal-50 border border-teal-200/70 p-3 text-xs text-teal-950 space-y-1 tabular-nums">
              <p className="font-bold">
                Time-Bucket Rule: {effectiveDailyMins}m ({formatMinutesAsHours(effectiveDailyMins)})/day per Therapist • +{effectiveTransitionMins}m gap added once per patient visit
              </p>
              <p className="text-[11px] text-teal-800">
                Equal auto-split across {activeDoctorsCount} Active Doctors ({calWorkingSummary.workingDays} working days in {formatMonthLabel(holCalMonth)}):
              </p>
              <p>
                • Male Pool: {formatMinutesAsHours(mMonthlyMins)}/mo →{' '}
                <strong>{formatMinutesAsHours(Math.floor(mMonthlyMins / activeDoctorsCount))}</strong> per Doctor
              </p>
              <p>
                • Female Pool: {formatMinutesAsHours(fMonthlyMins)}/mo →{' '}
                <strong>{formatMinutesAsHours(Math.floor(fMonthlyMins / activeDoctorsCount))}</strong> per Doctor
              </p>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
            >
              Save Hospital &amp; Quota Settings
            </button>
          </div>
        </form>

        {/* Interactive Monthly Working Days & Gazetted Holiday Calendar inside Settings */}
        <div className="ios-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-teal-700" />
                Monthly Working Days &amp; Gazetted Holidays
              </h3>
              <p className="text-[11px] text-slate-500">
                Sundays auto-removed • Click dates to mark &amp; save as Gazetted Holidays (tap saved dates to remove)
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2">
            <button
              type="button"
              onClick={() => {
                setHolCalMonth(getPreviousMonthKey(holCalMonth));
                setCalSelectedDates([]);
              }}
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
              aria-label="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center">
              <p className="text-xs font-extrabold text-slate-900">
                {formatMonthLabel(holCalMonth)}
              </p>
              <p className="text-[11px] font-semibold text-teal-800 tabular-nums">
                {calWorkingSummary.totalDaysInMonth} Days − {calWorkingSummary.sundaysCount} Sun −{' '}
                {calWorkingSummary.gazettedHolidaysCount} Holidays ={' '}
                <strong>{calWorkingSummary.workingDays} Working Days</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setHolCalMonth(getNextMonthKey(holCalMonth));
                setCalSelectedDates([]);
              }}
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
              aria-label="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
              <div
                key={d}
                className={`text-[10px] font-bold py-1 ${
                  idx === 0 ? 'text-rose-600' : 'text-slate-500'
                }`}
              >
                {d}
              </div>
            ))}
            {Array.from({ length: calMonthCells.firstDow }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {calMonthCells.cells.map((cell) => {
              const savedHol = calSavedHolidayMap.get(cell.iso);
              const isSelected = calSelectedDates.includes(cell.iso);

              if (cell.isSunday) {
                return (
                  <div
                    key={cell.iso}
                    title="Sunday (Auto Off)"
                    className="h-10 rounded-xl bg-rose-50/70 border border-rose-100 flex flex-col items-center justify-center text-[11px] font-bold text-rose-400 tabular-nums cursor-not-allowed"
                  >
                    <span>{cell.day}</span>
                    <span className="text-[8px] font-semibold leading-none">Sun</span>
                  </div>
                );
              }

              if (savedHol) {
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    title={`Saved Holiday: ${savedHol.occasion_name} — Click to remove`}
                    onClick={async () => {
                      await deleteHoliday(savedHol.id, hospitalId, holCalMonth);
                      await onRefresh();
                      showToast(
                        'ok',
                        `Removed ${savedHol.occasion_name} (${formatDisplayDate(cell.iso)}).`
                      );
                    }}
                    className="h-10 rounded-xl bg-amber-100 hover:bg-rose-100 border border-amber-300 hover:border-rose-300 flex flex-col items-center justify-center text-[11px] font-extrabold text-amber-950 hover:text-rose-900 tabular-nums transition-colors"
                  >
                    <span>{cell.day}</span>
                    <span className="text-[8px] font-bold leading-none">Hol ×</span>
                  </button>
                );
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => toggleCalendarDateSelection(cell.iso)}
                  className={`h-10 rounded-xl border flex flex-col items-center justify-center text-xs font-bold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-teal-700 text-white border-teal-800 shadow-xs'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <span>{cell.day}</span>
                  {isSelected && <span className="text-[8px] leading-none">Mark</span>}
                </button>
              );
            })}
          </div>

          {calSelectedDates.length > 0 && (
            <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-teal-950">
                  {calSelectedDates.length} date{calSelectedDates.length > 1 ? 's' : ''} marked:{' '}
                  <span className="font-semibold tabular-nums">
                    {calSelectedDates.map((d) => d.slice(8)).join(', ')}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setCalSelectedDates([])}
                  className="text-[11px] font-bold text-slate-600 hover:text-slate-900"
                >
                  Clear
                </button>
              </div>
              <input
                type="text"
                value={calOccasion}
                onChange={(e) => setCalOccasion(e.target.value)}
                placeholder="Holiday Name (e.g. Gazetted Holiday / Diwali)"
                className="w-full h-9 px-3 rounded-lg bg-white border border-teal-200 text-xs font-semibold"
              />
              <button
                type="button"
                disabled={calSaving}
                onClick={handleBatchAddCalendarHolidays}
                className="w-full h-10 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-bold"
              >
                {calSaving
                  ? 'Saving Gazetted Holidays...'
                  : `Add All (${calSelectedDates.length}) as Gazetted Holidays`}
              </button>
            </div>
          )}

          {Array.from(calSavedHolidayMap.values()).length > 0 && (
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
              <div className="px-3 py-1.5 bg-slate-50 text-[11px] font-bold text-slate-600">
                Saved Holidays in {formatMonthLabel(holCalMonth)} (Click × to remove)
              </div>
              {Array.from(calSavedHolidayMap.values()).map((h) => (
                <div
                  key={h.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">{h.occasion_name}</span>{' '}
                    <span className="text-slate-500 tabular-nums">
                      ({formatDisplayDate(h.holiday_date)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteHoliday(h.id, hospitalId, holCalMonth);
                      await onRefresh();
                      showToast('ok', `Removed holiday ${h.occasion_name}.`);
                    }}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Remove Holiday"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Admin Own Account PIN Update */}
        <form onSubmit={handleSaveOwnPin} className="ios-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-teal-700" />
              Change My Admin PIN • अपना एडमिन पिन बदलें
            </h3>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {user.mobile}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              inputMode="numeric"
              minLength={4}
              maxLength={4}
              pattern="\d{4}"
              required
              value={ownPinValue}
              onChange={(e) => setOwnPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="New 4-Digit PIN"
              className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
            />
            <button
              type="submit"
              disabled={ownPinSaving || !/^\d{4}$/.test(ownPinValue)}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold shrink-0"
            >
              {ownPinSaving ? 'Saving...' : 'Update My PIN'}
            </button>
          </div>
        </form>
        </div>
      )}

      {/* Section 2: Staff Management & Therapist Photos */}
      {section === 'staff' && (
        <div className="space-y-3">
          <div className="ios-card p-3 flex items-center justify-between gap-3 bg-teal-50/60 border-teal-200/70">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 truncate">
                My Admin Account ({user.name})
              </p>
              <p className="text-[11px] text-slate-600 tabular-nums">
                Mobile: {user.mobile} • Current PIN: {user.pin}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openChangePinModal(user)}
              className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Change My PIN
            </button>
          </div>

          <button
            type="button"
            onClick={openNewStaff}
            className="w-full h-11 rounded-2xl bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add Staff (Doctor / Therapist / In-Charge / DAUO)
          </button>

          <div className="ios-card divide-y divide-slate-100">
            {hospitalStaff.map((st) => (
              <div
                key={st.id}
                className="w-full p-3.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={st.name} photoUrl={st.photo_url} size="md" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-slate-900 truncate">
                      {st.name}{' '}
                      {st.id === user.id && (
                        <span className="text-[10px] font-bold text-teal-700">(You)</span>
                      )}{' '}
                      {!st.is_active && (
                        <span className="text-[10px] text-rose-600">(Inactive)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {st.role === 'nodal'
                        ? 'REG NODAL'
                        : st.role === 'doctor'
                          ? `DOCTOR (${st.designation || 'MO'})`
                          : st.role.toUpperCase()}{' '}
                      {st.role !== 'doctor' ? `• ${st.gender.toUpperCase()} ` : ''}• {st.mobile} • PIN:{st.pin}
                      {st.role !== 'therapist' &&
                        st.role !== 'admin' &&
                        (st.role === 'nodal' || st.can_register_patients) && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 font-bold">
                            Reg Nodal ✓
                          </span>
                        )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openChangePinModal(st)}
                    className="h-8 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    PIN / Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditStaff(st)}
                    className="h-8 px-2.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold"
                  >
                    Edit
                  </button>
                  {st.id !== user.id && (
                    <button
                      type="button"
                      onClick={() => setDeletingStaffTarget(st)}
                      className="h-8 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center"
                      title={`Delete ${st.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 3: Gazetted Holiday Calendar */}
      {section === 'holidays' && (
        <div className="space-y-3">
          <form onSubmit={handleAddHoliday} className="ios-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Add Gazetted Holiday (Auto-Skipped by Scheduler)
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold tabular-nums"
              />
              <select
                required
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                className="h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
              >
                <option value="">-- Select Occasion --</option>
                <option value="Gazetted Hospital Holiday">Gazetted Hospital Holiday</option>
                <option value="Republic Day">Republic Day</option>
                <option value="Holi">Holi</option>
                <option value="Independence Day">Independence Day</option>
                <option value="Gandhi Jayanti">Gandhi Jayanti</option>
                <option value="Dussehra">Dussehra</option>
                <option value="Diwali">Diwali</option>
                <option value="Maha Shivaratri">Maha Shivaratri</option>
                <option value="Uttarakhand Foundation Day">Uttarakhand Foundation Day</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-teal-700 text-white text-xs font-bold tap-spring"
            >
              Add Holiday Date
            </button>
          </form>

          <div className="ios-card divide-y divide-slate-100">
            <div className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 bg-slate-50/70">
              Note: All Sundays are skipped automatically.
            </div>
            {hospitalHolidays.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">No Gazetted Holidays added yet.</p>
            ) : (
              hospitalHolidays.map((h) => (
                <div key={h.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{h.occasion_name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatDisplayDate(h.holiday_date)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteHoliday(h.id, hospitalId, getMonthKey(h.holiday_date));
                      await onRefresh();
                      showToast('ok', `Removed ${h.occasion_name} & recalculated working days.`);
                    }}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Section 4: Hospital Therapies Rate & Individual Duration List */}
      {section === 'therapies' && (
        <div className="space-y-3">
          <div className="ios-card p-3.5 space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={thSearch}
                  onChange={(e) => setThSearch(e.target.value)}
                  placeholder="Search therapies or add new..."
                  className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-100 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => openEditTherapy()}
                className="h-10 px-3 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="h-10 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Import
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'long', label: 'Long Therapy' },
                  { id: 'short', label: 'Short Therapy' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setThCatFilter(c.id)}
                  className={`py-1.5 rounded-lg ${
                    thCatFilter === c.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ios-card divide-y divide-slate-100">
            {hospitalTherapies.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openEditTherapy(t)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getTherapyThumbnailUrl(t.name, t.image_url)}
                    alt={t.name}
                    className="w-11 h-9 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-900 truncate">
                      {t.sr_no}. {t.name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.category === 'long'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-sky-50 text-sky-800'
                        }`}
                      >
                        {formatTherapyCategoryLabel(t.category)}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.performed_by === 'doctor'
                            ? 'bg-amber-50 text-amber-800'
                            : t.performed_by === 'doctor_supervision'
                              ? 'bg-indigo-50 text-indigo-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatPerformedByLabel(t.performed_by)}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        {t.duration_minutes} mins
                      </span>
                      {!t.is_active && (
                        <span className="text-[10px] font-bold text-rose-600">• INACTIVE</span>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    t.rate === 0 ? 'text-emerald-700' : 'text-teal-800'
                  }`}
                >
                  {t.rate === 0 ? 'Free (₹0)' : `₹${t.rate}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Section: Panchakarma Gallery Photos (for Public Home Page) */}
      {section === 'gallery' && (
        <div className="space-y-3">
          <form onSubmit={handleUploadGalleryPhoto} className="ios-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Upload Panchakarma Photo to Public Home Page
            </h3>
            <input
              type="text"
              required
              value={galTitle}
              onChange={(e) => setGalTitle(e.target.value)}
              placeholder="Title (e.g. Shirodhara Unit, Haldwani)"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={galCaption}
              onChange={(e) => setGalCaption(e.target.value)}
              placeholder="Caption (optional)"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
              <Camera className="w-4 h-4 text-slate-500" />
              <span className="truncate">
                {galFile ? galFile.name : 'Choose Panchakarma Photo (JPG/PNG)'}
              </span>
              <input
                type="file"
                accept="image/*"
                required
                className="hidden"
                onChange={(e) => setGalFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="submit"
              disabled={galSaving || !galFile}
              className="w-full h-10 rounded-xl bg-teal-700 disabled:bg-slate-200 text-white text-xs font-bold"
            >
              {galSaving ? 'Uploading...' : 'Publish Photo to Home Page'}
            </button>
          </form>

          <div className="grid grid-cols-2 gap-3">
            {snapshot.galleryPhotos.map((p) => (
              <div key={p.id} className="ios-card overflow-hidden">
                <img src={p.image_url} alt={p.title} className="w-full h-32 object-cover" />
                <div className="p-2.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 truncate">{p.title}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGalleryPhoto(p.id);
                      await onRefresh();
                    }}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 5: Audit Log */}
      {section === 'audit' && (
        <div className="ios-card divide-y divide-slate-100">
          {hospitalAuditLogs.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No audit entries yet.</p>
          ) : (
            hospitalAuditLogs.map((a) => (
              <div key={a.id} className="p-3.5 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{a.actor_name}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {new Date(a.created_at).toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-slate-700">{a.action_summary}</p>
                {a.reason && <p className="text-[11px] text-slate-500">Reason: {a.reason}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {/* Staff Editor Sheet */}
      <SheetModal
        open={staffSheetOpen}
        onClose={() => setStaffSheetOpen(false)}
        title={editingStaffId ? 'Edit Staff Member' : 'Add Staff Member'}
      >
        <form onSubmit={handleSaveStaff} className="space-y-3.5">
          <div className="flex items-center gap-3">
            <Avatar name={stName || 'Staff'} photoUrl={stPhotoUrl} size="lg" />
            <label className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
              <Camera className="w-4 h-4" />
              Upload Therapist / Staff Photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleStaffPhotoChange(f);
                }}
              />
            </label>
          </div>

          <input
            type="text"
            required
            value={stName}
            onChange={(e) => setStName(e.target.value)}
            placeholder="Full Name *"
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <input
                type="tel"
                inputMode="numeric"
                minLength={10}
                maxLength={10}
                pattern="\d{10}"
                required
                value={stMobile}
                onChange={(e) => setStMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-Digit Mobile *"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
              <span
                className={`text-[10px] font-bold mt-0.5 block ${
                  stMobile.length === 10 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {stMobile.length === 10 ? '10/10 digits ✓' : `${stMobile.length}/10 digits`}
              </span>
            </div>
            <div>
              <input
                type="text"
                inputMode="numeric"
                minLength={4}
                maxLength={4}
                pattern="\d{4}"
                required
                value={stPin}
                onChange={(e) => setStPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-Digit Login PIN *"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
              <span className="text-[10px] font-semibold text-slate-500 mt-0.5 block">
                Login PIN (4 Digits)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={stRole}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                setStRole(nextRole);
                if (nextRole === 'nodal') setStCanRegister(true);
                if (nextRole === 'admin') setStCanRegister(false);
                if (nextRole === 'doctor') {
                  setStGender('na');
                  if (!stDesignation) setStDesignation('MO');
                }
              }}
              className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
            >
              <option value="therapist">Therapist / Sahayak</option>
              <option value="nodal">Registration Nodal (पंजीकरण नोडल)</option>
              <option value="doctor">Doctor (MO / SMO)</option>
              {(!hasExistingAdmin || (editingStaffId && stRole === 'admin')) && (
                <option value="admin">Hospital Admin</option>
              )}
              <option value="incharge">Hospital In-Charge</option>
              <option value="district_officer">DAUO (District Officer)</option>
            </select>
            {stRole === 'doctor' ? (
              <select
                value={stDesignation || 'MO'}
                onChange={(e) => setStDesignation(e.target.value as 'MO' | 'SMO')}
                className="h-11 px-3 rounded-xl bg-teal-50/70 border border-teal-200 text-sm font-bold text-teal-900"
              >
                <option value="MO">MO (Medical Officer)</option>
                <option value="SMO">SMO (Senior Medical Officer)</option>
              </select>
            ) : (
              <select
                value={stGender}
                onChange={(e) => setStGender(e.target.value as 'male' | 'female' | 'na')}
                className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="na">N/A</option>
              </select>
            )}
          </div>

          {(stRole === 'doctor' || stRole === 'incharge' || stRole === 'nodal') && (
            <label className="flex items-start justify-between gap-2 p-3 rounded-xl bg-teal-50/70 border border-teal-200">
              <div>
                <span className="text-xs font-bold text-teal-950 block">
                  Registration Nodal • मरीज़ पंजीकरण अधिकार
                </span>
                <span className="text-[10.5px] text-teal-800 block mt-0.5">
                  केवल पंचकर्म सहायक और नोडल ही Register Patient देख सकेंगे (एडमिन नहीं)।
                </span>
              </div>
              <input
                type="checkbox"
                checked={stRole === 'nodal' ? true : stCanRegister}
                disabled={stRole === 'nodal'}
                onChange={(e) => setStCanRegister(e.target.checked)}
                className="w-5 h-5 accent-teal-700 shrink-0 mt-0.5"
              />
            </label>
          )}

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-bold text-slate-800">Active Staff Account</span>
            <input
              type="checkbox"
              checked={stActive}
              onChange={(e) => setStActive(e.target.checked)}
              className="w-5 h-5 accent-teal-700"
            />
          </label>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-teal-700 text-white font-bold text-sm"
          >
            Save Staff Member
          </button>
        </form>
      </SheetModal>

      {/* Therapy Master Sheet */}
      <SheetModal
        open={therapySheetOpen}
        onClose={() => setTherapySheetOpen(false)}
        title={editingTherapy ? 'Edit Master Therapy' : 'Add Master Therapy'}
      >
        <form onSubmit={handleSaveTherapy} className="space-y-3.5">
          <div className="grid grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sr No.</label>
              <input
                type="number"
                required
                value={thSr}
                onChange={(e) => setThSr(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div className="col-span-3">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Therapy Name *
              </label>
              <input
                type="text"
                required
                value={thName}
                onChange={(e) => setThName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Category
              </label>
              <select
                value={(Number(thDur) || 0) >= 30 ? 'long' : thCat}
                onChange={(e) =>
                  setThCat(
                    enforceDurationCategory(Number(thDur) || 0, e.target.value as TherapyCategory)
                  )
                }
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              >
                <option value="long">Long Therapy</option>
                <option value="short" disabled={(Number(thDur) || 0) >= 30}>
                  Short Therapy{(Number(thDur) || 0) >= 30 ? ' (Locked: 30+ min = Long)' : ''}
                </option>
              </select>
              {(Number(thDur) || 0) >= 30 && (
                <p className="text-[10px] font-semibold text-teal-700 mt-1">
                  30+ mins = Auto Long Therapy (Short disabled)
                </p>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Performed By
              </label>
              <select
                value={thPerf}
                onChange={(e) => setThPerf(e.target.value as PerformedBy)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              >
                <option value="therapist">Therapist</option>
                <option value="doctor">Doctor Only</option>
                <option value="doctor_supervision">Doctor Supervision</option>
              </select>
            </div>
          </div>

          {/* Animated Circular Touch Rotary Dialer + Exact Minutes */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2.5">
            <RotaryDurationDial
              value={Number(thDur) || 20}
              onChange={(mins) => handleThDurationChange(String(mins))}
              label="Individual Therapy Duration (min)"
            />
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
              <span className="text-[11px] font-semibold text-slate-600">
                Or type exact minutes:
              </span>
              <input
                type="number"
                min={5}
                max={240}
                required
                value={thDur}
                onChange={(e) => handleThDurationChange(e.target.value)}
                className="w-24 h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-900 tabular-nums text-center"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-semibold text-slate-500">
                Hospital Fee Rate (₹) • ₹0 = Free
              </label>
              <button
                type="button"
                onClick={() => setThRate('0')}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition-colors ${
                  Number(thRate) === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {Number(thRate) === 0 ? 'Free (₹0) ✓' : 'Set Free (₹0)'}
              </button>
            </div>
            <input
              type="number"
              min={0}
              required
              value={thRate}
              onChange={(e) => setThRate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
            />
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-bold text-slate-800">Active in Rate List</span>
            <input
              type="checkbox"
              checked={thActive}
              onChange={(e) => setThActive(e.target.checked)}
              className="w-5 h-5 accent-teal-700"
            />
          </label>

          {/* Uniform Therapy Photo Picker + Tiny Compressed Upload */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-teal-700" />
                Therapy Photo (Uniform for Patient &amp; Staff)
              </span>
              <label className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3 h-3" />
                {thPhotoUploading ? 'Uploading...' : 'Upload Small'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setThPhotoUploading(true);
                    try {
                      const tiny = await compressTherapyPhotoFile(file);
                      const uploaded = await uploadAssetFile('panchakarma-gallery', tiny, 'therapies');
                      if (uploaded) {
                        setThImageUrl(uploaded);
                        showToast('ok', 'Compressed photo uploaded (<15 KB).');
                      }
                    } finally {
                      setThPhotoUploading(false);
                    }
                  }}
                />
              </label>
            </div>

            <div className="flex items-center gap-3">
              <img
                src={getTherapyThumbnailUrl(thName || 'Therapy', thImageUrl)}
                alt={thName || 'Preview'}
                className="w-20 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
              />
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {THERAPY_PHOTO_PRESETS.map((p) => {
                  const active = (thImageUrl || getTherapyThumbnailUrl(thName)) === p.url;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={p.label}
                      onClick={() => setThImageUrl(p.url)}
                      className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                        active ? 'border-teal-700 scale-105' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={p.url} alt={p.label} className="w-11 h-8 object-cover" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Uniform Patient How-It-Works Summary */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              How Therapy Works (Shown to Patients &amp; Staff) • थेरेपी विवरण
            </label>
            <textarea
              rows={2}
              value={thSummary}
              onChange={(e) => setThSummary(e.target.value)}
              placeholder="e.g. कमर पर उड़द आटे की रिंग बनाकर गुनगुना तैल भरा जाता है..."
              className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
          </div>

          {/* Uniform Default Requirements, Oil & Instructions */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-extrabold text-slate-700">
              Uniform Therapy Requirements • डॉक्टर व थेरेपिस्ट के लिए डिफ़ॉल्ट सूची
            </p>
            <SamagriFields
              therapyName={thName || 'Therapy'}
              therapy={editingTherapy}
              prescribedOil={thDefaultOil}
              onChangeOil={setThDefaultOil}
              requiredItems={thDefaultItems}
              onChangeItems={setThDefaultItems}
              instructions={thDefaultInstructions}
              onChangeInstructions={setThDefaultInstructions}
            />
          </div>

          {editingTherapy && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950">
              <input
                type="checkbox"
                checked={thSyncActive}
                onChange={(e) => setThSyncActive(e.target.checked)}
                className="w-4 h-4 accent-amber-700 mt-0.5 shrink-0"
              />
              <span>
                <strong>Sync uniformly to active patients</strong> — Also update oil, items &amp; instructions on currently scheduled/pending referrals of this therapy.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={thPhotoUploading}
            className="w-full h-12 rounded-xl bg-teal-700 text-white font-bold text-sm"
          >
            Save Uniform Therapy Settings
          </button>
        </form>
      </SheetModal>

      {/* Quick Change Staff / Own Admin PIN Sheet */}
      <SheetModal
        open={Boolean(pinTargetUser)}
        onClose={() => setPinTargetUser(null)}
        title={
          pinTargetUser?.id === user.id
            ? 'Change My Admin PIN • अपना पिन बदलें'
            : `Change Staff PIN • ${pinTargetUser?.name ?? ''}`
        }
        subtitle={
          pinTargetUser
            ? `${pinTargetUser.role.toUpperCase()} • ${pinTargetUser.mobile}`
            : ''
        }
      >
        {pinTargetUser && (
          <form onSubmit={handleSaveTargetPin} className="space-y-4">
            <button
              type="button"
              disabled={pinSaving}
              onClick={() => submitPinValue(pinTargetUser, '1234', 'reset to default')}
              className="w-full h-11 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              1-Tap Reset PIN to Default (1234)
            </button>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">
                Or Set Custom 4-Digit Login PIN *
              </label>
              <input
                type="text"
                inputMode="numeric"
                minLength={4}
                maxLength={4}
                pattern="\d{4}"
                required
                value={newPinValue}
                onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 4321"
                className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-lg font-extrabold tracking-widest tabular-nums text-center"
              />
            </div>
            <button
              type="submit"
              disabled={pinSaving || !/^\d{4}$/.test(newPinValue)}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm"
            >
              {pinSaving ? 'Saving PIN...' : 'Save Custom 4-Digit PIN'}
            </button>
          </form>
        )}
      </SheetModal>

      {/* Delete Staff Confirmation Sheet */}
      <SheetModal
        open={Boolean(deletingStaffTarget)}
        onClose={() => setDeletingStaffTarget(null)}
        title={`Delete Staff Member • ${deletingStaffTarget?.name ?? ''}`}
        subtitle={
          deletingStaffTarget
            ? `${deletingStaffTarget.role.toUpperCase()} • ${deletingStaffTarget.mobile}`
            : ''
        }
      >
        {deletingStaffTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-950 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5 text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Permanent Staff Account Deletion
              </p>
              <p>
                Deleting <strong>{deletingStaffTarget.name}</strong> will permanently remove their login access.
                {deletingStaffTarget.role === 'therapist' &&
                  ' Hospital therapy capacity will immediately recalculate automatically (0 if no active therapists remain).'}
              </p>
              <p className="text-[11px] text-rose-800">
                Past patient referrals and completed session logs remain safely preserved.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingStaffTarget(null)}
                className="h-11 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={staffDeleting}
                onClick={handleConfirmDeleteStaff}
                className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white font-bold text-xs"
              >
                {staffDeleting ? 'Deleting...' : 'Confirm Delete Staff'}
              </button>
            </div>
          </div>
        )}
      </SheetModal>

      {/* Bulk Import Sheet */}
      <SheetModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Import Therapies (CSV)"
        subtitle="Format per line: Name, long|short, therapist|doctor|doctor_supervision, Minutes, Rate"
      >
        <form onSubmit={handleBulkImport} className="space-y-3">
          <textarea
            rows={5}
            value={bulkCsv}
            onChange={(e) => setBulkCsv(e.target.value)}
            placeholder="Kshara Vasti Special, long, therapist, 45, 150"
            className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono"
          />
          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-teal-700 text-white font-bold text-sm"
          >
            Import Therapies
          </button>
        </form>
      </SheetModal>
    </div>
  );
}
