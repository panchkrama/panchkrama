'use client';

import React, { useMemo, useState } from 'react';
import {
  BellRing,
  ChevronRight,
  Megaphone,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import {
  createDoOrder,
  markMessagesRead,
  sendChatMessage,
  toggleDoOrderActive,
} from '@/lib/store';
import { PanchkramDataSnapshot, User } from '@/lib/types';
import { Avatar } from './ui/Avatar';

interface MessagesViewProps {
  user: User;
  snapshot: PanchkramDataSnapshot;
  hospitalId: string;
  onRefresh: () => Promise<void>;
}

interface ContactTarget {
  id: string; // user.id or "patient:<mobile>"
  type: 'staff' | 'patient';
  name: string;
  subtitle: string;
  photoUrl?: string | null;
  hospitalId: string;
  unreadCount: number;
}

export function MessagesView({
  user,
  snapshot,
  hospitalId,
  onRefresh,
}: MessagesViewProps) {
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  // DO Flash Order state
  const [orderTitle, setOrderTitle] = useState('');
  const [orderMsg, setOrderMsg] = useState('');
  const [orderHospitalId, setOrderHospitalId] = useState<string>('ALL');
  const [orderSaving, setOrderSaving] = useState(false);

  const userHospital = snapshot.hospitals.find((h) => h.id === user.hospital_id);
  const districtHospitals = snapshot.hospitals.filter(
    (h) => h.district.toLowerCase() === (userHospital?.district ?? '').toLowerCase()
  );

  // Build strict role-scoped contact list
  const contacts: ContactTarget[] = useMemo(() => {
    const list: ContactTarget[] = [];
    const seen = new Set<string>();

    const countUnread = (senderId: string) =>
      snapshot.chatMessages.filter(
        (m) => m.recipient_id === user.id && m.sender_id === senderId && !m.is_read
      ).length;

    const addStaff = (u: User, label: string) => {
      if (u.id === user.id || !u.is_active || seen.has(u.id)) return;
      seen.add(u.id);
      list.push({
        id: u.id,
        type: 'staff',
        name: u.name,
        subtitle: label,
        photoUrl: u.photo_url,
        hospitalId: u.hospital_id,
        unreadCount: countUnread(u.id),
      });
    };

    if (user.role === 'district_officer') {
      // DO can chat directly with Doctors, Therapists & Admins across district hospitals
      for (const h of districtHospitals) {
        for (const u of snapshot.users) {
          if (
            u.hospital_id === h.id &&
            (u.role === 'admin' ||
              u.role === 'doctor' ||
              u.role === 'therapist' ||
              u.role === 'nodal')
          ) {
            addStaff(u, `${u.role === 'nodal' ? 'REG NODAL' : u.role.toUpperCase()} • ${h.name}`);
          }
        }
      }
    } else if (user.role === 'admin') {
      // Admin chats with Doctors, Therapists, Reg Nodal & DO
      for (const u of snapshot.users) {
        if (
          u.hospital_id === hospitalId &&
          (u.role === 'doctor' || u.role === 'therapist' || u.role === 'nodal')
        ) {
          addStaff(
            u,
            u.role === 'doctor'
              ? 'Doctor'
              : u.role === 'nodal'
                ? 'Registration Nodal'
                : 'Panchakarma Therapist'
          );
        } else if (
          u.role === 'district_officer' &&
          districtHospitals.some((dh) => dh.id === u.hospital_id)
        ) {
          addStaff(u, 'District Ayurvedic & Unani Officer (DAUO)');
        }
      }
    } else if (user.role === 'doctor') {
      // Doctor chats with their own Patients + all Therapists + Reg Nodal + Admin + DO
      const myPatients = snapshot.referrals.filter(
        (r) => r.hospital_id === hospitalId && r.doctor_id === user.id && r.patient_mobile
      );
      for (const p of myPatients) {
        const pid = `patient:${p.patient_mobile}`;
        if (!seen.has(pid)) {
          seen.add(pid);
          list.push({
            id: pid,
            type: 'patient',
            name: `${p.patient_name} (Patient)`,
            subtitle: `${p.patient_mobile}${p.registration_no ? ` • Reg #${p.registration_no}` : ''}`,
            hospitalId: p.hospital_id,
            unreadCount: countUnread(pid),
          });
        }
      }
      for (const u of snapshot.users) {
        if (
          u.hospital_id === hospitalId &&
          (u.role === 'therapist' || u.role === 'admin' || u.role === 'nodal')
        ) {
          addStaff(
            u,
            u.role === 'therapist'
              ? 'Panchakarma Therapist'
              : u.role === 'nodal'
                ? 'Registration Nodal'
                : 'Hospital Admin'
          );
        } else if (
          u.role === 'district_officer' &&
          districtHospitals.some((dh) => dh.id === u.hospital_id)
        ) {
          addStaff(u, 'District Ayurvedic & Unani Officer (DAUO)');
        }
      }
    } else if (user.role === 'therapist' || user.role === 'nodal') {
      // Therapist & Reg Nodal chat with Doctors + Peers + Admin + DO
      for (const u of snapshot.users) {
        if (
          u.hospital_id === hospitalId &&
          (u.role === 'doctor' || u.role === 'admin' || u.role === 'therapist' || u.role === 'nodal')
        ) {
          addStaff(
            u,
            u.role === 'doctor'
              ? 'Doctor'
              : u.role === 'admin'
                ? 'Hospital Admin'
                : u.role === 'nodal'
                  ? 'Registration Nodal'
                  : 'Panchakarma Therapist'
          );
        } else if (
          u.role === 'district_officer' &&
          districtHospitals.some((dh) => dh.id === u.hospital_id)
        ) {
          addStaff(u, 'District Ayurvedic & Unani Officer (DAUO)');
        }
      }
    }

    return list.sort((a, b) => b.unreadCount - a.unreadCount);
  }, [user, hospitalId, snapshot.users, snapshot.referrals, snapshot.chatMessages, districtHospitals]);

  const activeContact =
    contacts.find((c) => c.id === selectedContactId) ?? contacts[0] ?? null;

  const threadMessages = useMemo(() => {
    if (!activeContact) return [];
    return snapshot.chatMessages.filter(
      (m) =>
        (m.sender_id === user.id && m.recipient_id === activeContact.id) ||
        (m.sender_id === activeContact.id && m.recipient_id === user.id)
    );
  }, [snapshot.chatMessages, user.id, activeContact]);

  async function handleSelectContact(c: ContactTarget) {
    setSelectedContactId(c.id);
    if (c.unreadCount > 0) {
      await markMessagesRead(user.id, c.id);
      await onRefresh();
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeContact || !msgText.trim()) return;
    setSending(true);
    try {
      await sendChatMessage({
        hospitalId: activeContact.hospitalId,
        senderType: 'staff',
        senderId: user.id,
        senderName: user.name,
        senderRole: user.role,
        recipientType: activeContact.type,
        recipientId: activeContact.id,
        message: msgText,
      });
      setMsgText('');
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  async function handleSendDoOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderTitle.trim() || !orderMsg.trim()) return;
    setOrderSaving(true);
    try {
      await createDoOrder({
        district: userHospital?.district ?? 'Nainital',
        hospitalId: orderHospitalId === 'ALL' ? null : orderHospitalId,
        sender: user,
        title: orderTitle,
        message: orderMsg,
      });
      setOrderTitle('');
      setOrderMsg('');
      await onRefresh();
    } finally {
      setOrderSaving(false);
    }
  }

  const districtOrders = useMemo(
    () =>
      snapshot.doOrders.filter(
        (o) =>
          o.district.toLowerCase() === (userHospital?.district ?? '').toLowerCase()
      ),
    [snapshot.doOrders, userHospital?.district]
  );

  return (
    <div className="space-y-4">
      {/* DO Broadcast Flash Order Panel (Only for District Officer) */}
      {user.role === 'district_officer' && (
        <div className="ios-card p-4 space-y-3 border-amber-200/80">
          <h3 className="text-[14px] font-extrabold text-slate-900 flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-amber-600" />
            Send DAUO Flash Order • डीएयूओ आदेश जारी करें
          </h3>
          <form onSubmit={handleSendDoOrder} className="space-y-2.5">
            <select
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                const [t, m] = v.split('||');
                setOrderTitle(t);
                setOrderMsg(m);
              }}
              className="w-full h-10 px-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs font-bold text-amber-950"
            >
              <option value="">-- Quick DAUO Order Template (1-Tap Fill) --</option>
              <option value="Strict Attendance & 3-Strike Rule||सभी चिकित्सक सहायक प्रतिदिन समय पर उपस्थिति दर्ज करें और 3-Strike नियम का पालन करें।">
                Strict Attendance &amp; 3-Strike Rule
              </option>
              <option value="Daily Fee Clearance Mandatory||बिना पूर्ण शुल्क जमा किए कोई भी पंचकर्म कोर्स क्लोज़ न किया जाए।">
                Daily Fee Clearance Mandatory
              </option>
              <option value="Follow Seasonal OPD Timings||अस्पताल के निर्धारित मासिक समय के अनुसार ही थेरेपी स्लॉट बुक करें।">
                Follow Seasonal OPD Timings
              </option>
              <option value="Update Staff Photos & Monthly Report||सभी डॉक्टर व थेरेपिस्ट अपनी प्रोफ़ाइल फोटो अपलोड करें और मासिक रिपोर्ट तैयार रखें।">
                Update Staff Photos &amp; Monthly Report
              </option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={orderTitle}
                onChange={(e) => setOrderTitle(e.target.value)}
                placeholder="Order Subject *"
                className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
              />
              <select
                value={orderHospitalId}
                onChange={(e) => setOrderHospitalId(e.target.value)}
                className="h-10 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
              >
                <option value="ALL">All District Hospitals</option>
                {districtHospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={orderMsg}
              onChange={(e) => setOrderMsg(e.target.value)}
              placeholder="Write official DAUO directive (flashes at top for all employees on login)..."
              className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <button
              type="submit"
              disabled={orderSaving}
              className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <BellRing className="w-3.5 h-3.5" />
              {orderSaving ? 'Broadcasting...' : 'Broadcast Flash Order'}
            </button>
          </form>

          {districtOrders.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              {districtOrders.slice(0, 4).map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-3 py-2 rounded-xl"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {o.title} {o.is_active ? '• ACTIVE' : '• Closed'}
                    </p>
                    <p className="text-slate-500 truncate">{o.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleDoOrderActive(o.id, !o.is_active);
                      await onRefresh();
                    }}
                    className="text-rose-600 font-bold shrink-0 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {o.is_active ? 'Stop' : 'Re-open'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scoped Contact List */}
      <div className="ios-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
            Direct Chat &amp; Patient Queries ({contacts.length})
          </h3>
        </div>

        {contacts.length === 0 ? (
          <p className="p-5 text-xs text-slate-500">
            No contacts available yet. Admin must add staff or patients must register with a mobile number.
          </p>
        ) : (
          <div className="flex gap-2 overflow-x-auto no-scrollbar p-3 border-b border-slate-100 bg-slate-50/50">
            {contacts.map((c) => {
              const selected = activeContact?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectContact(c)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-2xl border text-left shrink-0 transition-colors ${
                    selected
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Avatar name={c.name} photoUrl={c.photoUrl} size="sm" />
                  <div className="max-w-[130px]">
                    <p className="text-xs font-bold truncate">{c.name}</p>
                    <p
                      className={`text-[10px] truncate ${
                        selected ? 'text-teal-100' : 'text-slate-500'
                      }`}
                    >
                      {c.subtitle}
                    </p>
                  </div>
                  {c.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Active Conversation */}
        {activeContact && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={activeContact.name}
                  photoUrl={activeContact.photoUrl}
                  size="sm"
                />
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {activeContact.name}
                  </p>
                  <p className="text-[10px] text-slate-500">{activeContact.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300" />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto py-1">
              {threadMessages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Start conversation with {activeContact.name}
                </p>
              ) : (
                threadMessages.map((m) => {
                  const isMe = m.sender_id === user.id;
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
                'कल समय पर आएं',
                'तैल व सामान साथ लाएं',
                'हल्का गर्म भोजन व गर्म पानी लें',
                'स्लॉट कन्फर्म है ✓',
              ].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setMsgText(chip)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 whitespace-nowrap tap-spring"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex gap-2 pt-1.5 border-t border-slate-100">
              <input
                type="text"
                required
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={`Message ${activeContact.name}...`}
                className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <button
                type="submit"
                disabled={sending || !msgText.trim()}
                className="h-11 px-4 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
