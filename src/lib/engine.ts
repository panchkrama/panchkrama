import {
  DoctorQuotaSummary,
  EmployeeOfMonthStats,
  Gender,
  Holiday,
  Hospital,
  HospitalTiming,
  PatientReferral,
  PerformedBy,
  PoolQuota,
  SystemSettings,
  TherapyCategory,
  TherapyMaster,
  TherapySession,
  TopTherapyStat,
  User,
} from './types';

export function formatDateISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function getMonthKey(dateInput: string | Date = new Date()): string {
  if (typeof dateInput === 'string') {
    return dateInput.slice(0, 7);
  }
  return formatDateISO(dateInput).slice(0, 7);
}

export function getNextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function formatDisplayDate(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return formatDateISO(dt);
}

export function isSundayISO(dateISO: string): boolean {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

export function isHolidayOrSunday(
  dateISO: string,
  holidays: Holiday[],
  hospitalId: string
): { blocked: boolean; reason?: string } {
  if (isSundayISO(dateISO)) {
    return { blocked: true, reason: 'Sunday (रविवार अवकाश)' };
  }
  const found = holidays.find(
    (h) => h.hospital_id === hospitalId && h.holiday_date === dateISO
  );
  if (found) {
    return { blocked: true, reason: `Holiday: ${found.occasion_name}` };
  }
  return { blocked: false };
}

export function getDailyPoolCapacity(
  settings: SystemSettings | undefined,
  gender: Gender,
  category: 'long' | 'short'
): number {
  if (!settings) return 0;
  const therapists =
    gender === 'male' ? settings.active_male_therapists : settings.active_female_therapists;
  const perTherapist =
    category === 'long'
      ? settings.long_per_therapist_per_day
      : settings.short_per_therapist_per_day;
  return Math.max(0, therapists * perTherapist);
}

export function computeDoctorQuota(
  hospitalId: string,
  doctorId: string,
  monthKey: string,
  settings: SystemSettings | undefined,
  users: User[],
  referrals: PatientReferral[],
  therapies: TherapyMaster[]
): DoctorQuotaSummary {
  const doctor = users.find((u) => u.id === doctorId);
  const activeDoctors = users.filter(
    (u) => u.hospital_id === hospitalId && u.role === 'doctor' && u.is_active
  );
  const activeDoctorsCount = Math.max(1, activeDoctors.length);
  const workingDays = settings?.working_days_per_month ?? 24;

  const therapyMap = new Map(therapies.map((t) => [t.id, t]));
  const hospitalMonthReferrals = referrals.filter(
    (r) =>
      r.hospital_id === hospitalId &&
      r.quota_month === monthKey &&
      r.status !== 'dropped_absent'
  );

  const buildPool = (gender: Gender, category: 'long' | 'short'): PoolQuota => {
    const dailyCap = getDailyPoolCapacity(settings, gender, category);
    const totalCapacity = dailyCap * workingDays;
    const perDoctorQuota = Math.floor(totalCapacity / activeDoctorsCount);

    const matchingRefs = hospitalMonthReferrals.filter((r) => {
      const t = therapyMap.get(r.therapy_id);
      return t && t.performed_by !== 'doctor' && t.category === category && r.gender === gender;
    });

    const totalUsedHospital = matchingRefs.reduce((sum, r) => sum + r.total_days, 0);
    const usedByDoctor = matchingRefs
      .filter((r) => r.doctor_id === doctorId)
      .reduce((sum, r) => sum + r.total_days, 0);

    return {
      totalCapacity,
      perDoctorQuota,
      usedByDoctor,
      remainingForDoctor: Math.max(0, perDoctorQuota - usedByDoctor),
      totalUsedHospital,
    };
  };

  const docRefs = referrals.filter(
    (r) => r.hospital_id === hospitalId && r.doctor_id === doctorId && r.quota_month === monthKey
  );
  const doctorProceduresCount = docRefs.filter((r) => {
    const t = therapyMap.get(r.therapy_id);
    return t?.performed_by === 'doctor';
  }).length;

  return {
    doctorId,
    doctorName: doctor?.name ?? 'Doctor',
    monthKey,
    activeDoctorsCount,
    maleLong: buildPool('male', 'long'),
    maleShort: buildPool('male', 'short'),
    femaleLong: buildPool('female', 'long'),
    femaleShort: buildPool('female', 'short'),
    doctorProceduresCount,
    totalReferredPatients: docRefs.length,
  };
}

export function getRemainingPoolQuota(
  summary: DoctorQuotaSummary,
  gender: Gender,
  category: TherapyCategory,
  performedBy: PerformedBy = 'therapist'
): PoolQuota | null {
  if (performedBy === 'doctor') return null;
  if (gender === 'male' && category === 'long') return summary.maleLong;
  if (gender === 'male' && category === 'short') return summary.maleShort;
  if (gender === 'female' && category === 'long') return summary.femaleLong;
  return summary.femaleShort;
}

export function getBookedSlotCountForDate(
  dateISO: string,
  hospitalId: string,
  gender: Gender,
  category: 'long' | 'short',
  sessions: TherapySession[],
  referrals: PatientReferral[],
  therapies: TherapyMaster[]
): number {
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));
  return sessions.filter((s) => {
    if (s.hospital_id !== hospitalId) return false;
    if (s.scheduled_date !== dateISO) return false;
    if (s.status !== 'scheduled' && s.status !== 'completed') return false;
    const ref = refMap.get(s.referral_id);
    if (!ref || ref.gender !== gender) return false;
    const th = thMap.get(ref.therapy_id);
    return th && th.performed_by !== 'doctor' && th.category === category;
  }).length;
}

