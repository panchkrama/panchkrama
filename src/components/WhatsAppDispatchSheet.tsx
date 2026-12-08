'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, MessageCircle, Stethoscope, UserCheck } from 'lucide-react';
import {
  buildDoctorNotificationMessage,
  buildPatientWhatsAppMessage,
  buildWhatsAppUrl,
  cleanTenDigitMobile,
  WhatsAppDispatchPayload,
} from '@/lib/whatsapp';
import { SheetModal } from './ui/SheetModal';

interface WhatsAppDispatchSheetProps {
  payload: WhatsAppDispatchPayload | null;
  onClose: () => void;
}

export function WhatsAppDispatchSheet({ payload, onClose }: WhatsAppDispatchSheetProps) {
  const [copiedTarget, setCopiedTarget] = useState<'patient' | 'doctor' | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  if (!payload) {
    return (
      <SheetModal open={false} onClose={onClose} title="Send WhatsApp Updates">
        <div />
      </SheetModal>
    );
  }

  const patientText = buildPatientWhatsAppMessage(payload);
  const patientWaUrl = buildWhatsAppUrl(payload.patientMobile, patientText);
  const doctorText = buildDoctorNotificationMessage(payload);
  const doctorWaUrl = payload.doctorMobile
    ? buildWhatsAppUrl(payload.doctorMobile, doctorText)
    : '';

  async function handleCopy(target: 'patient' | 'doctor', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2500);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <SheetModal
      open={Boolean(payload)}
      onClose={onClose}
      title="1-Tap WhatsApp Dispatch"
      subtitle="आपके अपने WhatsApp नंबर से तुरंत संदेश भेजें"
    >
      <div className="space-y-3.5">
        {/* Summary Card */}
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-emerald-950">
                {payload.patientName} ({payload.patientAge}y{' '}
                {payload.patientGender === 'male' ? 'M' : 'F'}) • {payload.totalDays}d{' '}
                {payload.therapyName}
              </p>
              <p className="text-emerald-800 font-medium">
                {payload.doctorInAppNotified
                  ? `✓ Dr. ${payload.doctorName || 'Doctor'} को ऐप में ऑटोमैटिक सूचना भेज दी गई है।`
                  : 'शेड्यूल सेव हो गया है। नीचे 1-क्लिक से WhatsApp भेजें:'}
              </p>
            </div>
          </div>
        </div>

        {/* 1. Patient WhatsApp CTA */}
        {patientWaUrl && (
          <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                Patient WhatsApp ({cleanTenDigitMobile(payload.patientMobile)})
              </span>
              <button
                type="button"
                onClick={() => handleCopy('patient', patientText)}
                className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              >
                {copiedTarget === 'patient' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              थेरेपी की डिटेल, शेड्यूल, सामान व डायरेक्ट ऐप लिंक मरीज़ के WhatsApp पर भेजें:
            </p>
            <a
              href={patientWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-xl bg-[#25D366] hover:bg-[#1fb959] text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Send WhatsApp to Patient
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* 2. Referring Doctor WhatsApp CTA */}
        {doctorWaUrl && (
          <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 flex items-center gap-1.5">
                <Stethoscope className="w-4 h-4 text-teal-700" />
                Dr. {payload.doctorName} ({cleanTenDigitMobile(payload.doctorMobile)})
              </span>
              <button
                type="button"
                onClick={() => handleCopy('doctor', doctorText)}
                className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              >
                {copiedTarget === 'doctor' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              डॉक्टर को मरीज़ का नाम, उम्र, जेंडर, मोबाइल, प्लान की गई थेरेपी व लिंक भेजें:
            </p>
            <a
              href={doctorWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Notify Dr. {payload.doctorName} on WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Collapsible Message Preview */}
        <div>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="text-[11px] font-semibold text-teal-700 hover:underline"
          >
            {showPreview ? 'Hide message text ▲' : 'Preview WhatsApp messages ▼'}
          </button>
          {showPreview && (
            <div className="mt-2 space-y-2">
              <pre className="p-2.5 rounded-xl bg-slate-100 text-[10px] text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                {patientText}
              </pre>
              {doctorWaUrl && (
                <pre className="p-2.5 rounded-xl bg-slate-100 text-[10px] text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                  {doctorText}
                </pre>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-xl bg-slate-900 text-white font-bold text-xs"
        >
          Done • बंद करें
        </button>
      </div>
    </SheetModal>
  );
}
