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

export interface MonthlyWorkingDaysSummary {
  monthKey: string;
  totalDaysInMonth: number;
  sundaysCount: number;
  gazettedHolidaysCount: number;
  workingDays: number;
}

export function computeMonthlyWorkingDays(
  monthKey: string,
  hospitalId: string,
  holidays: Holiday[]
): MonthlyWorkingDaysSummary {
  const [y, m] = monthKey.split('-').map(Number);
  const totalDaysInMonth = new Date(y, m, 0).getDate();
  const hospHolidayDates = new Set(
    holidays
      .filter((h) => h.hospital_id === hospitalId && h.holiday_date.startsWith(monthKey))
      .map((h) => h.holiday_date)
  );
  let sundaysCount = 0;
  let gazettedHolidaysCount = 0;
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const dt = new Date(y, m - 1, day);
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (dt.getDay() === 0) {
      sundaysCount++;
    } else if (hospHolidayDates.has(iso)) {
      gazettedHolidaysCount++;
    }
  }
  return {
    monthKey,
    totalDaysInMonth,
    sundaysCount,
    gazettedHolidaysCount,
    workingDays: Math.max(0, totalDaysInMonth - sundaysCount - gazettedHolidaysCount),
  };
}

export function getAddedTherapistCounts(
  users: User[],
  hospitalId: string
): { male: number; female: number; total: number } {
  let male = 0;
  let female = 0;
  for (const u of users) {
    if (u.hospital_id !== hospitalId || u.role !== 'therapist' || !u.is_active) continue;
    if (u.gender === 'male') male++;
    else if (u.gender === 'female') female++;
  }
  return { male, female, total: male + female };
}

export function getDailyPoolCapacity(
  settings: SystemSettings | undefined,
  gender: Gender,
  category: 'long' | 'short',
  users?: User[],
  hospitalId?: string
): number {
  const therapists =
    users && hospitalId
      ? getAddedTherapistCounts(users, hospitalId)[gender]
      : gender === 'male'
        ? settings?.active_male_therapists ?? 0
        : settings?.active_female_therapists ?? 0;
  if (therapists <= 0) return 0;
  const perTherapist =
    category === 'long'
      ? Math.max(5, settings?.long_per_therapist_per_day ?? 5)
      : Math.max(5, settings?.short_per_therapist_per_day ?? 5);
  return Math.max(0, therapists * perTherapist);
}

