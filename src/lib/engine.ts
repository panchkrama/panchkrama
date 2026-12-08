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
  TherapyMaster,
  TherapySession,
  TopTherapyStat,
  User,
} from './types';

export const DEFAULT_DAILY_WORKING_MINUTES = 360; // 6 Hours per day
export const DEFAULT_TRANSITION_GAP_MINUTES = 5; // 5 mins buffer once per patient visit
export const DEFAULT_MAX_LONG_CAP = 8;

export function getDailyWorkingMinutesPerTherapist(settings?: SystemSettings): number {
  return Math.max(
    60,
    settings?.daily_working_minutes_per_therapist ?? DEFAULT_DAILY_WORKING_MINUTES
  );
}

export function getTransitionGapMinutes(settings?: SystemSettings): number {
  return Math.max(0, settings?.transition_gap_minutes ?? DEFAULT_TRANSITION_GAP_MINUTES);
}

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

export interface VisitTimingBreakdown {
  therapies: TherapyMaster[];
  therapistTherapies: TherapyMaster[];
  doctorOnlyTherapies: TherapyMaster[];
  rawTherapistMinutes: number;
  transitionMinutes: number;
  dailyVisitMinutes: number;
  longCountInVisit: number;
  shortCountInVisit: number;
  dailyFeeTotal: number;
  hasTherapistWork: boolean;
}

/**
 * Computes visit duration and fee across 1 or more therapies in a patient visit.
 * Transition gap (+5 mins default) is added ONLY ONCE per visit (not per therapy),
 * and ONLY if at least one therapist-administered therapy is present.
 */
export function computeVisitTimingBreakdown(
  selectedTherapies: TherapyMaster[],
  settings?: SystemSettings
): VisitTimingBreakdown {
  const uniqueMap = new Map<string, TherapyMaster>();
  for (const t of selectedTherapies) {
    if (t && !uniqueMap.has(t.id)) {
      uniqueMap.set(t.id, t);
    }
  }
  const therapies = Array.from(uniqueMap.values());
  const therapistTherapies = therapies.filter((t) => t.performed_by !== 'doctor');
  const doctorOnlyTherapies = therapies.filter((t) => t.performed_by === 'doctor');

  const rawTherapistMinutes = therapistTherapies.reduce(
    (sum, t) => sum + Math.max(1, Number(t.duration_minutes) || 0),
    0
  );
  const transitionMinutes =
    therapistTherapies.length > 0 ? getTransitionGapMinutes(settings) : 0;
  const dailyVisitMinutes = rawTherapistMinutes + transitionMinutes;

  const longCountInVisit = therapistTherapies.filter((t) => t.category === 'long').length;
  const shortCountInVisit = therapistTherapies.filter((t) => t.category === 'short').length;
  const dailyFeeTotal = Number(
    therapies.reduce((sum, t) => sum + Math.max(0, Number(t.rate) || 0), 0).toFixed(2)
  );

  return {
    therapies,
    therapistTherapies,
    doctorOnlyTherapies,
    rawTherapistMinutes,
    transitionMinutes,
    dailyVisitMinutes,
    longCountInVisit,
    shortCountInVisit,
    dailyFeeTotal,
    hasTherapistWork: therapistTherapies.length > 0,
  };
}

export function getReferralTherapies(
  ref: PatientReferral,
  thMap: Map<string, TherapyMaster>
): TherapyMaster[] {
  const rawIds =
    Array.isArray(ref.therapy_ids) && ref.therapy_ids.length > 0
      ? ref.therapy_ids
      : [ref.therapy_id];
  const seen = new Set<string>();
  const list: TherapyMaster[] = [];
  for (const id of rawIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const th = thMap.get(id);
    if (th) list.push(th);
  }
  return list;
}

export function getReferralVisitMinutes(
  ref: PatientReferral,
  thMap: Map<string, TherapyMaster>,
  settings?: SystemSettings
): number {
  const therapies = getReferralTherapies(ref, thMap);
  if (therapies.length === 0) {
    return Math.max(0, ref.daily_visit_minutes ?? 0);
  }
  const hasTherapist = therapies.some((t) => t.performed_by !== 'doctor');
  if (!hasTherapist) return 0;
  if (typeof ref.daily_visit_minutes === 'number' && ref.daily_visit_minutes > 0) {
    return ref.daily_visit_minutes;
  }
  return computeVisitTimingBreakdown(therapies, settings).dailyVisitMinutes;
}

