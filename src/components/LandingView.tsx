'use client';

import React from 'react';
import {
  Award,
  Building2,
  CalendarCheck2,
  ChevronRight,
  Database,
  ImagePlus,
  LogIn,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { GalleryPhoto, Hospital } from '@/lib/types';
import { PanchkramLogo } from './ui/PanchkramLogo';

interface LandingViewProps {
  hospitals: Hospital[];
  galleryPhotos: GalleryPhoto[];
  onGoLogin: (loginType?: 'admin' | 'staff', openCreateHospital?: boolean) => void;
}

const DEFAULT_SHOWCASE_CARDS = [
  {
    title: 'Shirodhara • शिरोधारा',
    subtitle: '45 mins Long Therapy • Stress & Neuro-care',
    tag: 'Panchakarma',
  },
  {
    title: 'Abhyanga & Swedana • अभ्यंग स्वेदन',
    subtitle: '45–60 mins • Full Body Rejuvenation',
    tag: 'Long Therapy',
  },
  {
    title: 'Kati & Janu Vasti • कटि / जानु बस्ति',
    subtitle: '30 mins • Spine & Joint Pain Relief',
    tag: 'Short Therapy',
  },
  {
    title: 'Agnikarma & Jalauka • अग्निकर्म / जलौका',
    subtitle: 'Doctor-Performed Clinical Procedures',
    tag: 'Doctor Only',
  },
];

export function LandingView({
  hospitals,
  galleryPhotos,
  onGoLogin,
}: LandingViewProps) {
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="min-h-dvh flex flex-col bg-[#F2F4F4]">
      {/* Sticky iOS Public Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-black/[0.06]">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <PanchkramLogo size="sm" />
            <div className="min-w-0">
              <p className="text-[14px] font-extrabold text-slate-900 truncate leading-tight">
                पंचक्रम <span className="font-semibold text-teal-800">PanchKram</span>
              </p>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                AYUSH Hospital Panchakarma Portal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onGoLogin('staff', false)}
            className="h-9 px-3.5 rounded-full bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            Login
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-5 pb-28 space-y-5">
        {!supabaseReady && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
            <Database className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Supabase Connection Required</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel / <code>.env.local</code> to
                enable hospital creation, PIN login, and live database sync.
              </p>
            </div>
          </div>
        )}

        {/* Hero Card */}
        <section className="ios-card p-5 text-center space-y-4">
          <PanchkramLogo size="lg" />

          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold">
              <Sparkles className="w-3 h-3" />
              Mobile-First AYUSH Clinical PWA
            </span>
            <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 leading-snug">
              AYUSH Hospital Panchakarma &amp; Quota Management
            </h1>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              आयुष चिकित्सालय पंचकर्म एवं कोटा प्रबंधन प्रणाली — Built for OPD Doctors, Male &amp;
              Female Panchakarma Therapists, Hospital Admins, and District AYUSH Officers.
            </p>
          </div>

          {/* Primary Actions: Admin/User Login + Create New Hospital */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onGoLogin('staff', false)}
              className="h-12 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Staff / Admin Login
            </button>
            <button
              type="button"
              onClick={() => onGoLogin('admin', true)}
              className="h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              Create New Hospital
            </button>
          </div>
        </section>

        {/* Panchakarma Gallery Section */}
        <section className="space-y-2.5">
          <div className="px-1 flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-extrabold text-slate-900">
                Panchakarma Gallery • पंचकर्म झलकियाँ
              </h2>
              <p className="text-[11px] text-slate-500">
                {galleryPhotos.length > 0
                  ? 'Uploaded directly from connected AYUSH Hospitals'
                  : 'Admins can upload live hospital & Panchakarma therapy photos after login'}
              </p>
            </div>
            <ImagePlus className="w-4 h-4 text-teal-700" />
          </div>

          {galleryPhotos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {galleryPhotos.map((photo) => (
                <div key={photo.id} className="ios-card overflow-hidden">
                  <img
                    src={photo.image_url}
                    alt={photo.title}
                    className="w-full h-36 object-cover bg-slate-100"
                  />
                  <div className="p-3">
                    <p className="text-xs font-bold text-slate-900 truncate">{photo.title}</p>
                    {photo.caption && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {photo.caption}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {DEFAULT_SHOWCASE_CARDS.map((card) => (
                <div
                  key={card.title}
                  className="ios-card p-3.5 space-y-1.5 bg-gradient-to-br from-white to-teal-50/40"
                >
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                    {card.tag}
                  </span>
                  <p className="text-[13px] font-bold text-slate-900 leading-snug">
                    {card.title}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-snug">{card.subtitle}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* About Key Capabilities */}
        <section className="space-y-2.5">
          <h2 className="px-1 text-[14px] font-extrabold text-slate-900">
            How पंचक्रम Works • प्रमुख विशेषताएँ
          </h2>
          <div className="ios-card divide-y divide-slate-100">
            {[
              {
                icon: Building2,
                title: 'Multi-Hospital Self-Onboarding',
                desc: 'Create a hospital & Admin account in seconds. All 95 official AYUSH therapies & rates are auto-seeded in isolated workspaces.',
              },
              {
                icon: Stethoscope,
                title: 'Dynamic 5+5 Capacity & Equal Doctor Quota',
                desc: 'Scales daily Male/Female therapist pools automatically, divides monthly quota equally across Doctors, and rolls over when full.',
              },
              {
                icon: CalendarCheck2,
                title: 'Holiday Auto-Skip & 3-Strike Attendance Rule',
                desc: 'Skips Sundays & Gazetted Holidays, shifts missed sessions on absence #1 & #2, and auto-cancels remaining slots on 3rd absence.',
              },
              {
                icon: Award,
                title: 'Employee of the Month & A4 Print Reports',
                desc: 'Live revenue & session spotlight for top therapists, daily fee clearance locks, and one-tap printable monthly A4 reports.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="p-4 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold text-slate-900">{item.title}</p>
                    <p className="text-[12px] text-slate-600 mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Hospitals Directory */}
        <section className="space-y-2.5">
          <div className="px-1 flex items-center justify-between">
            <h2 className="text-[14px] font-extrabold text-slate-900">
              Active AYUSH Hospitals ({hospitals.length})
            </h2>
            <button
              type="button"
              onClick={() => onGoLogin('admin', true)}
              className="text-xs font-bold text-teal-700 inline-flex items-center gap-0.5"
            >
              Add Hospital <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="ios-card divide-y divide-slate-100">
            {hospitals.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  No hospitals registered yet in Supabase.
                </p>
                <p className="text-[11px] text-slate-500">
                  Tap &ldquo;Create New Hospital&rdquo; to onboard your first hospital (e.g. 50
                  Bed AYUSH Hospital, Haldwani) and create its Admin account.
                </p>
              </div>
            ) : (
              hospitals.map((h) => (
                <div key={h.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {h.logo_url ? (
                      <img
                        src={h.logo_url}
                        alt={h.name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-bold text-slate-900 truncate">{h.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Dist. {h.district} {h.address ? `• ${h.address}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full shrink-0">
                    <ShieldCheck className="w-3 h-3" /> Active
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
