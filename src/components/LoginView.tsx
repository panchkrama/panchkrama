'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  Lock,
  Phone,
  PlusCircle,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { createHospitalAndAdmin, loginWithMobileAndPin } from '@/lib/store';
import { isSupabaseConfigured, uploadAssetFile } from '@/lib/supabase/client';
import { Hospital, User } from '@/lib/types';
import { PanchkramLogo } from './ui/PanchkramLogo';
import { SheetModal } from './ui/SheetModal';

interface LoginViewProps {
  hospitalsCount: number;
  initialLoginType?: 'admin' | 'staff';
  initialOpenCreateHospital?: boolean;
  onBackHome: () => void;
  onAuthenticated: (user: User) => Promise<void> | void;
}

export function LoginView({
  hospitalsCount,
  initialLoginType = 'staff',
  initialOpenCreateHospital = false,
  onBackHome,
  onAuthenticated,
}: LoginViewProps) {
  const [loginType, setLoginType] = useState<'admin' | 'staff'>(initialLoginType);
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Create New Hospital + Admin Account Sheet
  const [showOnboard, setShowOnboard] = useState(initialOpenCreateHospital);
  const [hospName, setHospName] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [onboardError, setOnboardError] = useState('');
  const [onboardLoading, setOnboardLoading] = useState(false);

  const supabaseReady = isSupabaseConfigured();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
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
      const { user }: { user: User; hospital: Hospital } = await createHospitalAndAdmin({
        hospitalName: hospName,
        district,
        address,
        logoUrl,
        adminName,
        mobile: adminMobile,
        pin: adminPin,
      });
      setShowOnboard(false);
      await onAuthenticated(user);
    } catch (err) {
      setOnboardError(err instanceof Error ? err.message : 'Unable to create hospital');
    } finally {
      setOnboardLoading(false);
    }
  }

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[#F2F4F4] px-4 py-5 sm:py-8">
      <div className="w-full max-w-[420px] mx-auto space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home • मुख्य पृष्ठ
        </button>

        {/* Brand Header */}
        <div className="text-center space-y-2">
          <PanchkramLogo size="lg" />
          <div>
            <h1 className="text-[21px] font-extrabold tracking-tight text-slate-900">
              पंचक्रम <span className="font-semibold text-teal-800">Sign In</span>
            </h1>
            <p className="text-[12.5px] text-slate-500">
              मोबाइल नंबर और 4-अंकीय पिन से लॉगिन करें
            </p>
          </div>
        </div>

        {/* Dual Login Card: Admin Login vs User / Staff Login */}
        <div className="ios-card p-5 space-y-4">
          {/* iOS Segmented Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setLoginType('staff');
                setError('');
              }}
              className={`h-9 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                loginType === 'staff'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              User / Staff Login
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginType('admin');
                setError('');
              }}
              className={`h-9 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                loginType === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
              Admin Login
            </button>
          </div>

          <p className="text-[11.5px] text-slate-500 text-center">
            {loginType === 'admin'
              ? 'Hospital Admin portal to add Hospitals, Doctors, Therapists, Photos & Holidays'
              : 'For Doctors, Male/Female Therapists, Hospital In-Charge & District Officers'}
          </p>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Mobile Number • मोबाइल नंबर
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/90 text-[15px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 transition-colors tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                4-Digit Security PIN • 4-अंकीय पिन
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/90 text-[18px] tracking-[0.45em] font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 transition-colors tabular-nums"
                />
              </div>
            </div>

            {!supabaseReady && (
              <div className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                Supabase env variables are missing. Add them to sign in.
              </div>
            )}

            {error && (
              <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!supabaseReady || loading || mobile.length !== 10 || pin.length !== 4}
              className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors shadow-xs"
            >
              {loading
                ? 'Signing In...'
                : loginType === 'admin'
                  ? 'Sign In as Hospital Admin'
                  : 'Sign In as Staff / User'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Create New Hospital + Admin Account */}
        <button
          type="button"
          onClick={() => setShowOnboard(true)}
          className="ios-card w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-slate-900 leading-snug">
                Create New Hospital
              </p>
              <p className="text-[11.5px] text-slate-500 leading-snug">
                नया चिकित्सालय और एडमिन अकाउंट बनाएं ({hospitalsCount} active)
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>

      <p className="text-center text-[11px] text-slate-400 mt-6">
        Powered by Supabase • Multi-Tenant AYUSH Clinical PWA
      </p>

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
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="e.g. Nainital"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
              />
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
                maxLength={10}
                required
                value={adminMobile}
                onChange={(e) => setAdminMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="98XXXXXXXX"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums focus:bg-white focus:border-teal-600 focus:outline-none"
              />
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
            {onboardLoading ? 'Creating in Supabase...' : 'Create Hospital & Admin Account'}
          </button>
        </form>
      </SheetModal>
    </div>
  );
}
