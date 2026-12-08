'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  ListChecks,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { formatDisplayDate } from '@/lib/engine';
import { MASTER_THERAPIES_SEED } from '@/lib/master-therapies-seed';
import { getTherapyBlueprint } from '@/lib/panchakarma-items';
import {
  reviewHospitalRequest,
  saveGlobalTherapyAndSyncAllHospitals,
  superAdminResetAdminPin,
} from '@/lib/store';
import { uploadAssetFile } from '@/lib/supabase/client';
import {
  compressTherapyPhotoFile,
  getTherapyThumbnailUrl,
  THERAPY_PHOTO_PRESETS,
} from '@/lib/therapy-images';
import {
  enforceDurationCategory,
  formatPerformedByLabel,
  formatTherapyCategoryLabel,
  GlobalTherapyCatalogItem,
  PanchkramDataSnapshot,
  PerformedBy,
  RequiredItem,
  SuperAdminSession,
  TherapyCategory,
  User,
} from '@/lib/types';
import { SamagriFields } from './SamagriEditorSheet';
import { PanchkramLogo } from './ui/PanchkramLogo';
import { RotaryDurationDial } from './ui/RotaryDurationDial';
import { SheetModal } from './ui/SheetModal';

interface SuperAdminViewProps {
  superAdmin: SuperAdminSession;
  snapshot: PanchkramDataSnapshot;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function SuperAdminView({
  superAdmin,
  snapshot,
  onRefresh,
  onLogout,
}: SuperAdminViewProps) {
  const [saTab, setSaTab] = useState<'hospitals' | 'global_therapies'>('hospitals');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);

  // Global Therapies State
  const [thSearch, setThSearch] = useState('');
  const [thCatFilter, setThCatFilter] = useState<'all' | TherapyCategory>('all');
  const [therapySheetOpen, setTherapySheetOpen] = useState(false);
  const [editingGlobal, setEditingGlobal] = useState<GlobalTherapyCatalogItem | null>(null);
  const [thSr, setThSr] = useState('');
  const [thName, setThName] = useState('');
  const [thCat, setThCat] = useState<TherapyCategory>('short');
  const [thPerf, setThPerf] = useState<PerformedBy>('therapist');
  const [thDur, setThDur] = useState('30');
  const [thRate, setThRate] = useState('0');
  const [thActive, setThActive] = useState(true);
  const [thImageUrl, setThImageUrl] = useState('');
  const [thPhotoUploading, setThPhotoUploading] = useState(false);
  const [thSummary, setThSummary] = useState('');
  const [thDefaultOil, setThDefaultOil] = useState('');
  const [thDefaultItems, setThDefaultItems] = useState<RequiredItem[]>([]);
  const [thDefaultInstructions, setThDefaultInstructions] = useState('');
  const [savingGlobal, setSavingGlobal] = useState(false);

  // Reset Hospital Admin PIN State
  const [adminPinTarget, setAdminPinTarget] = useState<{
    admin: User;
    hospitalName: string;
  } | null>(null);
  const [adminPinInput, setAdminPinInput] = useState('1234');
  const [adminPinSaving, setAdminPinSaving] = useState(false);

  const pendingHospitals = useMemo(
    () => snapshot.hospitals.filter((h) => (h.approval_status ?? 'approved') === 'pending'),
    [snapshot.hospitals]
  );

  const approvedHospitals = useMemo(
    () => snapshot.hospitals.filter((h) => (h.approval_status ?? 'approved') === 'approved'),
    [snapshot.hospitals]
  );

  const rejectedHospitals = useMemo(
    () => snapshot.hospitals.filter((h) => h.approval_status === 'rejected'),
    [snapshot.hospitals]
  );

  const effectiveGlobalCatalog: GlobalTherapyCatalogItem[] = useMemo(() => {
    const dbCatalog = snapshot.globalTherapies ?? [];
    if (dbCatalog.length > 0) return dbCatalog;
    return MASTER_THERAPIES_SEED.map((t) => ({
      id: `seed-${t.sr_no}`,
      sr_no: t.sr_no,
      name: t.name,
      category: t.category,
      performed_by: t.performed_by,
      duration_minutes: t.duration_minutes,
      rate: t.rate,
      is_active: true,
    }));
  }, [snapshot.globalTherapies]);

  const filteredGlobalTherapies = useMemo(
    () =>
      effectiveGlobalCatalog
        .filter((t) => (thCatFilter === 'all' ? true : t.category === thCatFilter))
        .filter((t) =>
          thSearch.trim()
            ? t.name.toLowerCase().includes(thSearch.toLowerCase()) ||
              String(t.sr_no) === thSearch.trim()
            : true
        )
        .sort((a, b) => a.sr_no - b.sr_no),
    [effectiveGlobalCatalog, thCatFilter, thSearch]
  );

