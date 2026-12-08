import { formatDisplayDate, formatSlotRangeDisplay } from './engine';
import { filterRealItems, isNoneItemsList, isNoneOil } from './panchakarma-items';
import { Gender, RequiredItem } from './types';

export interface WhatsAppDispatchPayload {
  hospitalName: string;
  patientName: string;
  patientAge: number;
  patientGender: Gender;
  patientMobile: string;
  registrationNo?: string;
  therapyName: string;
  durationMinutes: number;
  totalDays: number;
  scheduledDates: string[];
  slotTime?: string;
  prescribedOil?: string;
  requiredItems?: RequiredItem[];
  patientInstructions?: string;
  doctorName?: string;
  doctorMobile?: string;
  senderName: string;
  senderMobile: string;
  doctorInAppNotified?: boolean;
  companionTherapy?: {
    therapyName: string;
    durationMinutes: number;
    totalDays: number;
    scheduledDates: string[];
    slotTime?: string;
  };
}

export function cleanTenDigitMobile(mobile?: string | null): string {
  const digits = (mobile ?? '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

export function formatWhatsAppPhone(mobile?: string | null): string {
  const ten = cleanTenDigitMobile(mobile);
  return ten ? `91${ten}` : '';
}

export function getAppBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://panchkram.pages.dev';
}

export function buildWhatsAppUrl(mobile: string, text: string): string {
  const phone = formatWhatsAppPhone(mobile);
  if (!phone) return '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function formatScheduleSummary(dates: string[], slotTime?: string): string {
  const first = dates[0];
  const last = dates[dates.length - 1];
  const datePart =
    first && last && first !== last
      ? `${formatDisplayDate(first)} – ${formatDisplayDate(last)}`
      : first
        ? formatDisplayDate(first)
        : 'To be scheduled';
  const slotPart = slotTime ? ` (${formatSlotRangeDisplay(slotTime)})` : '';
  return `${datePart}${slotPart}`;
}

export function buildPatientWhatsAppMessage(p: WhatsAppDispatchPayload): string {
  const cleanPatMob = cleanTenDigitMobile(p.patientMobile);
  const patientLink = `${getAppBaseUrl()}/?portal=patient&mobile=${cleanPatMob}`;
  const scheduleLine = formatScheduleSummary(p.scheduledDates, p.slotTime);

  const realItems = filterRealItems(p.requiredItems);
  const hasOil = !isNoneOil(p.prescribedOil);
  const explicitNone = isNoneItemsList(p.requiredItems) && !hasOil;

  const lines: string[] = [
    `*नमस्ते ${p.patientName} जी* 🙏`,
    `*${p.hospitalName}* में आपकी पंचकर्म थेरेपी सफलतापूर्वक रजिस्टर व शेड्यूल हो गई है।`,
    '',
    `🩺 *थेरेपी (Therapy):* ${p.therapyName} (${p.durationMinutes} mins)`,
    ...(p.registrationNo ? [`🆔 *Reg No:* ${p.registrationNo}`] : []),
    `📅 *दिन व शेड्यूल:* ${p.totalDays} दिन • ${scheduleLine}`,
    ...(p.companionTherapy
      ? [
          `➕ *दूसरी थेरेपी (Companion):* ${p.companionTherapy.therapyName} (${p.companionTherapy.durationMinutes} mins) • ${p.companionTherapy.totalDays} दिन • ${formatScheduleSummary(p.companionTherapy.scheduledDates, p.companionTherapy.slotTime)}`,
        ]
      : []),
  ];

  if (hasOil) {
    lines.push(`💧 *तैल/औषधि (Oil):* ${p.prescribedOil}`);
  }
  if (explicitNone) {
    lines.push(`📦 *सामग्री:* कोई अतिरिक्त सामग्री साथ लाने की आवश्यकता नहीं है।`);
  } else if (realItems.length > 0) {
    lines.push(
      `📦 *साथ लाने का सामान:* ${realItems.map((i) => `${i.name} (${i.qty})`).join(', ')}`
    );
  }
  if (p.patientInstructions?.trim()) {
    lines.push(`🥗 *निर्देश/परहेज़:* ${p.patientInstructions.trim()}`);
  }
  if (p.doctorName) {
    lines.push(`👨‍⚕️ *परामर्श चिकित्सक:* Dr. ${p.doctorName}`);
  }

  lines.push(
    '',
    `🔗 *अपनी थेरेपी की फोटो, जानकारी व पूरा शेड्यूल देखने के लिए इस लिंक पर क्लिक करें:*`,
    patientLink,
    '',
    `— ${p.senderName} (${p.senderMobile})`
  );

  return lines.join('\n');
}

export function buildDoctorNotificationMessage(p: WhatsAppDispatchPayload): string {
  const cleanDocMob = cleanTenDigitMobile(p.doctorMobile);
  const cleanPatMob = cleanTenDigitMobile(p.patientMobile);
  const doctorLink = cleanDocMob
    ? `${getAppBaseUrl()}/?portal=doctor&mobile=${cleanDocMob}`
    : getAppBaseUrl();
  const scheduleLine = formatScheduleSummary(p.scheduledDates, p.slotTime);
  const genderLabel = p.patientGender === 'male' ? 'Male (पुरुष)' : 'Female (महिला)';

  const lines: string[] = [
    `*नमस्ते Dr. ${p.doctorName || 'Doctor'} जी* 🙏`,
    `आपका मरीज़ *${p.hospitalName}* में PanchKram पर रजिस्टर व शेड्यूल हो गया है:`,
    '',
    `👤 *मरीज़ (Patient):* ${p.patientName}`,
    `🎂 *उम्र / जेंडर:* ${p.patientAge} वर्ष • ${genderLabel}`,
    `📞 *मरीज़ मोबाइल:* ${cleanPatMob || p.patientMobile}`,
    ...(p.registrationNo ? [`🆔 *Reg No:* ${p.registrationNo}`] : []),
    `🩺 *थेरेपी (Therapy):* ${p.therapyName} (${p.durationMinutes} mins)`,
    `📅 *थेरेपी प्लान:* ${p.totalDays} दिन • ${scheduleLine}`,
    ...(p.companionTherapy
      ? [
          `➕ *दूसरी थेरेपी:* ${p.companionTherapy.therapyName} (${p.companionTherapy.durationMinutes} mins) • ${p.companionTherapy.totalDays} दिन • ${formatScheduleSummary(p.companionTherapy.scheduledDates, p.companionTherapy.slotTime)}`,
        ]
      : []),
    `🧑‍🔧 *रजिस्टरकर्ता (Therapist):* ${p.senderName} (${p.senderMobile})`,
    '',
    `🔗 *पूरी डिटेल देखने के लिए डॉक्टर पोर्टल लिंक:*`,
    doctorLink,
  ];

  return lines.join('\n');
}