export function getReferralTotalCourseMinutes(
  ref: PatientReferral,
  thMap: Map<string, TherapyMaster>,
  settings?: SystemSettings
): number {
  const visitMins = getReferralVisitMinutes(ref, thMap, settings);
  if (visitMins === 0) return 0;
  if (typeof ref.total_course_minutes === 'number' && ref.total_course_minutes > 0) {
    return ref.total_course_minutes;
  }
  return visitMins * Math.max(1, ref.total_days);
}

export function getReferralLongCount(
  ref: PatientReferral,
  thMap: Map<string, TherapyMaster>
): number {
  return getReferralTherapies(ref, thMap).filter(
    (t) => t.performed_by !== 'doctor' && t.category === 'long'
  ).length;
}

export function getDailyGenderMinutesCapacity(
  settings: SystemSettings | undefined,
  gender: Gender,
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
  return therapists * getDailyWorkingMinutesPerTherapist(settings);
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
  const workingDaysInMonth = computeMonthlyWorkingDays(
    monthKey,
    hospitalId,
    holidays
  ).workingDays;
  const dailyWorkingMinutesPerTherapist = getDailyWorkingMinutesPerTherapist(settings);

  const thMap = new Map(therapies.map((t) => [t.id, t]));
  const hospitalMonthReferrals = referrals.filter(
    (r) =>
      r.hospital_id === hospitalId &&
      r.quota_month === monthKey &&
      r.status !== 'dropped_absent'
  );

  const buildGenderPool = (gender: Gender): PoolQuota => {
    const activeGenderTherapists = getAddedTherapistCounts(users, hospitalId)[gender];
    const totalMinutesCapacity =
      activeGenderTherapists * dailyWorkingMinutesPerTherapist * workingDaysInMonth;
    const perDoctorMinutesQuota = Math.floor(totalMinutesCapacity / activeDoctorsCount);

    const matchingRefs = hospitalMonthReferrals.filter((r) => {
      if (r.gender !== gender) return false;
      return getReferralVisitMinutes(r, thMap, settings) > 0;
    });

    const totalUsedMinutesHospital = matchingRefs.reduce(
      (sum, r) => sum + getReferralTotalCourseMinutes(r, thMap, settings),
      0
    );
    const usedMinutesByDoctor = matchingRefs
      .filter((r) => r.doctor_id === doctorId)
      .reduce((sum, r) => sum + getReferralTotalCourseMinutes(r, thMap, settings), 0);

    return {
      totalMinutesCapacity,
      perDoctorMinutesQuota,
      usedMinutesByDoctor,
      remainingMinutesForDoctor: Math.max(0, perDoctorMinutesQuota - usedMinutesByDoctor),
      totalUsedMinutesHospital,
      dailyWorkingMinutesPerTherapist,
      activeGenderTherapists,
    };
  };

  const docRefs = referrals.filter(
    (r) => r.hospital_id === hospitalId && r.doctor_id === doctorId && r.quota_month === monthKey
  );
  const doctorProceduresCount = docRefs.filter((r) =>
    getReferralTherapies(r, thMap).some((t) => t.performed_by === 'doctor')
  ).length;

  return {
    doctorId,
    doctorName: doctor?.name ?? 'Doctor',
    monthKey,
    workingDaysInMonth,
    activeDoctorsCount,
    malePool: buildGenderPool('male'),
    femalePool: buildGenderPool('female'),
    doctorProceduresCount,
    totalReferredPatients: docRefs.length,
  };
}

export function getRemainingGenderQuota(
  summary: DoctorQuotaSummary,
  gender: Gender,
  hasTherapistWork: boolean = true
): PoolQuota | null {
  if (!hasTherapistWork) return null;
  return gender === 'male' ? summary.malePool : summary.femalePool;
}

export interface DailyGenderBucketStatus {
  activeTherapists: number;
  totalMinutes: number;
  bookedMinutes: number;
  freeMinutes: number;
  bookedVisitsCount: number;
  bookedLongCount: number;
  maxLongCapTotal: number | null;
}