export function computeConsecutiveWorkingDates(params: {
  startDateISO: string;
  totalDays: number;
  hospitalId: string;
  gender: Gender;
  category: TherapyCategory;
  performedBy: PerformedBy;
  holidays: Holiday[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
}): { dates: string[]; skippedNotes: string[] } {
  const {
    startDateISO,
    totalDays,
    hospitalId,
    gender,
    category,
    performedBy,
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
  } = params;

  const dates: string[] = [];
  const skippedNotes: string[] = [];
  let cursor = startDateISO;
  let guard = 0;

  while (dates.length < totalDays && guard < 180) {
    guard++;
    const holidayCheck = isHolidayOrSunday(cursor, holidays, hospitalId);
    if (holidayCheck.blocked) {
      if (skippedNotes.length < 6) {
        skippedNotes.push(`${formatDisplayDate(cursor)}: ${holidayCheck.reason}`);
      }
      cursor = addDaysISO(cursor, 1);
      continue;
    }

    if (performedBy !== 'doctor' && (category === 'long' || category === 'short')) {
      const cap = getDailyPoolCapacity(settings, gender, category);
      const booked = getBookedSlotCountForDate(
        cursor,
        hospitalId,
        gender,
        category,
        sessions,
        referrals,
        therapies
      );
      if (cap <= 0 || booked >= cap) {
        if (skippedNotes.length < 6) {
          skippedNotes.push(
            `${formatDisplayDate(cursor)}: ${gender === 'male' ? 'Male' : 'Female'} ${category} pool full (${booked}/${cap})`
          );
        }
        cursor = addDaysISO(cursor, 1);
        continue;
      }
    }

    dates.push(cursor);
    cursor = addDaysISO(cursor, 1);
  }

  return { dates, skippedNotes };
}

export function findEarliestAvailableDateInMonth(params: {
  monthKey: string;
  hospitalId: string;
  gender: Gender;
  category: 'long' | 'short';
  holidays: Holiday[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
}): string {
  const { monthKey, hospitalId, gender, category, holidays, settings, sessions, referrals, therapies } = params;
  const firstDay = `${monthKey}-01`;
  const today = getTodayISO();
  const start = firstDay < today ? today : firstDay;
  const res = computeConsecutiveWorkingDates({
    startDateISO: start,
    totalDays: 1,
    hospitalId,
    gender,
    category,
    performedBy: 'therapist',
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
  });
  return res.dates[0] ?? firstDay;
}

export function computeEmployeeOfTheMonth(params: {
  hospitalId?: string; // undefined = across district hospitals passed in
  hospitals: Hospital[];
  users: User[];
  referrals: PatientReferral[];
  sessions: TherapySession[];
  monthKey: string;
}): EmployeeOfMonthStats | null {
  const { hospitalId, hospitals, users, referrals, sessions, monthKey } = params;
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const hospMap = new Map(hospitals.map((h) => [h.id, h]));

  const therapists = users.filter(
    (u) => u.role === 'therapist' && u.is_active && (!hospitalId || u.hospital_id === hospitalId)
  );
  if (therapists.length === 0) return null;

  const scoreForMonth = (targetMonth: string) => {
    const map = new Map<string, { revenue: number; count: number }>();
    for (const s of sessions) {
      if (s.status !== 'completed') continue;
      if (hospitalId && s.hospital_id !== hospitalId) continue;
      if (!s.scheduled_date.startsWith(targetMonth)) continue;
      if (!s.performed_by_user_id) continue;
      const thUser = therapists.find((t) => t.id === s.performed_by_user_id);
      if (!thUser) continue;

      const prev = map.get(thUser.id) ?? { revenue: 0, count: 0 };
      const ref = refMap.get(s.referral_id);
      const fee = s.daily_fee_amount > 0 ? s.daily_fee_amount : (ref ? ref.total_fee / Math.max(1, ref.total_days) : 0);
      map.set(thUser.id, {
        revenue: prev.revenue + fee,
        count: prev.count + 1,
      });
    }

    let best: { user: User; revenue: number; count: number } | null = null;
    for (const t of therapists) {
      const stats = map.get(t.id);
      if (!stats || stats.count === 0) continue;
      if (
        !best ||
        stats.revenue > best.revenue ||
        (stats.revenue === best.revenue && stats.count > best.count)
      ) {
        best = { user: t, revenue: stats.revenue, count: stats.count };
      }
    }
    return best;
  };

  let best = scoreForMonth(monthKey);
  let usedMonth = monthKey;
  let isFallback = false;

  if (!best) {
    const prevMonth = getPreviousMonthKey(monthKey);
    best = scoreForMonth(prevMonth);
    if (best) {
      usedMonth = prevMonth;
      isFallback = true;
    }
  }

  if (!best) return null;
  const hosp = hospMap.get(best.user.hospital_id);
  return {
    therapist: best.user,
    hospitalName: hosp?.name ?? 'AYUSH Hospital',
    totalRevenue: Math.round(best.revenue),
    completedSessions: best.count,
    monthKey: usedMonth,
    isFallbackPreviousMonth: isFallback,
  };
}

export function computeTopTherapies(params: {
  hospitalId?: string;
  referrals: PatientReferral[];
  sessions: TherapySession[];
  therapies: TherapyMaster[];
  monthKey: string;
}): TopTherapyStat[] {
  const { hospitalId, referrals, sessions, therapies, monthKey } = params;
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));

  const counts = new Map<string, { therapy: TherapyMaster; count: number; revenue: number }>();

  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    if (hospitalId && s.hospital_id !== hospitalId) continue;
    if (!s.scheduled_date.startsWith(monthKey)) continue;
    const ref = refMap.get(s.referral_id);
    if (!ref) continue;
    const th = thMap.get(ref.therapy_id);
    if (!th) continue;
    const prev = counts.get(th.id) ?? { therapy: th, count: 0, revenue: 0 };
    counts.set(th.id, {
      therapy: th,
      count: prev.count + 1,
      revenue: prev.revenue + s.daily_fee_amount,
    });
  }

  const list = Array.from(counts.values()).sort(
    (a, b) => b.count - a.count || b.revenue - a.revenue
  );
  const top5 = list.slice(0, 5);
  const totalSessions = list.reduce((sum, item) => sum + item.count, 0) || 1;

  return top5.map((item) => ({
    therapy: item.therapy,
    sessionCount: item.count,
    revenue: Math.round(item.revenue),
    sharePercent: Math.round((item.count / totalSessions) * 100),
  }));
}