export function computeDoctorQuota(
  hospitalId: string,
  doctorId: string,
  monthKey: string,
  settings: SystemSettings | undefined,
  users: User[],
  referrals: PatientReferral[],
  therapies: TherapyMaster[],
  holidays: Holiday[] = []
): DoctorQuotaSummary {
  const doctor = users.find((u) => u.id === doctorId);
  const activeDoctors = users.filter(
    (u) => u.hospital_id === hospitalId && u.role === 'doctor' && u.is_active
  );
  const activeDoctorsCount = Math.max(1, activeDoctors.length);
  const workingDays = computeMonthlyWorkingDays(monthKey, hospitalId, holidays).workingDays;

  const therapyMap = new Map(therapies.map((t) => [t.id, t]));
  const hospitalMonthReferrals = referrals.filter(
    (r) =>
      r.hospital_id === hospitalId &&
      r.quota_month === monthKey &&
      r.status !== 'dropped_absent'
  );

  const buildPool = (gender: Gender, category: 'long' | 'short'): PoolQuota => {
    const dailyCap = getDailyPoolCapacity(settings, gender, category, users, hospitalId);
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
  users?: User[];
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
    users,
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
      const cap = getDailyPoolCapacity(settings, gender, category, users, hospitalId);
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
  users?: User[];
}): string {
  const { monthKey, hospitalId, gender, category, holidays, settings, sessions, referrals, therapies, users } = params;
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
    users,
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

export const THERAPIST_MIN_LONG_PER_DAY = 5;
export const THERAPIST_MIN_SHORT_PER_DAY = 5;
export const THERAPIST_TARGET_MINUTES_PER_DAY = 360; // 6 Hours per day

export function formatMinutesAsHours(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export interface HospitalDailyWorkload {
  dateISO: string;
  activeTherapistsCount: number;
  plannedLongCount: number;
  plannedShortCount: number;
  completedLongCount: number;
  completedShortCount: number;
  totalPlannedMinutes: number;
  totalCompletedMinutes: number;
  targetLongPerDay: number;
  targetShortPerDay: number;
  targetMinutesPerDay: number;
}

export function computeHospitalDailyWorkload(params: {
  dateISO: string;
  hospitalId: string;
  settings: SystemSettings | undefined;
  users: User[];
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
}): HospitalDailyWorkload {
  const { dateISO, hospitalId, settings, users, sessions, referrals, therapies } = params;
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));

  const activeTherapistUsers = users.filter(
    (u) => u.hospital_id === hospitalId && u.role === 'therapist' && u.is_active
  ).length;
  const activeTherapistsCount = activeTherapistUsers;

  const perDayLong = Math.max(
    THERAPIST_MIN_LONG_PER_DAY,
    settings?.long_per_therapist_per_day ?? THERAPIST_MIN_LONG_PER_DAY
  );
  const perDayShort = Math.max(
    THERAPIST_MIN_SHORT_PER_DAY,
    settings?.short_per_therapist_per_day ?? THERAPIST_MIN_SHORT_PER_DAY
  );

  let plannedLongCount = 0;
  let plannedShortCount = 0;
  let completedLongCount = 0;
  let completedShortCount = 0;
  let totalPlannedMinutes = 0;
  let totalCompletedMinutes = 0;

  for (const s of sessions) {
    if (s.hospital_id !== hospitalId) continue;
    if (s.scheduled_date !== dateISO) continue;
    if (s.status !== 'scheduled' && s.status !== 'completed') continue;
    const ref = refMap.get(s.referral_id);
    if (!ref) continue;
    const th = thMap.get(ref.therapy_id);
    if (!th || th.performed_by === 'doctor') continue;

    if (th.category === 'long') plannedLongCount++;
    else plannedShortCount++;
    totalPlannedMinutes += th.duration_minutes;

    if (s.status === 'completed') {
      if (th.category === 'long') completedLongCount++;
      else completedShortCount++;
      totalCompletedMinutes += th.duration_minutes;
    }
  }

  return {
    dateISO,
    activeTherapistsCount,
    plannedLongCount,
    plannedShortCount,
    completedLongCount,
    completedShortCount,
    totalPlannedMinutes,
    totalCompletedMinutes,
    targetLongPerDay: activeTherapistsCount * perDayLong,
    targetShortPerDay: activeTherapistsCount * perDayShort,
    targetMinutesPerDay: activeTherapistsCount * THERAPIST_TARGET_MINUTES_PER_DAY,
  };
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
  patientMobile?: string;
  extraBusyForPatient?: { date: string; startMin: number; endMin: number }[];
  extraBusyStations?: { date: string; startMin: number; endMin: number }[];
  hospitalTimings: HospitalTiming[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): AvailableTimeSlot[] {
  const {
    dates,
    hospitalId,
    gender,
    durationMinutes,
    patientMobile,
    extraBusyForPatient = [],
    extraBusyStations = [],
    hospitalTimings,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  } = params;

  if (dates.length === 0) return [];

  const stationCount = Math.max(
    0,
    users
      ? getAddedTherapistCounts(users, hospitalId)[gender]
      : gender === 'male'
        ? settings?.active_male_therapists ?? 0
        : settings?.active_female_therapists ?? 0
  );
  if (stationCount === 0) return [];

  const cleanMobile = (patientMobile ?? '').replace(/\D/g, '').slice(-10);
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));

  const dayHours = dates.map((d) =>
    getHospitalHoursForMonth(hospitalId, getMonthKey(d), hospitalTimings)
  );
  const minOpen = Math.max(...dayHours.map((h) => timeToMinutes(h.openTime)));
  const maxClose = Math.min(...dayHours.map((h) => timeToMinutes(h.closeTime)));

  // Include both 15-min grid marks AND exact session end times so shorter therapies (e.g. 20m/25m)
  // chain seamlessly back-to-back without wasting 10-15m gaps out of the 6-hour daily capacity.
  const candidateStartsSet = new Set<number>();
  for (let m = minOpen; m + durationMinutes <= maxClose; m += 15) {
    candidateStartsSet.add(m);
  }
  const dateSet = new Set(dates);
  for (const s of sessions) {
    if (s.hospital_id !== hospitalId || !dateSet.has(s.scheduled_date)) continue;
    if ((s.status !== 'scheduled' && s.status !== 'completed') || !s.slot_time) continue;
    const ref = refMap.get(s.referral_id);
    const th = ref ? thMap.get(ref.therapy_id) : undefined;
    if (!ref || !th || th.performed_by === 'doctor') continue;
    const parts = s.slot_time.split('-').map((p) => p.trim());
    const sStart = timeToMinutes(parts[0]);
    const sEnd = parts[1] ? timeToMinutes(parts[1]) : sStart + th.duration_minutes;
    if (sEnd >= minOpen && sEnd + durationMinutes <= maxClose) {
      candidateStartsSet.add(sEnd);
    }
  }
  for (const eb of extraBusyStations) {
    if (eb.endMin >= minOpen && eb.endMin + durationMinutes <= maxClose) {
      candidateStartsSet.add(eb.endMin);
    }
  }
  const candidateStarts = Array.from(candidateStartsSet).sort((a, b) => a - b);

  const results: AvailableTimeSlot[] = [];

  for (const startMin of candidateStarts) {
    const endMin = startMin + durationMinutes;
    let minRemaining = stationCount;
    let availableAllDays = true;

    for (const d of dates) {
      let overlaps = 0;
      let patientBusy = false;

      for (const s of sessions) {
        if (s.hospital_id !== hospitalId) continue;
        if (s.scheduled_date !== d) continue;
        if (s.status !== 'scheduled' && s.status !== 'completed') continue;
        if (!s.slot_time) continue;
        const ref = refMap.get(s.referral_id);
        if (!ref) continue;
        const th = thMap.get(ref.therapy_id);
        if (!th || th.performed_by === 'doctor') continue;

        const parts = s.slot_time.split('-').map((p) => p.trim());
        const sStart = timeToMinutes(parts[0]);
        const sEnd = parts[1] ? timeToMinutes(parts[1]) : sStart + th.duration_minutes;

        if (startMin < sEnd && sStart < endMin) {
          if (cleanMobile.length === 10 && ref.patient_mobile.slice(-10) === cleanMobile) {
            patientBusy = true;
            break;
          }
          if (ref.gender === gender) {
            overlaps++;
          }
        }
      }

      if (!patientBusy) {
        for (const ep of extraBusyForPatient) {
          if (ep.date === d && startMin < ep.endMin && ep.startMin < endMin) {
            patientBusy = true;
            break;
          }
        }
      }
      if (patientBusy) {
        availableAllDays = false;
        break;
      }

      for (const es of extraBusyStations) {
        if (es.date === d && startMin < es.endMin && es.startMin < endMin) {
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

export function findCompanionSlot(params: {
  primarySlotValue: string;
  primaryDates: string[];
  secondaryDates: string[];
  secondaryDuration: number;
  hospitalId: string;
  gender: Gender;
  patientMobile?: string;
  hospitalTimings: HospitalTiming[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): AvailableTimeSlot | null {
  const { primarySlotValue, primaryDates, secondaryDates, secondaryDuration, ...rest } = params;
  if (secondaryDates.length === 0) return null;

  const extraBusy: { date: string; startMin: number; endMin: number }[] = [];
  if (primarySlotValue && primarySlotValue.includes('-')) {
    const [pStartStr, pEndStr] = primarySlotValue.split('-').map((x) => x.trim());
    const pStart = timeToMinutes(pStartStr);
    const pEnd = timeToMinutes(pEndStr);
    for (const d of primaryDates) {
      extraBusy.push({ date: d, startMin: pStart, endMin: pEnd });
    }
  }

  const candidates = computeAvailableStartSlots({
    ...rest,
    dates: secondaryDates,
    durationMinutes: secondaryDuration,
    extraBusyForPatient: extraBusy,
    extraBusyStations: extraBusy,
  });

  if (candidates.length === 0) return null;

  // Prefer the slot starting immediately after Primary Therapy finishes
  if (primarySlotValue && primarySlotValue.includes('-')) {
    const pEndStr = primarySlotValue.split('-')[1]?.trim();
    const backToBack = candidates.find((c) => c.startHHmm === pEndStr);
    if (backToBack) return backToBack;
    const afterPrimary = candidates.find((c) => c.startHHmm >= (pEndStr ?? ''));
    if (afterPrimary) return afterPrimary;
  }

  return candidates[0];
}

export interface DaySpaceSummary {
  dateISO: string;
  shortLabel: string;
  bookedCount: number;
  capacity: number;
  freeCount: number;
  bookedMinutes: number;
  targetMinutes: number;
}

export function computeUpcomingDaysSpace(params: {
  fromDateISO: string;
  workingDaysCount?: number;
  hospitalId: string;
  gender: Gender;
  category: 'long' | 'short';
  holidays: Holiday[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): DaySpaceSummary[] {
  const {
    fromDateISO,
    workingDaysCount = 10,
    hospitalId,
    gender,
    category,
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  } = params;

  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));
  const capacity = getDailyPoolCapacity(settings, gender, category, users, hospitalId);
  const poolTherapists = Math.max(
    0,
    users
      ? getAddedTherapistCounts(users, hospitalId)[gender]
      : gender === 'male'
        ? settings?.active_male_therapists ?? 0
        : settings?.active_female_therapists ?? 0
  );
  const targetMinutes = poolTherapists * THERAPIST_TARGET_MINUTES_PER_DAY;

  const out: DaySpaceSummary[] = [];
  let cursor = fromDateISO;
  let guard = 0;

  while (out.length < workingDaysCount && guard < 45) {
    guard++;
    const hCheck = isHolidayOrSunday(cursor, holidays, hospitalId);
    if (!hCheck.blocked) {
      const bookedCount = getBookedSlotCountForDate(
        cursor,
        hospitalId,
        gender,
        category,
        sessions,
        referrals,
        therapies
      );
      let bookedMinutes = 0;
      for (const s of sessions) {
        if (s.hospital_id !== hospitalId || s.scheduled_date !== cursor) continue;
        if (s.status !== 'scheduled' && s.status !== 'completed') continue;
        const r = refMap.get(s.referral_id);
        if (!r || r.gender !== gender) continue;
        const th = thMap.get(r.therapy_id);
        if (!th || th.performed_by === 'doctor') continue;
        bookedMinutes += th.duration_minutes;
      }
      const [y, m, d] = cursor.split('-').map(Number);
      const shortLabel = new Date(y, m - 1, d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      });
      out.push({
        dateISO: cursor,
        shortLabel,
        bookedCount,
        capacity,
        freeCount: Math.max(0, capacity - bookedCount),
        bookedMinutes,
        targetMinutes,
      });
    }
    cursor = addDaysISO(cursor, 1);
  }

  return out;
}

export interface BookedSlotItem {
  sessionId: string;
  patientName: string;
  therapyName: string;
  slotLabel: string;
  startHHmm: string;
  endHHmm: string;
}

export function getBookedTimingsForDate(params: {
  dateISO: string;
  hospitalId: string;
  gender: Gender;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
}): BookedSlotItem[] {
  const { dateISO, hospitalId, gender, sessions, referrals, therapies } = params;
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));
  const list: BookedSlotItem[] = [];

  for (const s of sessions) {
    if (s.hospital_id !== hospitalId || s.scheduled_date !== dateISO) continue;
    if (s.status !== 'scheduled' && s.status !== 'completed') continue;
    if (!s.slot_time || !s.slot_time.includes('-')) continue;
    const ref = refMap.get(s.referral_id);
    if (!ref || ref.gender !== gender) continue;
    const th = thMap.get(ref.therapy_id);
    if (!th || th.performed_by === 'doctor') continue;
    const [startHHmm, endHHmm] = s.slot_time.split('-').map((x) => x.trim());
    list.push({
      sessionId: s.id,
      patientName: ref.patient_name,
      therapyName: th.name,
      slotLabel: formatSlotRangeDisplay(s.slot_time),
      startHHmm,
      endHHmm,
    });
  }

  return list.sort((a, b) => a.startHHmm.localeCompare(b.startHHmm));
}
