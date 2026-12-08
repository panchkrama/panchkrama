'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  KeyRound,
  Lock,
  MessageCircle,
  Phone,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  createHospitalAndAdmin,
  loginPatientByMobile,
  loginSuperAdmin,
  loginWithMobileAndPin,
} from '@/lib/store';
import { isSupabaseConfigured, uploadAssetFile } from '@/lib/supabase/client';
import {
  GalleryPhoto,
  PatientSessionProfile,
  SuperAdminSession,
  User,
  UTTARAKHAND_DISTRICTS,
} from '@/lib/types';
import { PanchkramLogo } from './ui/PanchkramLogo';
import { SheetModal } from './ui/SheetModal';

interface LandingViewProps {
  galleryPhotos: GalleryPhoto[];
  initialLoginType?: 'patient' | 'user' | 'admin' | 'do';
  initialMobile?: string;
  onAuthenticated: (user: User) => Promise<void> | void;
  onPatientAuthenticated: (patient: PatientSessionProfile) => Promise<void> | void;
  onSuperAdminAuthenticated: (sa: SuperAdminSession) => Promise<void> | void;
}

const CURATED_PANCHAKARMA_SLIDES = [
  {
    id: 'slide-shirodhara',
    image_url: '/images/gallery/shirodhara.jpg',
    title: 'Shirodhara • शिरोधारा',
    tag: 'Panchakarma',
  },
  {
    id: 'slide-tailadhara',
    image_url: '/images/gallery/abhyanga.jpg',
    title: 'Tailadhara • तैल धारा',
    tag: 'Panchakarma',
  },
  {
    id: 'slide-kativasti',
    image_url: '/images/gallery/kativasti.jpg',
    title: 'Kativasti • कटिबस्ति',
    tag: 'Panchakarma',
  },
  {
    id: 'slide-potli',
    image_url: '/images/gallery/patra-pinda-sweda.jpg',
    title: 'Patra Pinda Sweda • पत्र पिण्ड स्वेद',
    tag: 'Panchakarma',
  },
  {
    id: 'slide-swedana',
    image_url: '/images/gallery/swedana-suite.jpg',
    title: 'Bashpa Swedana • बाष्प स्वेदन',
    tag: 'AYUSH Suite',
  },
];

