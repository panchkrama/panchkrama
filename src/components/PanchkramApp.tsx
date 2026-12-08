'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  Camera,
  Home,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  emptySnapshot,
  getStoredPatientMobile,
  getStoredSessionUserId,
  getStoredSuperAdmin,
  isSupabaseConfigured,
  loadPatientSnapshot,
  loadPublicLandingData,
  loadSnapshot,
  loginPatientByMobile,
  setStoredPatientMobile,
  setStoredSessionUserId,
  setStoredSuperAdmin,
  updateStaffOwnPhoto,
} from '@/lib/store';
import { uploadAssetFile } from '@/lib/supabase/client';
import {
  GalleryPhoto,
  PanchkramDataSnapshot,
  PatientSessionProfile,
  SuperAdminSession,
  User,
} from '@/lib/types';
import { AdminView } from './AdminView';
import { DoctorPortalView } from './DoctorPortalView';
import { FloorPlannerView } from './FloorPlannerView';
import { HomeDashboard } from './HomeDashboard';
import { InstallAppBanner } from './InstallAppBanner';
import { LandingView } from './LandingView';
import { MessagesView } from './MessagesView';
import { PatientPortalView } from './PatientPortalView';
import { ReportsView } from './ReportsView';
import { SuperAdminView } from './SuperAdminView';
import { Avatar } from './ui/Avatar';
import { PanchkramLogo } from './ui/PanchkramLogo';

type NavTabId = 'home' | 'floor' | 'doctor' | 'chat' | 'reports' | 'admin';

