'use client';

import React, { useMemo, useState } from 'react';
import {
  Clock,
  Droplets,
  IndianRupee,
  Info,
  LogOut,
  MessageCircle,
  PackageCheck,
  Send,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  formatDisplayDate,
  formatSlotRangeDisplay,
  getReferralTherapies,
  getReferralVisitMinutes,
} from '@/lib/engine';
import {
  filterRealItems,
  getTherapyBlueprint,
  isNoneItemsList,
  isNoneOil,
} from '@/lib/panchakarma-items';
import { markMessagesRead, sendChatMessage } from '@/lib/store';
import { getTherapyThumbnailUrl } from '@/lib/therapy-images';
import { PanchkramDataSnapshot, PatientSessionProfile } from '@/lib/types';
import { AnimatedCheckmark } from './ui/AnimatedCheckmark';
import { Avatar } from './ui/Avatar';
import { PanchkramLogo } from './ui/PanchkramLogo';

interface PatientPortalViewProps {
  patient: PatientSessionProfile;
  snapshot: PanchkramDataSnapshot;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function PatientPortalView({
  patient,
  snapshot,
  onRefresh,
  onLogout,
}: PatientPortalViewProps) {
  const [activeTab, setActiveTab] = useState<'my_plan' | 'query'>('my_plan');
  const [queryText, setQueryText] = useState('');
  const [sending, setSending] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
    summary: string;
  } | null>(null);

  const therapyMap = useMemo(
    () => new Map(snapshot.therapies.map((t) => [t.id, t])),
    [snapshot.therapies]
  );
  const userMap = useMemo(
    () => new Map(snapshot.users.map((u) => [u.id, u])),
    [snapshot.users]
  );
  const hospitalMap = useMemo(
    () => new Map(snapshot.hospitals.map((h) => [h.id, h])),
    [snapshot.hospitals]
  );

  const myReferrals = useMemo(
    () => snapshot.referrals.filter((r) => r.patient_mobile === patient.mobile),
    [snapshot.referrals, patient.mobile]
  );

  const primaryRef = myReferrals[0];
  const primaryDoctor = primaryRef?.doctor_id ? userMap.get(primaryRef.doctor_id) : undefined;
  const primaryHospital = primaryRef
    ? hospitalMap.get(primaryRef.hospital_id)
    : hospitalMap.get(patient.hospitalId);

  const patientKey = `patient:${patient.mobile}`;

  // Patient can chat ONLY with their referring Doctor
  const myMessages = useMemo(() => {
    if (!primaryDoctor) return [];
    return snapshot.chatMessages.filter(
      (m) =>
        (m.sender_id === patientKey && m.recipient_id === primaryDoctor.id) ||
        (m.sender_id === primaryDoctor.id && m.recipient_id === patientKey)
    );
  }, [snapshot.chatMessages, patientKey, primaryDoctor]);

  const unreadFromDoc = myMessages.filter(
    (m) => m.recipient_id === patientKey && !m.is_read
  ).length;

  async function openQueryTab() {
    setActiveTab('query');
    if (primaryDoctor && unreadFromDoc > 0) {
      await markMessagesRead(patientKey, primaryDoctor.id);
      await onRefresh();
    }
  }

