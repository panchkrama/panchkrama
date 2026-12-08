'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  Home,
  LogOut,
  Settings,
  Stethoscope,
} from 'lucide-react';
import {
  emptySnapshot,
  getStoredSessionUserId,
  isSupabaseConfigured,
  loadPublicLandingData,
  loadSnapshot,
  setStoredSessionUserId,
} from '@/lib/store';
import { GalleryPhoto, Hospital, PanchkramDataSnapshot, User } from '@/lib/types';
import { AdminView } from './AdminView';
import { DoctorPortalView } from './DoctorPortalView';
import { FloorPlannerView } from './FloorPlannerView';
import { HomeDashboard } from './HomeDashboard';
import { InstallAppBanner } from './InstallAppBanner';
import { LandingView } from './LandingView';
import { LoginView } from './LoginView';
import { ReportsView } from './ReportsView';
import { PanchkramLogo } from './ui/PanchkramLogo';

type NavTabId = 'home' | 'floor' | 'doctor' | 'reports' | 'admin';

export function PanchkramApp() {
  const [snapshot, setSnapshot] = useState<PanchkramDataSnapshot>(emptySnapshot());
  const [publicHospitals, setPublicHospitals] = useState<Hospital[]>([]);
  const [publicGallery, setPublicGallery] = useState<GalleryPhoto[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [unauthScreen, setUnauthScreen] = useState<'landing' | 'login'>('landing');
  const [loginPreset, setLoginPreset] = useState<{
    type: 'admin' | 'staff';
    openCreate: boolean;
  }>({ type: 'staff', openCreate: false });
  const [activeTab, setActiveTab] = useState<NavTabId>('home');
  const [hospitalFilter, setHospitalFilter] = useState<string>('ALL_DISTRICT');
  const [adminSelectedHospitalId, setAdminSelectedHospitalId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const refreshData = useCallback(async () => {
    const data = await loadSnapshot();
    setSnapshot(data);
    setPublicHospitals(data.hospitals);
    setPublicGallery(data.galleryPhotos);
    const savedId = getStoredSessionUserId();
    if (savedId) {
      const found = data.users.find((u) => u.id === savedId && u.is_active) ?? null;
      setCurrentUser(found);
      if (found) {
        setHospitalFilter((prev) =>
          found.role === 'district_officer' ? prev : found.hospital_id
        );
        setAdminSelectedHospitalId((prev) => prev || found.hospital_id);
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
        const savedId = getStoredSessionUserId();
        if (savedId && isSupabaseConfigured()) {
          const data = await loadSnapshot();
          if (cancelled) return;
          setSnapshot(data);
          setPublicHospitals(data.hospitals);
          setPublicGallery(data.galleryPhotos);
          const found = data.users.find((u) => u.id === savedId && u.is_active) ?? null;
          setCurrentUser(found);
          if (found) {
            setHospitalFilter(
              found.role === 'district_officer' ? 'ALL_DISTRICT' : found.hospital_id
            );
            setAdminSelectedHospitalId(found.hospital_id);
          }
        } else {
          const pub = await loadPublicLandingData();
          if (cancelled) return;
          setPublicHospitals(pub.hospitals);
          setPublicGallery(pub.galleryPhotos);
        }
      } catch {
        // Keep clean public landing screen even if Supabase has transient error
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
    setStoredSessionUserId(user.id);
    await refreshData();
    setCurrentUser(user);
    setHospitalFilter(user.role === 'district_officer' ? 'ALL_DISTRICT' : user.hospital_id);
    setAdminSelectedHospitalId(user.hospital_id);
    if (user.role === 'therapist') setActiveTab('floor');
    else setActiveTab('home');
  }

  async function handleLogout() {
    setStoredSessionUserId(null);
    setCurrentUser(null);
    setActiveTab('home');
    setUnauthScreen('landing');
    try {
      const pub = await loadPublicLandingData();
      setPublicHospitals(pub.hospitals);
      setPublicGallery(pub.galleryPhotos);
    } catch {
      // ignore
    }
  }

  const navTabs = useMemo(() => {
    if (!currentUser) return [];
    const tabs: { id: NavTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
      { id: 'home', label: 'Home', icon: Home },
    ];
    if (currentUser.role !== 'doctor') {
      tabs.push({ id: 'floor', label: 'Floor', icon: CalendarCheck });
    }
    if (currentUser.role === 'doctor' || currentUser.role === 'admin' || currentUser.role === 'incharge') {
      tabs.push({ id: 'doctor', label: 'Doctor', icon: Stethoscope });
    }
    tabs.push({ id: 'reports', label: 'Reports', icon: BarChart3 });
    if (currentUser.role === 'admin') {
      tabs.push({ id: 'admin', label: 'Admin', icon: Settings });
    }
    return tabs;
  }, [currentUser]);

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

  if (!currentUser) {
    if (unauthScreen === 'landing') {
      return (
        <>
          <LandingView
            hospitals={publicHospitals}
            galleryPhotos={publicGallery}
            onGoLogin={(type = 'staff', openCreate = false) => {
              setLoginPreset({ type, openCreate });
              setUnauthScreen('login');
            }}
          />
          <div className="fixed bottom-3 left-0 right-0 z-50 pointer-events-none">
            <div className="pointer-events-auto">
              <InstallAppBanner />
            </div>
          </div>
        </>
      );
    }
    return (
      <LoginView
        hospitalsCount={publicHospitals.length}
        initialLoginType={loginPreset.type}
        initialOpenCreateHospital={loginPreset.openCreate}
        onBackHome={() => setUnauthScreen('landing')}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const effectiveHospitalId =
    currentUser.role === 'admin' && adminSelectedHospitalId
      ? adminSelectedHospitalId
      : hospitalFilter === 'ALL_DISTRICT'
        ? currentUser.hospital_id
        : hospitalFilter;

  const userHospital = snapshot.hospitals.find((h) => h.id === effectiveHospitalId);

  const roleLabels: Record<User['role'], string> = {
    admin: 'Admin',
    doctor: 'Doctor',
    therapist: 'Therapist',
    incharge: 'In-Charge',
    district_officer: 'District Officer',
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
                <span>Supabase Live</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Install as App Banner (when not already installed) */}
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
            onSelectHospital={setAdminSelectedHospitalId}
            onRefresh={refreshData}
          />
        )}
      </main>

      {/* Native iOS Fixed Bottom Tab Bar */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 backdrop-blur-xl bg-white/90 border-t border-black/[0.06] no-print"
      >
        <div className="max-w-2xl mx-auto h-16 px-2 flex items-center justify-around">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-teal-700' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-teal-50' : ''
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[1.9]" />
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
