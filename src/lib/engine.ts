import {
  DoctorQuotaSummary,
  EmployeeOfMonthStats,
  Gender,
  Holiday,
  Hospital,
  PatientReferral,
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
      return t && t.performed_by === 'therapist' && t.category === category && r.gender === gender;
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
  category: TherapyCategory
): PoolQuota | null {
  if (category === 'doctor_procedure') return null;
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
    return th && th.performed_by === 'therapist' && th.category === category;
  }).length;
}

export function computeConsecutiveWorkingDates(params: {
  startDateISO: string;
  totalDays: number;
  hospitalId: string;
  gender: Gender;
  category: TherapyCategory;
  performedBy: 'doctor' | 'therapist';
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

    if (performedBy === 'therapist' && (category === 'long' || category === 'short')) {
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