  async function handleDecision(hospitalId: string, name: string, decision: 'approved' | 'rejected') {
    setBusyId(hospitalId);
    try {
      await reviewHospitalRequest(hospitalId, decision, superAdmin.name);
      await onRefresh();
      setToast({
        type: decision === 'approved' ? 'ok' : 'warn',
        msg:
          decision === 'approved'
            ? `${name} approved! Hospital Admin can now sign in and add staff.`
            : `${name} rejected.`,
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      setToast({
        type: 'warn',
        msg: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setBusyId(null);
    }
  }

  function openResetAdminPin(admin: User, hospitalName: string) {
    setAdminPinTarget({ admin, hospitalName });
    setAdminPinInput(admin.pin || '1234');
  }

  async function submitAdminPinReset(pinVal: string, verb: string) {
    if (!adminPinTarget) return;
    setAdminPinSaving(true);
    try {
      await superAdminResetAdminPin({
        adminUserId: adminPinTarget.admin.id,
        adminName: adminPinTarget.admin.name,
        hospitalId: adminPinTarget.admin.hospital_id,
        newPin: pinVal,
        superAdminName: superAdmin.name,
      });
      await onRefresh();
      setToast({
        type: 'ok',
        msg: `Admin PIN ${verb} (${pinVal}) for ${adminPinTarget.admin.name} (${adminPinTarget.hospitalName}).`,
      });
      setAdminPinTarget(null);
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      setToast({
        type: 'warn',
        msg: err instanceof Error ? err.message : 'Unable to reset Admin PIN',
      });
    } finally {
      setAdminPinSaving(false);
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

  function openGlobalTherapyModal(item?: GlobalTherapyCatalogItem) {
    if (item) {
      const isSeedOnly = item.id.startsWith('seed-');
      setEditingGlobal(isSeedOnly ? null : item);
      setThSr(String(item.sr_no));
      setThName(item.name);
      setThCat(enforceDurationCategory(item.duration_minutes, item.category));
      setThPerf(item.performed_by);
      setThDur(String(item.duration_minutes));
      setThRate(String(item.rate));
      setThActive(item.is_active);
      const bp = getTherapyBlueprint(item.name, {
        ...item,
        hospital_id: 'global',
      });
      setThImageUrl(item.image_url || '');
      setThSummary(bp.summary);
      setThDefaultOil(bp.defaultOil);
      setThDefaultItems(bp.items);
      setThDefaultInstructions(bp.defaultInstructions);
    } else {
      setEditingGlobal(null);
      const nextSr = Math.max(0, ...effectiveGlobalCatalog.map((x) => x.sr_no)) + 1;
      setThSr(String(nextSr));
      setThName('');
      setThCat('long');
      setThPerf('therapist');
      setThDur('30');
      setThRate('0');
      setThActive(true);
      setThImageUrl('');
      setThSummary('');
      setThDefaultOil('');
      setThDefaultItems([]);
      setThDefaultInstructions('');
    }
    setTherapySheetOpen(true);
  }

  async function handleSaveGlobalTherapy(e: React.FormEvent) {
    e.preventDefault();
    setSavingGlobal(true);
    try {
      const durationMinutes = Math.max(5, Number(thDur) || 30);
      await saveGlobalTherapyAndSyncAllHospitals({
        id: editingGlobal?.id,
        previousName: editingGlobal?.name,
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
      await onRefresh();
      setTherapySheetOpen(false);
      setToast({
        type: 'ok',
        msg: `"${thName.trim()}" (${thDur} mins) saved globally & synced to all hospitals!`,
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      setToast({
        type: 'warn',
        msg: err instanceof Error ? err.message : 'Unable to save global therapy',
      });
    } finally {
      setSavingGlobal(false);
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F2F4F4]">
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-black/[0.06]">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <PanchkramLogo size="sm" />
            <div>
              <p className="text-[13px] font-extrabold text-slate-900 leading-tight flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                Super Admin Console
              </p>
              <p className="text-[10px] font-semibold text-slate-500">
                Hospital Approvals &amp; Global Master Therapies
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-16 space-y-4">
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

        {/* 2-Tab Super Admin Navigation */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-2xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setSaTab('hospitals')}
            className={`h-10 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              saTab === 'hospitals' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-teal-700" />
            Hospitals ({snapshot.hospitals.length})
          </button>
          <button
            type="button"
            onClick={() => setSaTab('global_therapies')}
            className={`h-10 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              saTab === 'global_therapies' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 text-teal-700" />
            Global Therapies ({effectiveGlobalCatalog.length})
          </button>
        </div>

        {saTab === 'hospitals' && (
          <div className="space-y-5">
            {/* Overview KPI Strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="ios-card p-3.5">
                <p className="text-[10px] font-bold uppercase text-amber-700">Pending</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                  {pendingHospitals.length}
                </p>
              </div>
              <div className="ios-card p-3.5">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Approved</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                  {approvedHospitals.length}
                </p>
              </div>
              <div className="ios-card p-3.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Rejected</p>
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                  {rejectedHospitals.length}
                </p>
              </div>
            </div>

            {/* Pending Hospital Approval Requests */}
            <section className="space-y-2.5">
              <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                Pending Hospital Requests ({pendingHospitals.length})
              </h2>

              {pendingHospitals.length === 0 ? (
                <div className="ios-card p-6 text-center text-xs text-slate-500">
                  No pending hospital approval requests.
                </div>
              ) : (
                pendingHospitals.map((h) => {
                  const adminUser = snapshot.users.find(
                    (u) => u.hospital_id === h.id && u.role === 'admin'
                  );
                  const isBusy = busyId === h.id;
                  return (
                    <div key={h.id} className="ios-card p-4 border-l-4 border-l-amber-500 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {h.logo_url ? (
                            <img
                              src={h.logo_url}
                              alt={h.name}
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
                              <Building2 className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-extrabold text-slate-900 truncate">
                              {h.name}
                            </h3>
                            <p className="text-xs text-slate-600">
                              Dist. {h.district} {h.address ? `• ${h.address}` : ''}
                            </p>
                            <p className="text-[11px] font-semibold text-teal-800 mt-1 tabular-nums">
                              Admin: {adminUser?.name ?? 'Pending'} (
                              {adminUser?.mobile ?? h.created_by_mobile})
                              {adminUser ? ` • PIN:${adminUser.pin}` : ''}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              Requested {formatDisplayDate(h.created_at.slice(0, 10))}
                            </p>
                          </div>
                        </div>
                        {adminUser && (
                          <button
                            type="button"
                            onClick={() => openResetAdminPin(adminUser, h.name)}
                            className="h-8 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <KeyRound className="w-3 h-3" />
                            Reset PIN
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(h.id, h.name, 'approved')}
                          className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve Hospital
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(h.id, h.name, 'rejected')}
                          className="h-11 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>

            {/* Approved Hospitals */}
            <section className="space-y-2.5">
              <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Approved Hospitals ({approvedHospitals.length})
              </h2>
              <div className="ios-card divide-y divide-slate-100">
                {approvedHospitals.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500">No approved hospitals yet.</p>
                ) : (
                  approvedHospitals.map((h) => {
                    const staffCount = snapshot.users.filter((u) => u.hospital_id === h.id).length;
                    const refCount = snapshot.referrals.filter((r) => r.hospital_id === h.id).length;
                    const adminUser = snapshot.users.find(
                      (u) => u.hospital_id === h.id && u.role === 'admin'
                    );
                    return (
                      <div key={h.id} className="p-4 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{h.name}</p>
                          <p className="text-xs text-slate-500 flex items-center gap-2 tabular-nums flex-wrap">
                            <span>Dist. {h.district}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" /> {staffCount} staff
                            </span>
                            <span>•</span>
                            <span>{refCount} referrals</span>
                          </p>
                          {adminUser && (
                            <p className="text-[11px] font-semibold text-teal-800 mt-1 tabular-nums">
                              Admin: {adminUser.name} ({adminUser.mobile}) • PIN:{adminUser.pin}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {adminUser && (
                            <button
                              type="button"
                              onClick={() => openResetAdminPin(adminUser, h.name)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3 h-3" />
                              Reset PIN
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === h.id}
                            onClick={() => handleDecision(h.id, h.name, 'rejected')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold"
                          >
                            Suspend
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Rejected / Suspended Hospitals */}
            {rejectedHospitals.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Rejected / Suspended ({rejectedHospitals.length})
                </h2>
                <div className="ios-card divide-y divide-slate-100">
                  {rejectedHospitals.map((h) => {
                    const adminUser = snapshot.users.find(
                      (u) => u.hospital_id === h.id && u.role === 'admin'
                    );
                    return (
                      <div key={h.id} className="p-4 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-700 truncate">{h.name}</p>
                          <p className="text-xs text-slate-500">
                            Dist. {h.district}
                            {adminUser ? ` • Admin: ${adminUser.name} (${adminUser.mobile})` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {adminUser && (
                            <button
                              type="button"
                              onClick={() => openResetAdminPin(adminUser, h.name)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3 h-3" />
                              Reset PIN
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === h.id}
                            onClick={() => handleDecision(h.id, h.name, 'approved')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold"
                          >
                            Re-Approve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: Global Master Therapies (Individual Durations + Synced to All Logins) */}
        {saTab === 'global_therapies' && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-teal-50/90 border border-teal-200 px-3.5 py-2.5 text-xs text-teal-950">
              <strong>Global Master List:</strong> यहाँ जोड़ी गई नई थेरेपी और हर थेरेपी का अपना ड्यूरेशन तुरंत सभी मौजूदा व आने वाले हॉस्पिटल्स में लागू हो जाएगा।
            </div>

            <div className="ios-card p-3.5 space-y-2.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={thSearch}
                    onChange={(e) => setThSearch(e.target.value)}
                    placeholder="Search global therapies..."
                    className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-100 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => openGlobalTherapyModal()}
                  className="h-10 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Global Therapy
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
              {filteredGlobalTherapies.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openGlobalTherapyModal(t)}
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
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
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
      </main>

      {/* Global Therapy Editor Sheet */}
      <SheetModal
        open={therapySheetOpen}
        onClose={() => setTherapySheetOpen(false)}
        title={editingGlobal ? 'Edit Global Therapy (All Hospitals)' : 'Add Global Therapy (All Hospitals)'}
        subtitle="Applies to every hospital and future logins"
      >
        <form onSubmit={handleSaveGlobalTherapy} className="space-y-3.5">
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
                placeholder="e.g. Shiro Abhyanga"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Category</label>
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

          {/* Individual Therapy Duration */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2.5">
            <RotaryDurationDial
              value={Number(thDur) || 30}
              onChange={(mins) => handleThDurationChange(String(mins))}
              label="Individual Duration (min)"
            />
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
              <span className="text-[11px] font-semibold text-slate-600">Exact minutes:</span>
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
                Default Rate (₹) • ₹0 = Free
              </label>
              <button
                type="button"
                onClick={() => setThRate('0')}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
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
            <span className="text-xs font-bold text-slate-800">Active Globally</span>
            <input
              type="checkbox"
              checked={thActive}
              onChange={(e) => setThActive(e.target.checked)}
              className="w-5 h-5 accent-teal-700"
            />
          </label>

          {/* Uniform Photo */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-teal-700" />
                Therapy Photo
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
                      if (uploaded) setThImageUrl(uploaded);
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
                      className={`shrink-0 rounded-lg overflow-hidden border-2 ${
                        active ? 'border-teal-700 scale-105' : 'border-transparent opacity-75'
                      }`}
                    >
                      <img src={p.url} alt={p.label} className="w-11 h-8 object-cover" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              How Therapy Works • थेरेपी विवरण
            </label>
            <textarea
              rows={2}
              value={thSummary}
              onChange={(e) => setThSummary(e.target.value)}
              placeholder="Patient summary..."
              className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
          </div>

          <SamagriFields
            therapyName={thName || 'Therapy'}
            prescribedOil={thDefaultOil}
            onChangeOil={setThDefaultOil}
            requiredItems={thDefaultItems}
            onChangeItems={setThDefaultItems}
            instructions={thDefaultInstructions}
            onChangeInstructions={setThDefaultInstructions}
          />

          <button
            type="submit"
            disabled={savingGlobal || thPhotoUploading}
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-bold text-sm"
          >
            {savingGlobal ? 'Syncing to All Hospitals...' : 'Save & Apply to All Hospitals'}
          </button>
        </form>
      </SheetModal>

      {/* Super Admin: Reset Hospital Admin PIN Sheet */}
      <SheetModal
        open={Boolean(adminPinTarget)}
        onClose={() => setAdminPinTarget(null)}
        title={`Reset Admin PIN • ${adminPinTarget?.admin.name ?? ''}`}
        subtitle={
          adminPinTarget
            ? `${adminPinTarget.hospitalName} • ${adminPinTarget.admin.mobile}`
            : ''
        }
      >
        {adminPinTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitAdminPinReset(adminPinInput, 'updated');
            }}
            className="space-y-4"
          >
            <button
              type="button"
              disabled={adminPinSaving}
              onClick={() => submitAdminPinReset('1234', 'reset to default')}
              className="w-full h-11 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              1-Tap Reset Admin PIN to Default (1234)
            </button>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">
                Or Set Custom 4-Digit Admin PIN *
              </label>
              <input
                type="text"
                inputMode="numeric"
                minLength={4}
                maxLength={4}
                pattern="\d{4}"
                required
                value={adminPinInput}
                onChange={(e) => setAdminPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="e.g. 4321"
                className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-lg font-extrabold tracking-widest tabular-nums text-center"
              />
            </div>

            <button
              type="submit"
              disabled={adminPinSaving || !/^\d{4}$/.test(adminPinInput)}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm"
            >
              {adminPinSaving ? 'Saving PIN...' : 'Save Custom 4-Digit Admin PIN'}
            </button>
          </form>
        )}
      </SheetModal>
    </div>
  );
}
