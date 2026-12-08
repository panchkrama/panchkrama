'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  LogOut,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { formatDisplayDate } from '@/lib/engine';
import { reviewHospitalRequest } from '@/lib/store';
import { PanchkramDataSnapshot, SuperAdminSession } from '@/lib/types';
import { PanchkramLogo } from './ui/PanchkramLogo';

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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);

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
                Hospital Approval &amp; Governance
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

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-16 space-y-5">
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
                          Admin: {adminUser?.name ?? 'Pending'} ({adminUser?.mobile ?? h.created_by_mobile})
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Requested {formatDisplayDate(h.created_at.slice(0, 10))}
                        </p>
                      </div>
                    </div>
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
                return (
                  <div key={h.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{h.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-2 tabular-nums">
                        <span>Dist. {h.district}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {staffCount} staff
                        </span>
                        <span>•</span>
                        <span>{refCount} referrals</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === h.id}
                      onClick={() => handleDecision(h.id, h.name, 'rejected')}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold shrink-0"
                    >
                      Suspend
                    </button>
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
              {rejectedHospitals.map((h) => (
                <div key={h.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-700 truncate">{h.name}</p>
                    <p className="text-xs text-slate-500">Dist. {h.district}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === h.id}
                    onClick={() => handleDecision(h.id, h.name, 'approved')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold shrink-0"
                  >
                    Re-Approve
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
