'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarOff,
  Camera,
  Check,
  FileSpreadsheet,
  History,
  ImagePlus,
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
  formatDisplayDate,
  formatMonthLabel,
  formatTime12h,
  getHospitalHoursForMonth,
  getMonthKey,
  getTodayISO,
} from '@/lib/engine';
import { getTherapyBlueprint } from '@/lib/panchakarma-items';
import {
  addGalleryPhoto,
  addHoliday,
  bulkImportTherapies,
  bulkUpdateCategoryDuration,
  createHospitalByAdmin,
  deleteGalleryPhoto,
  deleteHoliday,
  saveStaffUser,
  syncTherapyDefaultsToActiveReferrals,
  updateHospitalProfile,
  updateSystemSettings,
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
  onSelectHospital: (hospitalId: string) => void;
  onRefresh: () => Promise<void>;
}

type AdminSection = 'capacity' | 'hospitals' | 'staff' | 'holidays' | 'therapies' | 'gallery' | 'audit';

export function AdminView({
  user,
  snapshot,
  hospitalId,
  onSelectHospital,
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
  const [maleTh, setMaleTh] = useState(String(settings?.active_male_therapists ?? 1));
  const [femaleTh, setFemaleTh] = useState(String(settings?.active_female_therapists ?? 1));
  const [workDays, setWorkDays] = useState(String(settings?.working_days_per_month ?? 24));
  const [longPerDay, setLongPerDay] = useState(String(settings?.long_per_therapist_per_day ?? 5));
  const [shortPerDay, setShortPerDay] = useState(String(settings?.short_per_therapist_per_day ?? 5));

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

  // Add Additional Hospital Sheet
  const [addHospOpen, setAddHospOpen] = useState(false);
  const [newHospName, setNewHospName] = useState('');
  const [newHospDistrict, setNewHospDistrict] = useState(hospital?.district ?? '');
  const [newHospAddress, setNewHospAddress] = useState('');
  const [newHospLogo, setNewHospLogo] = useState<File | null>(null);

  // Staff Sheet State
  const [staffSheetOpen, setStaffSheetOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | undefined>(undefined);
  const [stName, setStName] = useState('');
  const [stMobile, setStMobile] = useState('');
  const [stPin, setStPin] = useState('1234');
  const [stRole, setStRole] = useState<UserRole>('therapist');
  const [stGender, setStGender] = useState<'male' | 'female' | 'na'>('male');
  const [stPhotoUrl, setStPhotoUrl] = useState<string | null>(null);
  const [stCanRegister, setStCanRegister] = useState(false);
  const [stActive, setStActive] = useState(true);

  // Holiday State
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');

  // Gallery State
  const [galTitle, setGalTitle] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galFile, setGalFile] = useState<File | null>(null);
  const [galSaving, setGalSaving] = useState(false);

  // Therapies Master State
  const [thSearch, setThSearch] = useState('');
  const [thCatFilter, setThCatFilter] = useState<'all' | TherapyCategory>('all');
  const [bulkLongMins, setBulkLongMins] = useState('45');
  const [bulkShortMins, setBulkShortMins] = useState('20');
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

  const adminManagedHospitals = useMemo(
    () =>
      snapshot.hospitals.filter(
        (h) => h.id === user.hospital_id || h.created_by_mobile === user.mobile
      ),
    [snapshot.hospitals, user.hospital_id, user.mobile]
  );

  const hospitalStaff = useMemo(
    () => snapshot.users.filter((u) => u.hospital_id === hospitalId),
    [snapshot.users, hospitalId]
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
          active_male_therapists: Math.max(0, Number(maleTh) || 0),
          active_female_therapists: Math.max(0, Number(femaleTh) || 0),
          working_days_per_month: Math.max(1, Number(workDays) || 24),
          long_per_therapist_per_day: Math.max(1, Number(longPerDay) || 5),
          short_per_therapist_per_day: Math.max(1, Number(shortPerDay) || 5),
        },
        user
      );
      await onRefresh();
      showToast('ok', 'Hospital profile & dynamic capacity rules saved to Supabase.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleAddAdditionalHospital(e: React.FormEvent) {
    e.preventDefault();
    try {
      let logoUrl: string | null = null;
      if (newHospLogo) {
        logoUrl = await uploadAssetFile('hospital-logos', newHospLogo, 'hosp-logo');
      }
      const created = await createHospitalByAdmin({
        hospitalName: newHospName,
        district: newHospDistrict,
        address: newHospAddress,
        logoUrl,
        actor: user,
      });
      await onRefresh();
      setAddHospOpen(false);
      setNewHospName('');
      setNewHospAddress('');
      setNewHospLogo(null);
      showToast(
        'ok',
        `Request sent to Super Admin for ${created.name}. It will activate once approved.`
      );
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Failed to add hospital');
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
        gender: stGender,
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

  async function handleAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    try {
      await addHoliday(hospitalId, holDate, holName);
      setHolDate('');
      setHolName('');
      await onRefresh();
      showToast('ok', 'Holiday added to hospital calendar.');
    } catch (err) {
      showToast('warn', err instanceof Error ? err.message : 'Could not add holiday');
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

  function openEditTherapy(t?: TherapyMaster) {
    if (t) {
      setEditingTherapy(t);
      setThSr(String(t.sr_no));
      setThName(t.name);
      setThCat(t.category);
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
      setThDur('25');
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
      await upsertTherapy({
        id: editingTherapy?.id,
        hospital_id: hospitalId,
        sr_no: Number(thSr) || 96,
        name: thName.trim(),
        category: thCat,
        performed_by: thPerf,
        duration_minutes: Math.max(5, Number(thDur) || 20),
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
        const category = (parts[1] as TherapyCategory) || 'short';
        const performed_by = (parts[2] as PerformedBy) || (category === 'doctor_procedure' ? 'doctor' : 'therapist');
        const duration_minutes = Number(parts[3]) || 30;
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

  const mCap = (Number(maleTh) || 0) * (Number(longPerDay) || 5) * (Number(workDays) || 24);
  const fCap = (Number(femaleTh) || 0) * (Number(longPerDay) || 5) * (Number(workDays) || 24);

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

      {/* Active Hospital Context Banner (if Admin manages multiple hospitals) */}
      {adminManagedHospitals.length > 1 && (
        <div className="ios-card p-3 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Managing:</span>
          <select
            value={hospitalId}
            onChange={(e) => onSelectHospital(e.target.value)}
            className="flex-1 h-9 px-2.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-900"
          >
            {adminManagedHospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.district})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* iOS Scrollable Section Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'capacity', label: 'Capacity', icon: Settings2 },
            { id: 'hospitals', label: `Hospitals (${adminManagedHospitals.length})`, icon: Building2 },
            { id: 'staff', label: `Staff (${hospitalStaff.length})`, icon: UserPlus },
            { id: 'holidays', label: `Holidays (${hospitalHolidays.length})`, icon: CalendarOff },
            { id: 'therapies', label: '95 Therapies', icon: ListChecks },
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
                    snapshot.therapies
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
                        M-L: {q.maleLong.usedByDoctor}/{q.maleLong.perDoctorQuota} • M-S:{' '}
                        {q.maleShort.usedByDoctor}/{q.maleShort.perDoctorQuota} • F-L:{' '}
                        {q.femaleLong.usedByDoctor}/{q.femaleLong.perDoctorQuota} • F-S:{' '}
                        {q.femaleShort.usedByDoctor}/{q.femaleShort.perDoctorQuota}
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
            <h3 className="text-[14px] font-bold text-slate-900">
              Dynamic Therapist Capacity &amp; Auto-Quota Rules
            </h3>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Male Therapists
                </label>
                <input
                  type="number"
                  min={0}
                  value={maleTh}
                  onChange={(e) => setMaleTh(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Female Therapists
                </label>
                <input
                  type="number"
                  min={0}
                  value={femaleTh}
                  onChange={(e) => setFemaleTh(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Working Days/Mo
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={workDays}
                  onChange={(e) => setWorkDays(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Long / Therapist / Day
                </label>
                <input
                  type="number"
                  min={1}
                  value={longPerDay}
                  onChange={(e) => setLongPerDay(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Short / Therapist / Day
                </label>
                <input
                  type="number"
                  min={1}
                  value={shortPerDay}
                  onChange={(e) => setShortPerDay(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-teal-50 border border-teal-200/70 p-3 text-xs text-teal-950 space-y-1 tabular-nums">
              <p className="font-bold">Live Auto-Division Preview ({activeDoctorsCount} Active Doctors):</p>
              <p>
                • Male Pool: {mCap} Long/mo → <strong>{Math.floor(mCap / activeDoctorsCount)}</strong>{' '}
                Long/Doctor
              </p>
              <p>
                • Female Pool: {fCap} Long/mo →{' '}
                <strong>{Math.floor(fCap / activeDoctorsCount)}</strong> Long/Doctor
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
        </div>
      )}

      {/* Section: Multi-Hospital Management by Admin */}
      {section === 'hospitals' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setAddHospOpen(true)}
            className="w-full h-11 rounded-2xl bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add Another Hospital (Auto-Seeds 95 Therapies)
          </button>

          <div className="ios-card divide-y divide-slate-100">
            {adminManagedHospitals.map((h) => {
              const isSelected = h.id === hospitalId;
              const status = h.approval_status ?? 'approved';
              return (
                <button
                  key={h.id}
                  type="button"
                  disabled={status !== 'approved'}
                  onClick={() => onSelectHospital(h.id)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 disabled:opacity-70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-slate-900 truncate">{h.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      Dist. {h.district} {h.address ? `• ${h.address}` : ''}
                    </p>
                  </div>
                  {status !== 'approved' ? (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        status === 'pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {status === 'pending' ? 'Pending Approval' : 'Rejected'}
                    </span>
                  ) : isSelected ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold shrink-0">
                      <Check className="w-3.5 h-3.5" /> Active
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500 shrink-0">Switch</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section 2: Staff Management & Therapist Photos */}
      {section === 'staff' && (
        <div className="space-y-3">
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
              <button
                key={st.id}
                type="button"
                onClick={() => openEditStaff(st)}
                className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={st.name} photoUrl={st.photo_url} size="md" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-slate-900 truncate">
                      {st.name}{' '}
                      {!st.is_active && (
                        <span className="text-[10px] text-rose-600">(Inactive)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {st.role === 'nodal' ? 'REG NODAL' : st.role.toUpperCase()} •{' '}
                      {st.gender.toUpperCase()} • {st.mobile} • PIN:{st.pin}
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
                <span className="text-xs font-semibold text-teal-700 shrink-0">Edit</span>
              </button>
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
                      await deleteHoliday(h.id);
                      await onRefresh();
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

      {/* Section 4: Master 95 Therapies Rate List */}
      {section === 'therapies' && (
        <div className="space-y-3">
          {/* Quick Default Duration Bulk Control for Long vs Short Therapies */}
          <div className="ios-card p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-slate-800">
              Quick Duration &amp; Long/Short Setup (Auto-synced to Supabase)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-teal-50/70 border border-teal-200/70 p-2.5 space-y-1.5">
                <p className="text-[11px] font-bold text-teal-900">All Long Therapies</p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={bulkLongMins}
                    onChange={(e) => setBulkLongMins(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg bg-white border border-teal-200 text-xs font-bold tabular-nums"
                  />
                  <span className="text-[11px] text-teal-800">min</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await bulkUpdateCategoryDuration(hospitalId, 'long', Number(bulkLongMins) || 45);
                      await onRefresh();
                      showToast('ok', `All Long therapies set to ${bulkLongMins} mins.`);
                    }}
                    className="ml-auto px-2.5 h-8 rounded-lg bg-teal-700 text-white text-[11px] font-bold"
                  >
                    Apply
                  </button>
                </div>
              </div>
              <div className="rounded-xl bg-sky-50/70 border border-sky-200/70 p-2.5 space-y-1.5">
                <p className="text-[11px] font-bold text-sky-900">All Short Therapies</p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={90}
                    value={bulkShortMins}
                    onChange={(e) => setBulkShortMins(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg bg-white border border-sky-200 text-xs font-bold tabular-nums"
                  />
                  <span className="text-[11px] text-sky-800">min</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await bulkUpdateCategoryDuration(hospitalId, 'short', Number(bulkShortMins) || 20);
                      await onRefresh();
                      showToast('ok', `All Short therapies set to ${bulkShortMins} mins.`);
                    }}
                    className="ml-auto px-2.5 h-8 rounded-lg bg-sky-700 text-white text-[11px] font-bold"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="ios-card p-3.5 space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={thSearch}
                  onChange={(e) => setThSearch(e.target.value)}
                  placeholder="Search 95 therapies..."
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

            <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'doctor_procedure', label: 'Doctor' },
                  { id: 'long', label: 'Long' },
                  { id: 'short', label: 'Short' },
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
                            : t.category === 'short'
                              ? 'bg-sky-50 text-sky-800'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {t.performed_by === 'doctor' ? 'DOCTOR' : t.category.toUpperCase()}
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
                <span className="text-xs font-extrabold text-teal-800 tabular-nums shrink-0">
                  ₹{t.rate}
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

      {/* Add Additional Hospital Sheet */}
      <SheetModal
        open={addHospOpen}
        onClose={() => setAddHospOpen(false)}
        title="Add New Hospital"
        subtitle="Creates hospital workspace + seeds all 95 official therapies"
      >
        <form onSubmit={handleAddAdditionalHospital} className="space-y-3.5">
          <input
            type="text"
            required
            value={newHospName}
            onChange={(e) => setNewHospName(e.target.value)}
            placeholder="Hospital Name *"
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          />
          <select
            required
            value={newHospDistrict}
            onChange={(e) => setNewHospDistrict(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium"
          >
            <option value="">-- Select Uttarakhand District * --</option>
            {newHospDistrict && !UTTARAKHAND_DISTRICTS.includes(newHospDistrict) && (
              <option value={newHospDistrict}>{newHospDistrict}</option>
            )}
            {UTTARAKHAND_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newHospAddress}
            onChange={(e) => setNewHospAddress(e.target.value)}
            placeholder="Address"
            className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
          />
          <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span className="truncate">{newHospLogo ? newHospLogo.name : 'Hospital Logo (Optional)'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setNewHospLogo(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-teal-700 text-white font-bold text-sm"
          >
            Create Hospital
          </button>
        </form>
      </SheetModal>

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
                placeholder="4-Digit PIN *"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
              />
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
              }}
              className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
            >
              <option value="therapist">Therapist / Sahayak</option>
              <option value="nodal">Registration Nodal (पंजीकरण नोडल)</option>
              <option value="doctor">Doctor (AMO)</option>
              <option value="admin">Hospital Admin</option>
              <option value="incharge">Hospital In-Charge</option>
              <option value="district_officer">DAUO (District Officer)</option>
            </select>
            <select
              value={stGender}
              onChange={(e) => setStGender(e.target.value as 'male' | 'female' | 'na')}
              className="h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="na">N/A</option>
            </select>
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
                value={thCat}
                onChange={(e) => setThCat(e.target.value as TherapyCategory)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              >
                <option value="long">Long Therapy</option>
                <option value="short">Short Therapy</option>
                <option value="doctor_procedure">Doctor Procedure</option>
              </select>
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
              </select>
            </div>
          </div>

          {/* Animated Circular Touch Rotary Dialer (5-min steps) */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
            <RotaryDurationDial
              value={Number(thDur) || 20}
              onChange={(mins) => setThDur(String(mins))}
              label="Spin to Set Duration"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Fixed Rate (₹)
            </label>
            <input
              type="number"
              min={0}
              required
              value={thRate}
              onChange={(e) => setThRate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
            />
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

      {/* Bulk Import Sheet */}
      <SheetModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Import Therapies (CSV)"
        subtitle="Format per line: Name, long|short|doctor_procedure, therapist|doctor, Minutes, Rate"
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