export function timeToMinutes(hhmm: string): number {
  const m = hhmm.match(/(\d{1,2}):(\d{2})/);
  if (!m) return 540; // 09:00
  let h = Number(m[1]);
  const mins = Number(m[2]);
  if (/pm/i.test(hhmm) && h < 12) h += 12;
  if (/am/i.test(hhmm) && h === 12) h = 0;
  return h * 60 + mins;
}

export function minutesToHHmm(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${ampm}`;
}

export function formatSlotRangeDisplay(slotTime?: string): string {
  if (!slotTime) return '';
  if (slotTime.includes('-')) {
    const [s, e] = slotTime.split('-').map((x) => x.trim());
    return `${formatTime12h(s)} – ${formatTime12h(e)}`;
  }
  return slotTime;
}

export function getHospitalHoursForMonth(
  hospitalId: string,
  monthKey: string,
  hospitalTimings: HospitalTiming[]
): { openTime: string; closeTime: string; isCustom: boolean } {
  const custom = hospitalTimings.find(
    (t) => t.hospital_id === hospitalId && t.month_key === monthKey
  );
  if (custom) {
    return { openTime: custom.open_time, closeTime: custom.close_time, isCustom: true };
  }
  const monthNum = Number(monthKey.split('-')[1] || 1);
  // March (3) through September (9): 08:00 to 14:00; Oct-Feb: 09:00 to 15:00
  if (monthNum >= 3 && monthNum <= 9) {
    return { openTime: '08:00', closeTime: '14:00', isCustom: false };
  }
  return { openTime: '09:00', closeTime: '15:00', isCustom: false };
}

export interface AvailableTimeSlot {
  startHHmm: string;
  endHHmm: string;
  value: string; // e.g. "09:00-09:45"
  label: string; // e.g. "9:00 AM – 9:45 AM"
  remainingStations: number;
}

export function computeAvailableStartSlots(params: {
  dates: string[];
  hospitalId: string;
  gender: Gender;
  durationMinutes: number;
  hospitalTimings: HospitalTiming[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
}): AvailableTimeSlot[] {
  const {
    dates,
    hospitalId,
    gender,
    durationMinutes,
    hospitalTimings,
    settings,
    sessions,
    referrals,
    therapies,
  } = params;

  if (dates.length === 0) return [];

  const stationCount = Math.max(
    0,
    gender === 'male'
      ? settings?.active_male_therapists ?? 1
      : settings?.active_female_therapists ?? 1
  );
  if (stationCount === 0) return [];

  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));

  // Find earliest open and latest close across the requested dates to scan candidates
  const dayHours = dates.map((d) =>
    getHospitalHoursForMonth(hospitalId, getMonthKey(d), hospitalTimings)
  );
  const minOpen = Math.max(...dayHours.map((h) => timeToMinutes(h.openTime)));
  const maxClose = Math.min(...dayHours.map((h) => timeToMinutes(h.closeTime)));

  const results: AvailableTimeSlot[] = [];
  const step = 15;

  for (let startMin = minOpen; startMin + durationMinutes <= maxClose; startMin += step) {
    const endMin = startMin + durationMinutes;
    let minRemaining = stationCount;
    let availableAllDays = true;

    for (const d of dates) {
      let overlaps = 0;
      for (const s of sessions) {
        if (s.hospital_id !== hospitalId) continue;
        if (s.scheduled_date !== d) continue;
        if (s.status !== 'scheduled' && s.status !== 'completed') continue;
        if (!s.slot_time) continue;
        const ref = refMap.get(s.referral_id);
        if (!ref || ref.gender !== gender) continue;
        const th = thMap.get(ref.therapy_id);
        if (!th || th.performed_by === 'doctor') continue;

        const parts = s.slot_time.split('-').map((p) => p.trim());
        const sStart = timeToMinutes(parts[0]);
        const sEnd = parts[1] ? timeToMinutes(parts[1]) : sStart + th.duration_minutes;

        if (startMin < sEnd && sStart < endMin) {
          overlaps++;
        }
      }
      const rem = stationCount - overlaps;
      if (rem <= 0) {
        availableAllDays = false;
        break;
      }
      minRemaining = Math.min(minRemaining, rem);
    }

    if (availableAllDays) {
      const startHHmm = minutesToHHmm(startMin);
      const endHHmm = minutesToHHmm(endMin);
      results.push({
        startHHmm,
        endHHmm,
        value: `${startHHmm}-${endHHmm}`,
        label: `${formatTime12h(startHHmm)} – ${formatTime12h(endHHmm)}`,
        remainingStations: minRemaining,
      });
    }
  }

  return results;
}