  async function handleSendQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!queryText.trim() || !primaryDoctor || !primaryRef) return;
    setSending(true);
    try {
      await sendChatMessage({
        hospitalId: primaryRef.hospital_id,
        senderType: 'patient',
        senderId: patientKey,
        senderName: primaryRef.patient_name,
        senderRole: 'patient',
        recipientType: 'staff',
        recipientId: primaryDoctor.id,
        referralId: primaryRef.id,
        message: queryText,
      });
      setQueryText('');
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#F2F4F4]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/85 border-b border-black/[0.06]">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <PanchkramLogo size="sm" hospitalLogoUrl={primaryHospital?.logo_url} />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold text-slate-900 truncate">
                {primaryRef?.patient_name ?? patient.patientName}
              </p>
              <p className="text-[10px] font-semibold text-teal-700 truncate">
                Patient Portal • {primaryHospital?.name ?? 'AYUSH Hospital'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* Segmented Tab */}
        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('my_plan')}
            className={`py-2 rounded-lg transition-all ${
              activeTab === 'my_plan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            My Therapy &amp; Items ({myReferrals.length})
          </button>
          <button
            type="button"
            onClick={openQueryTab}
            className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'query' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Ask Doctor
            {unreadFromDoc > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px]">
                {unreadFromDoc}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'my_plan' && (
          <div className="space-y-4">
            {myReferrals.map((ref) => {
              const refTherapies = getReferralTherapies(ref, therapyMap);
              const th = refTherapies[0] ?? therapyMap.get(ref.therapy_id);
              const visitMins = getReferralVisitMinutes(ref, therapyMap);
              const doc = ref.doctor_id ? userMap.get(ref.doctor_id) : undefined;
              const thumbUrl = getTherapyThumbnailUrl(th?.name ?? '', th?.image_url);
              const blueprint = getTherapyBlueprint(th?.name ?? '', th);
              const sessions = snapshot.sessions
                .filter((s) => s.referral_id === ref.id && s.status !== 'cancelled')
                .sort((a, b) => a.day_number - b.day_number || a.scheduled_date.localeCompare(b.scheduled_date));
              const doneCount = sessions.filter((s) => s.status === 'completed').length;
              const pct = Math.min(100, Math.round((doneCount / Math.max(1, ref.total_days)) * 100));

              return (
                <div key={ref.id} className="space-y-3">
                  {/* Main Therapy Overview Card with Visual Therapy Photo & How-It-Works */}
                  <div className="ios-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              url: thumbUrl,
                              title: th?.name ?? 'Panchakarma Therapy',
                              summary: blueprint.summary,
                            })
                          }
                          className="relative group shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 tap-spring"
                          title="Tap to see therapy photo"
                        >
                          <img
                            src={thumbUrl}
                            alt={th?.name ?? 'Therapy'}
                            className="w-20 h-16 object-cover"
                          />
                          <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-[16px] font-extrabold text-slate-900 leading-snug">
                              {refTherapies.length > 1
                                ? refTherapies.map((t) => t.name).join(' + ')
                                : th?.name}
                            </h2>
                            {ref.registration_no && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                                Reg #{ref.registration_no}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {visitMins > 0 ? `${visitMins} mins/day` : `${th?.duration_minutes} mins/day`} •{' '}
                            {ref.total_days} Days Course
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                          ref.payment_cleared
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {ref.payment_cleared ? 'Paid ✓' : `Paid ₹${ref.paid_fee}/₹${ref.total_fee}`}
                      </span>
                    </div>

                    {/* How this therapy is done */}
                    <div className="rounded-xl bg-teal-50/70 border border-teal-100 px-3 py-2 text-xs text-teal-950 flex items-start gap-2">
                      <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-800">
                          यह थेरेपी कैसी होनी है • How Therapy Works
                        </p>
                        <p className="mt-0.5 leading-snug">{blueprint.summary}</p>
                      </div>
                    </div>

                    {/* Doctor Info with Photo */}
                    {doc && (
                      <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                        <Avatar name={doc.name} photoUrl={doc.photo_url} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{doc.name}</p>
                          <p className="text-[10px] text-slate-500">Prescribing AYUSH Doctor</p>
                        </div>
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-slate-700 tabular-nums">
                        <span>Course Progress • प्रगति</span>
                        <span>
                          {doneCount} / {ref.total_days} Days Done
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all duration-700 ease-out"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Special Diet & Instructions Note */}
                  {ref.patient_instructions && (
                    <div className="ios-card p-4 border-l-4 border-l-teal-600 space-y-1">
                      <p className="text-xs font-extrabold text-teal-900 flex items-center gap-1.5">
                        <Utensils className="w-4 h-4 text-teal-700" />
                        Doctor / Therapist Note • आज का परहेज़ व निर्देश
                      </p>
                      <p className="text-[13px] text-slate-800 leading-relaxed">
                        {ref.patient_instructions}
                      </p>
                    </div>
                  )}

                  {/* Prescribed Oil & Required Items Checklist */}
                  {(() => {
                    const hasOil = !isNoneOil(ref.prescribed_oil);
                    const realItems = filterRealItems(ref.required_items);
                    const explicitNone = isNoneItemsList(ref.required_items) && !hasOil;
                    if (!hasOil && realItems.length === 0 && !explicitNone) return null;
                    return (
                      <div className="ios-card p-4 space-y-3">
                        <h3 className="text-[14px] font-extrabold text-slate-900 flex items-center gap-1.5">
                          <PackageCheck className="w-4 h-4 text-teal-700" />
                          Items to Bring • थेरेपी के लिए साथ लाने वाला सामान
                        </h3>

                        {explicitNone && (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs text-emerald-950 font-semibold">
                            None Required • इस थेरेपी में मरीज़ को कोई तेल या सामग्री साथ लाने की आवश्यकता नहीं है।
                          </div>
                        )}

                        {hasOil && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-xs">
                            <Droplets className="w-4 h-4 text-amber-700 shrink-0" />
                            <div>
                              <span className="font-semibold text-amber-900">Oil / Medicine: </span>
                              <strong className="text-slate-900">{ref.prescribed_oil}</strong>
                            </div>
                          </div>
                        )}

                        {realItems.length > 0 && (
                          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                            {realItems.map((item) => (
                              <div
                                key={item.name}
                                className="px-3 py-2 flex items-center justify-between text-xs"
                              >
                                <span className="font-semibold text-slate-800">{item.name}</span>
                                <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full">
                                  {item.qty}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Day-by-Day Attendance & Payment Tracker */}
                  <div className="ios-card p-4 space-y-2.5">
                    <h3 className="text-[13px] font-bold text-slate-900">
                      Daily Therapy &amp; Payment Log • दैनिक विवरण
                    </h3>
                    {sessions.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Dates are being scheduled by the Panchakarma Therapist.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {sessions.map((s) => {
                          const therapist = s.performed_by_user_id
                            ? userMap.get(s.performed_by_user_id)
                            : undefined;
                          return (
                            <div
                              key={s.id}
                              className="py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {therapist ? (
                                  <Avatar
                                    name={therapist.name}
                                    photoUrl={therapist.photo_url}
                                    size="sm"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center font-bold text-[11px] shrink-0">
                                    D{s.day_number}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">
                                    Day {s.day_number} • {formatDisplayDate(s.scheduled_date)}
                                  </p>
                                  <p className="text-[11px] text-slate-500 inline-flex items-center gap-1 flex-wrap">
                                    <Clock className="w-3 h-3" />
                                    {s.slot_time
                                      ? formatSlotRangeDisplay(s.slot_time)
                                      : `${th?.duration_minutes ?? 30} mins`}
                                    {therapist ? ` • ${therapist.name}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0 space-y-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    s.status === 'completed'
                                      ? 'bg-emerald-50 text-emerald-700 animate-pop-bounce'
                                      : s.status === 'absent'
                                        ? 'bg-rose-50 text-rose-700'
                                        : 'bg-sky-50 text-sky-700'
                                  }`}
                                >
                                  {s.status === 'completed' && (
                                    <AnimatedCheckmark size={14} />
                                  )}
                                  {s.status === 'completed'
                                    ? 'Therapy Done'
                                    : s.status === 'absent'
                                      ? 'Absent'
                                      : 'Scheduled'}
                                </span>
                                <p className="text-[10px] font-bold tabular-nums text-slate-600 flex items-center justify-end gap-0.5">
                                  <IndianRupee className="w-2.5 h-2.5" />
                                  {s.daily_fee_amount}{' '}
                                  {s.is_fee_paid ? (
                                    <span className="text-emerald-700 inline-flex items-center gap-0.5 animate-pop-bounce">
                                      ✓ Paid
                                    </span>
                                  ) : (
                                    <span className="text-amber-700">Pending</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Ask Doctor / Query Thread */}
        {activeTab === 'query' && (
          <div className="ios-card p-4 space-y-3">
            {primaryDoctor ? (
              <>
                <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-100">
                  <Avatar
                    name={primaryDoctor.name}
                    photoUrl={primaryDoctor.photo_url}
                    size="md"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900">{primaryDoctor.name}</p>
                    <p className="text-[11px] text-slate-500">
                      Your Referring AYUSH Doctor • अपने डॉक्टर से सवाल पूछें
                    </p>
                  </div>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto py-1">
                  {myMessages.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Send a query about your Panchakarma diet, items, or schedule.
                    </p>
                  ) : (
                    myMessages.map((m) => {
                      const isMe = m.sender_id === patientKey;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs ${
                              isMe
                                ? 'bg-teal-700 text-white rounded-br-sm'
                                : 'bg-slate-100 text-slate-900 rounded-bl-sm'
                            }`}
                          >
                            <p>{m.message}</p>
                            <p
                              className={`text-[9px] mt-1 ${
                                isMe ? 'text-teal-100' : 'text-slate-400'
                              }`}
                            >
                              {new Date(m.created_at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-1">
                  {[
                    'तेल कौन सा लाना है?',
                    'आज क्या खाना है / परहेज़?',
                    'आज की थेरेपी का समय?',
                    'थेरेपी के बाद हल्की असहजता है',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setQueryText(chip)}
                      className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 whitespace-nowrap tap-spring"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendQuery} className="flex gap-2 pt-1.5 border-t border-slate-100">
                  <input
                    type="text"
                    required
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Write your query to Doctor..."
                    className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={sending || !queryText.trim()}
                    className="h-11 px-4 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </>
            ) : (
              <p className="text-xs text-slate-500">Doctor details unavailable.</p>
            )}
          </div>
        )}
      </main>

      {/* Photo Preview Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl animate-card-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="w-full aspect-[4/3] object-cover bg-slate-100"
              />
              <button
                type="button"
                aria-label="Close photo"
                onClick={() => setPreviewPhoto(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-1.5">
              <h3 className="text-sm font-extrabold text-slate-900">{previewPhoto.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{previewPhoto.summary}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