export function getDailyGenderBucketStatus(params: {
  dateISO: string;
  hospitalId: string;
  gender: Gender;
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): DailyGenderBucketStatus {
  const { dateISO, hospitalId, gender, settings, sessions, referrals, therapies, users } = params;
  const refMap = new Map(referrals.map((r) => [r.id, r]));
  const thMap = new Map(therapies.map((t) => [t.id, t]));

  const activeTherapists =
    users && hospitalId
      ? getAddedTherapistCounts(users, hospitalId)[gender]
      : gender === 'male'
        ? settings?.active_male_therapists ?? 0
        : settings?.active_female_therapists ?? 0;

  const dailyMinsPerTh = getDailyWorkingMinutesPerTherapist(settings);
  const totalMinutes = Math.max(0, activeTherapists * dailyMinsPerTh);

  let bookedMinutes = 0;
  let bookedVisitsCount = 0;
  let bookedLongCount = 0;

  for (const s of sessions) {
    if (s.hospital_id !== hospitalId || s.scheduled_date !== dateISO) continue;
    if (s.status !== 'scheduled' && s.status !== 'completed') continue;
    const ref = refMap.get(s.referral_id);
    if (!ref || ref.gender !== gender) continue;
    const visitMins =
      typeof s.daily_visit_minutes === 'number' && s.daily_visit_minutes > 0
        ? s.daily_visit_minutes
        : getReferralVisitMinutes(ref, thMap, settings);
    if (visitMins <= 0) continue;

    bookedMinutes += visitMins;
    bookedVisitsCount++;
    bookedLongCount += getReferralLongCount(ref, thMap);
  }

  const maxLongCapTotal = settings?.enable_max_long_cap
    ? activeTherapists *
      Math.max(1, settings.max_long_therapies_per_therapist_per_day ?? DEFAULT_MAX_LONG_CAP)
    : null;

  return {
    activeTherapists,
    totalMinutes,
    bookedMinutes,
    freeMinutes: Math.max(0, totalMinutes - bookedMinutes),
    bookedVisitsCount,
    bookedLongCount,
    maxLongCapTotal,
  };
}

export function canFitVisitOnDate(params: {
  dateISO: string;
  hospitalId: string;
  gender: Gender;
  visitMinutes: number;
  visitLongCount?: number;
  holidays: Holiday[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): { ok: boolean; reason?: string; status?: DailyGenderBucketStatus } {
  const {
    dateISO,
    hospitalId,
    gender,
    visitMinutes,
    visitLongCount = 0,
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  } = params;

  const holidayCheck = isHolidayOrSunday(dateISO, holidays, hospitalId);
  if (holidayCheck.blocked) {
    return { ok: false, reason: holidayCheck.reason };
  }

  const status = getDailyGenderBucketStatus({
    dateISO,
    hospitalId,
    gender,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  });

  if (visitMinutes <= 0) {
    return { ok: true, status };
  }

  if (status.totalMinutes <= 0) {
    return {
      ok: false,
      reason: `0 active ${gender} therapists added (0 mins available)`,
      status,
    };
  }

  if (status.freeMinutes < visitMinutes) {
    return {
      ok: false,
      reason: `${gender === 'male' ? 'Male' : 'Female'} time full (${status.bookedMinutes}/${status.totalMinutes}m booked, needs ${visitMinutes}m)`,
      status,
    };
  }

  if (
    status.maxLongCapTotal !== null &&
    visitLongCount > 0 &&
    status.bookedLongCount + visitLongCount > status.maxLongCapTotal
  ) {
    return {
      ok: false,
      reason: `Daily Long therapy safety cap reached (${status.bookedLongCount}/${status.maxLongCapTotal} long therapies)`,
      status,
    };
  }

  return { ok: true, status };
}

export function computeConsecutiveWorkingDates(params: {
  startDateISO: string;
  totalDays: number;
  hospitalId: string;
  gender: Gender;
  visitMinutes: number;
  visitLongCount?: number;
  performedBy?: PerformedBy;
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
    visitMinutes,
    visitLongCount = 0,
    performedBy = 'therapist',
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
    if (performedBy === 'doctor' || visitMinutes <= 0) {
      const hCheck = isHolidayOrSunday(cursor, holidays, hospitalId);
      if (hCheck.blocked) {
        if (skippedNotes.length < 6) {
          skippedNotes.push(`${formatDisplayDate(cursor)}: ${hCheck.reason}`);
        }
        cursor = addDaysISO(cursor, 1);
        continue;
      }
      dates.push(cursor);
      cursor = addDaysISO(cursor, 1);
      continue;
    }

    const fit = canFitVisitOnDate({
      dateISO: cursor,
      hospitalId,
      gender,
      visitMinutes,
      visitLongCount,
      holidays,
      settings,
      sessions,
      referrals,
      therapies,
      users,
    });

    if (!fit.ok) {
      if (skippedNotes.length < 6 && fit.reason) {
        skippedNotes.push(`${formatDisplayDate(cursor)}: ${fit.reason}`);
      }
      cursor = addDaysISO(cursor, 1);
      continue;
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
  visitMinutes: number;
  visitLongCount?: number;
  holidays: Holiday[];
  settings: SystemSettings | undefined;
  sessions: TherapySession[];
  referrals: PatientReferral[];
  therapies: TherapyMaster[];
  users?: User[];
}): string {
  const {
    monthKey,
    hospitalId,
    gender,
    visitMinutes,
    visitLongCount = 0,
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  } = params;
  const firstDay = `${monthKey}-01`;
  const today = getTodayISO();
  const start = firstDay < today ? today : firstDay;
  const res = computeConsecutiveWorkingDates({
    startDateISO: start,
    totalDays: 1,
    hospitalId,
    gender,
    visitMinutes,
    visitLongCount,
    performedBy: visitMinutes > 0 ? 'therapist' : 'doctor',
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
  hospitalId?: string;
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
      const fee =
        s.daily_fee_amount > 0
          ? s.daily_fee_amount
          : ref
            ? ref.total_fee / Math.max(1, ref.total_days)
            : 0;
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
    const refTherapies = getReferralTherapies(ref, thMap);
    for (const th of refTherapies) {
      const prev = counts.get(th.id) ?? { therapy: th, count: 0, revenue: 0 };
      counts.set(th.id, {
        therapy: th,
        count: prev.count + 1,
        revenue: prev.revenue + th.rate,
      });
    }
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
  if (monthNum >= 3 && monthNum <= 9) {
    return { openTime: '08:00', closeTime: '14:00', isCustom: false };
  }
  return { openTime: '09:00', closeTime: '15:00', isCustom: false };
}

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
  dailyWorkingMinutesPerTherapist: number;
  plannedVisitsCount: number;
  completedVisitsCount: number;
  plannedLongCount: number;
  plannedShortCount: number;
  completedLongCount: number;
  completedShortCount: number;
  totalPlannedMinutes: number;
  totalCompletedMinutes: number;
  targetMinutesPerDay: number;
  freeMinutesRemaining: number;
  enableMaxLongCap: boolean;
  maxLongCapTotal: number | null;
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

  const activeTherapistsCount = users.filter(
    (u) => u.hospital_id === hospitalId && u.role === 'therapist' && u.is_active
  ).length;
  const dailyWorkingMinutesPerTherapist = getDailyWorkingMinutesPerTherapist(settings);
  const targetMinutesPerDay = activeTherapistsCount * dailyWorkingMinutesPerTherapist;

  let plannedVisitsCount = 0;
  let completedVisitsCount = 0;
  let plannedLongCount = 0;
  let plannedShortCount = 0;
  let completedLongCount = 0;
  let completedShortCount = 0;
  let totalPlannedMinutes = 0;
  let totalCompletedMinutes = 0;

  for (const s of sessions) {
    if (s.hospital_id !== hospitalId || s.scheduled_date !== dateISO) continue;
    if (s.status !== 'scheduled' && s.status !== 'completed') continue;
    const ref = refMap.get(s.referral_id);
    if (!ref) continue;
    const refTherapies = getReferralTherapies(ref, thMap);
    const therapistPart = refTherapies.filter((t) => t.performed_by !== 'doctor');
    if (therapistPart.length === 0) continue;

    const visitMinutes =
      typeof s.daily_visit_minutes === 'number' && s.daily_visit_minutes > 0
        ? s.daily_visit_minutes
        : getReferralVisitMinutes(ref, thMap, settings);

    plannedVisitsCount++;
    totalPlannedMinutes += visitMinutes;
    for (const t of therapistPart) {
      if (t.category === 'long') plannedLongCount++;
      else plannedShortCount++;
    }

    if (s.status === 'completed') {
      completedVisitsCount++;
      totalCompletedMinutes += visitMinutes;
      for (const t of therapistPart) {
        if (t.category === 'long') completedLongCount++;
        else completedShortCount++;
      }
    }
  }

  const enableMaxLongCap = Boolean(settings?.enable_max_long_cap);
  const maxLongCapTotal = enableMaxLongCap
    ? activeTherapistsCount *
      Math.max(1, settings?.max_long_therapies_per_therapist_per_day ?? DEFAULT_MAX_LONG_CAP)
    : null;

  return {
    dateISO,
    activeTherapistsCount,
    dailyWorkingMinutesPerTherapist,
    plannedVisitsCount,
    completedVisitsCount,
    plannedLongCount,
    plannedShortCount,
    completedLongCount,
    completedShortCount,
    totalPlannedMinutes,
    totalCompletedMinutes,
    targetMinutesPerDay,
    freeMinutesRemaining: Math.max(0, targetMinutesPerDay - totalPlannedMinutes),
    enableMaxLongCap,
    maxLongCapTotal,
  };
}

export interface AvailableTimeSlot {
  startHHmm: string;
  endHHmm: string;
  value: string; // e.g. "09:00-09:50"
  label: string; // e.g. "9:00 AM – 9:50 AM"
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

  if (dates.length === 0 || durationMinutes <= 0) return [];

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

  const candidateStartsSet = new Set<number>();
  for (let m = minOpen; m + durationMinutes <= maxClose; m += 15) {
    candidateStartsSet.add(m);
  }
  const dateSet = new Set(dates);
  for (const s of sessions) {
    if (s.hospital_id !== hospitalId || !dateSet.has(s.scheduled_date)) continue;
    if ((s.status !== 'scheduled' && s.status !== 'completed') || !s.slot_time) continue;
    const ref = refMap.get(s.referral_id);
    if (!ref) continue;
    const visitMins =
      typeof s.daily_visit_minutes === 'number' && s.daily_visit_minutes > 0
        ? s.daily_visit_minutes
        : getReferralVisitMinutes(ref, thMap, settings);
    if (visitMins <= 0) continue;

    const parts = s.slot_time.split('-').map((p) => p.trim());
    const sStart = timeToMinutes(parts[0]);
    const sEnd = parts[1] ? timeToMinutes(parts[1]) : sStart + visitMins;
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
        const visitMins =
          typeof s.daily_visit_minutes === 'number' && s.daily_visit_minutes > 0
            ? s.daily_visit_minutes
            : getReferralVisitMinutes(ref, thMap, settings);
        if (visitMins <= 0) continue;

        const parts = s.slot_time.split('-').map((p) => p.trim());
        const sStart = timeToMinutes(parts[0]);
        const sEnd = parts[1] ? timeToMinutes(parts[1]) : sStart + visitMins;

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

export interface DaySpaceSummary {
  dateISO: string;
  shortLabel: string;
  bookedVisitsCount: number;
  bookedMinutes: number;
  totalMinutes: number;
  freeMinutes: number;
  bookedLongCount: number;
  maxLongCapTotal: number | null;
}

export function computeUpcomingDaysSpace(params: {
  fromDateISO: string;
  workingDaysCount?: number;
  hospitalId: string;
  gender: Gender;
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
    holidays,
    settings,
    sessions,
    referrals,
    therapies,
    users,
  } = params;

  const out: DaySpaceSummary[] = [];
  let cursor = fromDateISO;
  let guard = 0;

  while (out.length < workingDaysCount && guard < 45) {
    guard++;
    const hCheck = isHolidayOrSunday(cursor, holidays, hospitalId);
    if (!hCheck.blocked) {
      const status = getDailyGenderBucketStatus({
        dateISO: cursor,
        hospitalId,
        gender,
        settings,
        sessions,
        referrals,
        therapies,
        users,
      });
      const [y, m, d] = cursor.split('-').map(Number);
      const shortLabel = new Date(y, m - 1, d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      });
      out.push({
        dateISO: cursor,
        shortLabel,
        bookedVisitsCount: status.bookedVisitsCount,
        bookedMinutes: status.bookedMinutes,
        totalMinutes: status.totalMinutes,
        freeMinutes: status.freeMinutes,
        bookedLongCount: status.bookedLongCount,
        maxLongCapTotal: status.maxLongCapTotal,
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
    const refTherapies = getReferralTherapies(ref, thMap);
    const therapistList = refTherapies.filter((t) => t.performed_by !== 'doctor');
    if (therapistList.length === 0) continue;

    const [startHHmm, endHHmm] = s.slot_time.split('-').map((x) => x.trim());
    list.push({
      sessionId: s.id,
      patientName: ref.patient_name,
      therapyName: therapistList.map((t) => t.name).join(' + '),
      slotLabel: formatSlotRangeDisplay(s.slot_time),
      startHHmm,
      endHHmm,
    });
  }

  return list.sort((a, b) => a.startHHmm.localeCompare(b.startHHmm));
}