export function PanchkramApp() {
  const [snapshot, setSnapshot] = useState<PanchkramDataSnapshot>(emptySnapshot());
  const [publicGallery, setPublicGallery] = useState<GalleryPhoto[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [patientSession, setPatientSession] = useState<PatientSessionProfile | null>(null);
  const [superAdminSession, setSuperAdminSession] = useState<SuperAdminSession | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('home');
  const [hospitalFilter, setHospitalFilter] = useState<string>('ALL_DISTRICT');
  const [dismissedOrderIds, setDismissedOrderIds] = useState<string[]>([]);
  const [urlPrefill, setUrlPrefill] = useState<{
    loginType?: 'patient' | 'user';
    mobile?: string;
  }>({});
  const [loading, setLoading] = useState(true);

  const refreshData = useCallback(async () => {
    const data = await loadSnapshot();
    setSnapshot(data);
    setPublicGallery(data.galleryPhotos);
    const savedId = getStoredSessionUserId();
    if (savedId) {
      const found = data.users.find((u) => u.id === savedId && u.is_active) ?? null;
      setCurrentUser(found);
      if (found) {
        setHospitalFilter((prev) =>
          found.role === 'district_officer' ? prev : found.hospital_id
        );
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    let cancelled = false;

    async function init() {
      try {
        const savedUserId = getStoredSessionUserId();
        const savedPatientMobile = getStoredPatientMobile();
        const savedSuperAdmin = getStoredSuperAdmin();
        const urlParams =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlPortal = urlParams?.get('portal');
        const urlMobile = (urlParams?.get('mobile') ?? '').replace(/\D/g, '').slice(-10);

        if (
          urlPortal === 'patient' &&
          urlMobile.length === 10 &&
          isSupabaseConfigured()
        ) {
          const patRes = await loginPatientByMobile(urlMobile);
          if (!cancelled && patRes.patient) {
            const pData = await loadPatientSnapshot(patRes.patient.mobile);
            if (!cancelled) {
              setStoredSessionUserId(null);
              setStoredSuperAdmin(null);
              setStoredPatientMobile(patRes.patient.mobile);
              setCurrentUser(null);
              setSuperAdminSession(null);
              setSnapshot(pData);
              setPatientSession(patRes.patient);
              window.history.replaceState({}, '', '/');
              return;
            }
          } else if (!cancelled) {
            setUrlPrefill({ loginType: 'patient', mobile: urlMobile });
          }
        } else if (urlPortal === 'doctor' && urlMobile.length === 10 && !savedUserId) {
          if (!cancelled) {
            setUrlPrefill({ loginType: 'user', mobile: urlMobile });
          }
        }

        if ((savedUserId || savedSuperAdmin) && isSupabaseConfigured()) {
          const data = await loadSnapshot();
          if (cancelled) return;
          setSnapshot(data);
          setPublicGallery(data.galleryPhotos);
          if (savedSuperAdmin) {
            setSuperAdminSession(savedSuperAdmin);
          } else if (savedUserId) {
            const found = data.users.find((u) => u.id === savedUserId && u.is_active) ?? null;
            setCurrentUser(found);
            if (found) {
              setHospitalFilter(
                found.role === 'district_officer' ? 'ALL_DISTRICT' : found.hospital_id
              );
              if (urlPortal === 'doctor' && found.role === 'doctor') {
                setActiveTab('doctor');
                window.history.replaceState({}, '', '/');
              }
            }
          }
        } else if (savedPatientMobile && isSupabaseConfigured()) {
          const pData = await loadPatientSnapshot(savedPatientMobile);
          if (cancelled) return;
          setSnapshot(pData);
          const ref = pData.referrals[0];
          if (ref) {
            setPatientSession({
              mobile: savedPatientMobile,
              patientName: ref.patient_name,
              hospitalId: ref.hospital_id,
            });
          }
        } else {
          const pub = await loadPublicLandingData();
          if (cancelled) return;
          setPublicGallery(pub.galleryPhotos);
        }
      } catch {
        // Keep clean public landing screen
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAuthenticated(user: User) {
    setStoredPatientMobile(null);
    setStoredSuperAdmin(null);
    setPatientSession(null);
    setSuperAdminSession(null);
    setStoredSessionUserId(user.id);
    await refreshData();
    setCurrentUser(user);
    setHospitalFilter(user.role === 'district_officer' ? 'ALL_DISTRICT' : user.hospital_id);
    setDismissedOrderIds([]);
    if (user.role === 'therapist' || user.role === 'nodal') setActiveTab('floor');
    else setActiveTab('home');
  }

  async function handlePatientAuthenticated(patient: PatientSessionProfile) {
    setStoredSessionUserId(null);
    setStoredSuperAdmin(null);
    setCurrentUser(null);
    setSuperAdminSession(null);
    setStoredPatientMobile(patient.mobile);
    const pData = await loadPatientSnapshot(patient.mobile);
    setSnapshot(pData);
    setPatientSession(patient);
  }

  async function handleSuperAdminAuthenticated(sa: SuperAdminSession) {
    setStoredSessionUserId(null);
    setStoredPatientMobile(null);
    setCurrentUser(null);
    setPatientSession(null);
    setStoredSuperAdmin(sa);
    await refreshData();
    setSuperAdminSession(sa);
  }

  async function handleLogout() {
    setStoredSessionUserId(null);
    setStoredPatientMobile(null);
    setStoredSuperAdmin(null);
    setCurrentUser(null);
    setPatientSession(null);
    setSuperAdminSession(null);
    setActiveTab('home');
    try {
      const pub = await loadPublicLandingData();
      setPublicGallery(pub.galleryPhotos);
    } catch {
      // ignore
    }
  }

  async function handleOwnPhotoUpload(file: File) {
    if (!currentUser) return;
    const url = await uploadAssetFile('therapist-photos', file, `staff-${currentUser.id}`);
    await updateStaffOwnPhoto(currentUser.id, url);
    await refreshData();
  }

  const unreadChatCount = useMemo(() => {
    if (!currentUser) return 0;
    return snapshot.chatMessages.filter(
      (m) => m.recipient_id === currentUser.id && !m.is_read
    ).length;
  }, [currentUser, snapshot.chatMessages]);

  const navTabs = useMemo(() => {
    if (!currentUser) return [];
    const tabs: {
      id: NavTabId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }[] = [{ id: 'home', label: 'Home', icon: Home }];
    if (
      currentUser.role !== 'doctor' ||
      Boolean(currentUser.can_register_patients)
    ) {
      tabs.push({ id: 'floor', label: 'Floor', icon: CalendarCheck });
    }
    if (
      currentUser.role === 'doctor' ||
      currentUser.role === 'admin' ||
      currentUser.role === 'incharge'
    ) {
      tabs.push({ id: 'doctor', label: 'Doctor', icon: Stethoscope });
    }
    tabs.push({ id: 'chat', label: 'Chat', icon: MessageSquare, badge: unreadChatCount });
    tabs.push({ id: 'reports', label: 'Reports', icon: BarChart3 });
    if (currentUser.role === 'admin') {
      tabs.push({ id: 'admin', label: 'Admin', icon: Settings });
    }
    return tabs;
  }, [currentUser, unreadChatCount]);

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#F2F4F4] gap-3">
        <PanchkramLogo size="lg" />
        <p className="text-xs font-semibold text-slate-500 animate-pulse">
          Connecting to Supabase...
        </p>
      </div>
    );
  }

  // Super Admin Console
  if (superAdminSession) {
    return (
      <SuperAdminView
        superAdmin={superAdminSession}
        snapshot={snapshot}
        onRefresh={refreshData}
        onLogout={handleLogout}
      />
    );
  }

  // Patient Portal View
  if (patientSession) {
    return (
      <PatientPortalView
        patient={patientSession}
        snapshot={snapshot}
        onRefresh={async () => {
          const pData = await loadPatientSnapshot(patientSession.mobile);
          setSnapshot(pData);
        }}
        onLogout={handleLogout}
      />
    );
  }

  // Unauthenticated Public Home + Direct Login
  if (!currentUser) {
    return (
      <>
        <LandingView
          galleryPhotos={publicGallery}
          initialLoginType={urlPrefill.loginType}
          initialMobile={urlPrefill.mobile}
          onAuthenticated={handleAuthenticated}
          onPatientAuthenticated={handlePatientAuthenticated}
          onSuperAdminAuthenticated={handleSuperAdminAuthenticated}
        />
        <div className="fixed bottom-3 left-0 right-0 z-50 pointer-events-none">
          <div className="pointer-events-auto">
            <InstallAppBanner />
          </div>
        </div>
      </>
    );
  }

  const effectiveHospitalId =
    hospitalFilter === 'ALL_DISTRICT' ? currentUser.hospital_id : hospitalFilter;

  const userHospital = snapshot.hospitals.find((h) => h.id === effectiveHospitalId);

  // Active DO Flash Orders for this Employee's District / Hospital
  const activeDoOrders = snapshot.doOrders.filter(
    (o) =>
      o.is_active &&
      !dismissedOrderIds.includes(o.id) &&
      o.district.toLowerCase() === (userHospital?.district ?? '').toLowerCase() &&
      (!o.hospital_id || o.hospital_id === effectiveHospitalId || currentUser.role === 'district_officer')
  );

  const roleLabels: Record<User['role'], string> = {
    admin: 'Admin',
    doctor: currentUser.designation ? `${currentUser.designation} (Doctor)` : 'Doctor',
    therapist: 'Therapist',
    nodal: 'Reg. Nodal',
    incharge: 'In-Charge',
    district_officer: 'DAUO',
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F2F4F4]">
      {/* Native iOS Sticky Glass Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-black/[0.06] no-print">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <PanchkramLogo size="sm" hospitalLogoUrl={userHospital?.logo_url} />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-slate-900 truncate leading-tight">
                {userHospital?.name ?? 'पंचक्रम'}
              </p>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                <span className="text-teal-700">{roleLabels[currentUser.role]}</span>
                <span>•</span>
                <span className="truncate">{currentUser.name}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Doctor / Therapist Self Photo Upload */}
            <label
              title="Update Profile Photo"
              className="relative cursor-pointer group"
            >
              <Avatar name={currentUser.name} photoUrl={currentUser.photo_url} size="sm" />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-teal-700 text-white flex items-center justify-center shadow-xs">
                <Camera className="w-2.5 h-2.5" />
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleOwnPhotoUpload(f);
                }}
              />
            </label>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Flashing DO Orders / Broadcast Directives at Top on Login */}
      {activeDoOrders.length > 0 && (
        <div className="w-full max-w-2xl mx-auto px-3.5 pt-3 space-y-2 no-print">
          {activeDoOrders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 p-[1.5px] shadow-sm"
            >
              <div className="rounded-[15px] bg-amber-50 px-3.5 py-2.5 flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0 animate-pulse mt-0.5">
                    <Megaphone className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
                      DAUO ORDER • {order.title}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 mt-0.5 leading-snug">
                      {order.message}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Issued by {order.sender_name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedOrderIds((prev) => [...prev, order.id])}
                  aria-label="Dismiss order"
                  className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Install as App Banner */}
      <InstallAppBanner />

      {/* Main Scrollable Content Area */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-3.5 pt-4 pb-24">
        {activeTab === 'home' && (
          <HomeDashboard
            user={currentUser}
            snapshot={snapshot}
            activeHospitalId={
              currentUser.role === 'district_officer'
                ? hospitalFilter
                : effectiveHospitalId
            }
            onChangeHospitalFilter={setHospitalFilter}
            onNavigateTab={(t) => setActiveTab(t as NavTabId)}
          />
        )}

        {activeTab === 'floor' && (
          <FloorPlannerView
            user={currentUser}
            snapshot={snapshot}
            hospitalId={effectiveHospitalId}
            onRefresh={refreshData}
          />
        )}

        {activeTab === 'doctor' && (
          <DoctorPortalView
            user={currentUser}
            snapshot={snapshot}
            hospitalId={effectiveHospitalId}
            onRefresh={refreshData}
          />
        )}

        {activeTab === 'chat' && (
          <MessagesView
            user={currentUser}
            snapshot={snapshot}
            hospitalId={effectiveHospitalId}
            onRefresh={refreshData}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            user={currentUser}
            snapshot={snapshot}
            hospitalId={
              currentUser.role === 'district_officer'
                ? hospitalFilter
                : effectiveHospitalId
            }
          />
        )}

        {activeTab === 'admin' && currentUser.role === 'admin' && (
          <AdminView
            key={effectiveHospitalId}
            user={currentUser}
            snapshot={snapshot}
            hospitalId={effectiveHospitalId}
            onRefresh={refreshData}
          />
        )}
      </main>

      {/* Native iOS Fixed Bottom Tab Bar */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl bg-white/90 border-t border-black/[0.06] no-print"
      >
        <div className="max-w-2xl mx-auto h-16 px-1.5 flex items-center justify-around">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex-1 h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-teal-700' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <div
                  className={`relative px-2.5 py-1 rounded-full transition-colors ${
                    active ? 'bg-teal-50' : ''
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[1.9]" />
                  {Boolean(tab.badge && tab.badge > 0) && (
                    <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="h-[env(safe-area-inset-bottom)]" />
      </nav>
    </div>
  );
}