export function LandingView({
  galleryPhotos,
  initialLoginType,
  initialMobile,
  onAuthenticated,
  onPatientAuthenticated,
  onSuperAdminAuthenticated,
}: LandingViewProps) {
  const slides = useMemo(() => {
    const customSlides = galleryPhotos.map((g) => ({
      id: g.id,
      image_url: g.image_url,
      title: g.title,
      tag: g.caption || 'Panchakarma',
    }));
    return customSlides.length > 0
      ? [...customSlides, ...CURATED_PANCHAKARMA_SLIDES]
      : CURATED_PANCHAKARMA_SLIDES;
  }, [galleryPhotos]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [loginType, setLoginType] = useState<'patient' | 'user' | 'admin' | 'do'>(
    initialLoginType ?? 'user'
  );
  const [mobile, setMobile] = useState(initialMobile ?? '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Create New Hospital Sheet
  const [showOnboard, setShowOnboard] = useState(false);
  const [hospName, setHospName] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [onboardError, setOnboardError] = useState('');
  const [onboardLoading, setOnboardLoading] = useState(false);
  const [pendingApprovalMsg, setPendingApprovalMsg] = useState('');

  // Subtle Corner Super Admin Login Sheet (Zero credentials disclosed)
  const [showSuperAdminSheet, setShowSuperAdminSheet] = useState(false);
  const [saMobile, setSaMobile] = useState('');
  const [saPassword, setSaPassword] = useState('');
  const [saError, setSaError] = useState('');
  const [saLoading, setSaLoading] = useState(false);

  const supabaseReady = isSupabaseConfigured();

  // Auto-slide Airbnb-style photo showcase every 3.5 seconds
  useEffect(() => {
    if (slides.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const currentSlide = slides[activeIndex % slides.length] ?? slides[0];

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (loginType === 'patient') {
        const res = await loginPatientByMobile(mobile);
        if (!res.patient) {
          setError(res.error || 'No therapy record found for this mobile number');
        } else {
          await onPatientAuthenticated(res.patient);
        }
        return;
      }
      const res = await loginWithMobileAndPin(mobile, pin, loginType);
      if (!res.user) {
        setError(res.error || 'Invalid Mobile Number or 4-Digit PIN');
      } else {
        await onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateHospital(e: React.FormEvent) {
    e.preventDefault();
    setOnboardError('');
    setOnboardLoading(true);
    try {
      let logoUrl: string | null = null;
      if (logoFile) {
        logoUrl = await uploadAssetFile('hospital-logos', logoFile, 'hosp-logo');
      }
      const { hospital } = await createHospitalAndAdmin({
        hospitalName: hospName,
        district,
        address,
        logoUrl,
        adminName,
        mobile: adminMobile,
        pin: adminPin,
      });
      setShowOnboard(false);
      setHospName('');
      setDistrict('');
      setAddress('');
      setAdminName('');
      setAdminMobile('');
      setAdminPin('');
      setLogoFile(null);
      setPendingApprovalMsg(
        `Request sent to Super Admin for "${hospital.name}". Once approved, Admin can sign in and add Doctors & Therapists.`
      );
    } catch (err) {
      setOnboardError(err instanceof Error ? err.message : 'Unable to create hospital');
    } finally {
      setOnboardLoading(false);
    }
  }

  async function handleSuperAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setSaError('');
    setSaLoading(true);
    try {
      const res = await loginSuperAdmin(saMobile, saPassword);
      if (!res.superAdmin) {
        setSaError(res.error || 'Invalid credentials');
      } else {
        setShowSuperAdminSheet(false);
        setSaMobile('');
        setSaPassword('');
        await onSuperAdminAuthenticated(res.superAdmin);
      }
    } catch (err) {
      setSaError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setSaLoading(false);
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F8F8]">
      {/* Minimal Airbnb-Style Top Bar */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-black/[0.05]">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <PanchkramLogo size="sm" />
            <div>
              <p className="text-[15px] font-extrabold text-slate-900 leading-none">
                पंचक्रम <span className="font-semibold text-teal-800">PanchKram</span>
              </p>
              <p className="text-[10px] font-medium text-slate-500 mt-0.5">
                Panchakarma Queue Management System
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOnboard(true)}
            className="h-9 px-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Hospital
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-3.5 pb-24 space-y-3.5">
        {/* Pending Approval Confirmation Banner */}
        {pendingApprovalMsg && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-950 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Registration Sent for Super Admin Approval</p>
              <p className="mt-0.5 text-emerald-800">{pendingApprovalMsg}</p>
            </div>
          </div>
        )}

        {/* Top Priority: Direct Sign In Card (Patient / Staff / Admin / DAUO) */}
        <section className="ios-card p-4 sm:p-5 space-y-3.5">
          {/* 4-Tab Role Login Selector */}
          <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-2xl text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setLoginType('patient');
                setError('');
              }}
              className={`h-10 rounded-xl flex items-center justify-center gap-1 transition-all ${
                loginType === 'patient'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5 text-teal-700" />
              Patient
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType('user');
                setError('');
              }}
              className={`h-10 rounded-xl flex items-center justify-center gap-1 transition-all ${
                loginType === 'user'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              Staff
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType('admin');
                setError('');
              }}
              className={`h-10 rounded-xl flex items-center justify-center gap-1 transition-all ${
                loginType === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
              Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType('do');
                setError('');
              }}
              className={`h-10 rounded-xl flex items-center justify-center gap-1 transition-all ${
                loginType === 'do'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-teal-700" />
              DAUO
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="numeric"
                minLength={10}
                maxLength={10}
                pattern="\d{10}"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder={
                  loginType === 'patient'
                    ? 'Registered Patient Mobile (10 Digits)'
                    : '10-Digit Mobile Number • मोबाइल नंबर'
                }
                className="w-full h-12 pl-10 pr-14 rounded-xl bg-slate-50 border border-slate-200/90 text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 transition-colors tabular-nums"
              />
              {mobile.length > 0 && (
                <span
                  className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                    mobile.length === 10
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {mobile.length}/10
                </span>
              )}
            </div>

            {loginType !== 'patient' && (
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-Digit PIN • 4-अंकीय पिन"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/90 text-[15px] tracking-[0.2em] font-bold text-slate-900 placeholder:tracking-normal placeholder:font-medium placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 transition-colors tabular-nums"
                />
              </div>
            )}

            {error && (
              <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={
                !supabaseReady ||
                loading ||
                mobile.length !== 10 ||
                (loginType !== 'patient' && pin.length !== 4)
              }
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-[15px] flex items-center justify-center gap-2 transition-colors shadow-xs"
            >
              {loading
                ? 'Signing In...'
                : loginType === 'patient'
                  ? 'View My Therapy & Items'
                  : loginType === 'admin'
                    ? 'Admin Sign In'
                    : loginType === 'do'
                      ? 'DAUO Sign In'
                      : 'Staff Sign In'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>

          {/* Create / Add New Hospital Action */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowOnboard(true)}
              className="w-full h-11 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 px-3.5 flex items-center justify-between text-left transition-colors"
            >
              <span className="flex items-center gap-2 text-[13px] font-bold text-slate-800">
                <PlusCircle className="w-4 h-4 text-teal-700" />
                Create New Hospital • नया चिकित्सालय जोड़ें
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </section>

        {/* Compact App Description & Basic Features Card */}
        <section className="rounded-[20px] bg-white border border-slate-200/80 p-4 shadow-xs space-y-2.5">
          <div>
            <h1 className="text-[13px] font-extrabold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              ऐप के बारे में • About PanchKram
            </h1>
            <p className="text-[12px] text-slate-600 leading-snug mt-1">
              आयुष चिकित्सालयों में पंचकर्म कतार (Queue), डॉक्टर कोटा, स्लॉट बुकिंग, मरीज़-स्टाफ संवाद व DAUO निर्देशों का एकीकृत डिजिटल पोर्टल।
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                रेफरल व कोटा
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                95+ थेरेपी, मासिक कोटा व पुराने मरीज़ की हिस्ट्री।
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                स्लॉट व सामग्री टिक
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                बिना ओवरलैप स्लॉट, व टिक से तेल-सामग्री भेजें।
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                मरीज़ पोर्टल व फोटो
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                थेरेपी फोटो, प्रक्रिया, प्रगति व आवश्यक सामान देखें।
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                सीधा संवाद (Chat)
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                मरीज़-डॉक्टर व डॉक्टर-थेरेपिस्ट-एडमिन आपसी चैट।
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                DAUO अलर्ट व कमांड
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                DAUO द्वारा सभी को लाइव नोटिफिकेशन व निर्देश।
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/90 border border-slate-100 p-2.5">
              <p className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                एडमिन व PDF रिपोर्ट
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                मासिक समय, यूनिफ़ॉर्म थेरेपी व A4 PDF रिपोर्ट्स।
              </p>
            </div>
          </div>
        </section>

        {/* Compact Airbnb-Style Auto-Sliding Panchakarma Photo Showcase */}
        <section aria-label="Panchakarma Photo Showcase" className="relative">
          <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] rounded-[22px] overflow-hidden shadow-[0_10px_30px_rgba(15,23,42,0.08)] bg-slate-200">
            <img
              key={currentSlide.id}
              src={currentSlide.image_url}
              alt={currentSlide.title}
              className="w-full h-full object-cover transition-opacity duration-500"
            />

            {/* Soft bottom vignette */}
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />

            {/* Minimal Airbnb pill + title */}
            <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-md text-[10px] font-bold text-slate-900 mb-1">
                  {currentSlide.tag}
                </span>
                <p className="text-[15px] font-extrabold text-white drop-shadow-sm">
                  {currentSlide.title}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
                  }
                  className="w-8 h-8 rounded-full bg-white/85 backdrop-blur-md text-slate-900 flex items-center justify-center shadow-sm hover:bg-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
                  className="w-8 h-8 rounded-full bg-white/85 backdrop-blur-md text-slate-900 flex items-center justify-center shadow-sm hover:bg-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subtle top pagination dots */}
            <div className="absolute top-3 right-3.5 flex items-center gap-1 bg-black/30 backdrop-blur-md px-2 py-1 rounded-full">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === activeIndex % slides.length
                      ? 'w-4 bg-white'
                      : 'w-1.5 bg-white/50'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Subtle Corner Super Admin Access Link */}
        <div className="flex justify-end px-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setSaError('');
              setShowSuperAdminSheet(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors"
          >
            <KeyRound className="w-3 h-3" />
            Super Admin
          </button>
        </div>
      </main>

      {/* Create New Hospital + Admin Account Sheet */}
      <SheetModal
        open={showOnboard}
        onClose={() => setShowOnboard(false)}
        title="Create New Hospital & Admin"
        subtitle="Creates Hospital + Admin login + seeds 95 official AYUSH therapies"
      >
        <form onSubmit={handleCreateHospital} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Hospital Name • चिकित्सालय का नाम *
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                value={hospName}
                onChange={(e) => setHospName(e.target.value)}
                placeholder="e.g. 50 Bed AYUSH Hospital, Haldwani"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">District • जिला *</label>
              <select
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="">-- Select District --</option>
                {UTTARAKHAND_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Admin Name *</label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Full Name"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address • पता</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Hospital street / city"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Admin Mobile (10 digits) *
              </label>
              <input
                type="tel"
                inputMode="numeric"
                minLength={10}
                maxLength={10}
                pattern="\d{10}"
                required
                value={adminMobile}
                onChange={(e) => setAdminMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="98XXXXXXXX"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
              />
              {adminMobile.length > 0 && (
                <span
                  className={`text-[10px] font-bold mt-0.5 block ${
                    adminMobile.length === 10 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {adminMobile.length === 10 ? '10/10 digits ✓' : `${adminMobile.length}/10 digits`}
                </span>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Set 4-Digit PIN *
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tracking-widest tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Hospital Logo (Optional)
            </label>
            <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
              <Upload className="w-4 h-4 text-slate-500" />
              <span className="truncate">
                {logoFile ? logoFile.name : 'Upload PNG/JPG Hospital Emblem'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {onboardError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {onboardError}
            </div>
          )}

          <button
            type="submit"
            disabled={!supabaseReady || onboardLoading}
            className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm transition-colors"
          >
            {onboardLoading ? 'Sending Request...' : 'Submit Hospital for Super Admin Approval'}
          </button>
        </form>
      </SheetModal>

      {/* Subtle Super Admin Sign In Sheet (Zero passwords/hints exposed) */}
      <SheetModal
        open={showSuperAdminSheet}
        onClose={() => setShowSuperAdminSheet(false)}
        title="Super Admin Access"
      >
        <form onSubmit={handleSuperAdminLogin} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Username (Mobile Number)
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={saMobile}
              onChange={(e) => setSaMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Enter Super Admin mobile"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={saPassword}
              onChange={(e) => setSaPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>

          {saError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {saError}
            </div>
          )}

          <button
            type="submit"
            disabled={!supabaseReady || saLoading}
            className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
          >
            {saLoading ? 'Verifying...' : 'Sign In'}
          </button>
        </form>
      </SheetModal>
    </div>
  );
}
