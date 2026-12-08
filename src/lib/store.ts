import {
  addDaysISO,
  computeConsecutiveWorkingDates,
  computeDoctorQuota,
  computeMonthlyWorkingDays,
  computeVisitTimingBreakdown,
  DEFAULT_DAILY_WORKING_MINUTES,
  DEFAULT_MAX_LONG_CAP,
  DEFAULT_TRANSITION_GAP_MINUTES,
  findEarliestAvailableDateInMonth,
  getAddedTherapistCounts,
  getMonthKey,
  getNextMonthKey,
  getReferralLongCount,
  getReferralTherapies,
  getReferralVisitMinutes,
  getRemainingGenderQuota,
  getTodayISO,
  isHolidayOrSunday,
} from './engine';
import { MASTER_THERAPIES_SEED } from './master-therapies-seed';
import { getSupabaseClient, isSupabaseConfigured } from './supabase/client';
import {
  AuditLog,
  ChatMessage,
  DoOrder,
  enforceDurationCategory,
  GalleryPhoto,
  Gender,
  GlobalTherapyCatalogItem,
  Holiday,
  Hospital,
  HospitalTiming,
  PanchkramDataSnapshot,
  PatientReferral,
  PatientSessionProfile,
  PaymentMode,
  RequiredItem,
  SuperAdminSession,
  SystemSettings,
  TherapyMaster,
  TherapySession,
  User,
  UserRole,
} from './types';

const SESSION_KEY = 'panchkram_active_user_id_v1';
const PATIENT_MOBILE_KEY = 'panchkram_patient_mobile_v1';
const SUPER_ADMIN_KEY = 'panchkram_super_admin_v1';

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function emptySnapshot(): PanchkramDataSnapshot {
  return {
    hospitals: [],
    users: [],
    settings: [],
    holidays: [],
    therapies: [],
    referrals: [],
    sessions: [],
    auditLogs: [],
    galleryPhotos: [],
    hospitalTimings: [],
    chatMessages: [],
    doOrders: [],
  };
}

export async function loadPublicLandingData(): Promise<{
  hospitals: Hospital[];
  galleryPhotos: GalleryPhoto[];
}> {
  if (!isSupabaseConfigured()) {
    return { hospitals: [], galleryPhotos: [] };
  }
  const client = getSupabaseClient();
  // Only fetch gallery_photos on public home page to minimize Supabase Free Tier queries
  const gRes = await client
    .from('gallery_photos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(8);
  return {
    hospitals: [],
    galleryPhotos: (gRes.data ?? []) as GalleryPhoto[],
  };
}

export async function loadPatientSnapshot(mobile: string): Promise<PanchkramDataSnapshot> {
  if (!isSupabaseConfigured()) return emptySnapshot();
  const client = getSupabaseClient();
  const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
  const patientKey = `patient:${cleanMobile}`;

  const rRes = await client
    .from('patient_referrals')
    .select('*')
    .eq('patient_mobile', cleanMobile)
    .order('created_at', { ascending: false });

  const refs = (rRes.data ?? []) as PatientReferral[];
  if (refs.length === 0) return emptySnapshot();

  const refIds = refs.map((r) => r.id);
  const hospIds = Array.from(new Set(refs.map((r) => r.hospital_id)));
  const thIds = Array.from(
    new Set(
      refs.flatMap((r) =>
        Array.isArray(r.therapy_ids) && r.therapy_ids.length > 0 ? r.therapy_ids : [r.therapy_id]
      )
    )
  );

  const [hRes, uRes, thRes, sRes, cRes] = await Promise.all([
    client.from('hospitals').select('id, name, district, address, logo_url, created_at').in('id', hospIds),
    client
      .from('users')
      .select('id, hospital_id, name, role, gender, photo_url, is_active')
      .in('hospital_id', hospIds),
    client.from('therapies_master').select('*').in('id', thIds),
    client.from('therapy_sessions').select('*').in('referral_id', refIds).order('day_number', { ascending: true }),
    client
      .from('chat_messages')
      .select('*')
      .or(`sender_id.eq.${patientKey},recipient_id.eq.${patientKey}`)
      .order('created_at', { ascending: true })
      .limit(100),
  ]);

  return {
    ...emptySnapshot(),
    hospitals: (hRes.data ?? []) as Hospital[],
    users: (uRes.data ?? []) as User[],
    therapies: (thRes.data ?? []) as TherapyMaster[],
    referrals: refs,
    sessions: (sRes.data ?? []) as TherapySession[],
    chatMessages: (cRes.data ?? []) as ChatMessage[],
  };
}

export async function loadSnapshot(): Promise<PanchkramDataSnapshot> {
  if (!isSupabaseConfigured()) {
    return emptySnapshot();
  }
  const client = getSupabaseClient();

  const [h, u, st, hol, th, ref, ses, aud, gal, tim, chat, orders, glob] = await Promise.all([
    client.from('hospitals').select('*').order('created_at', { ascending: true }),
    client.from('users').select('*').order('created_at', { ascending: true }),
    client.from('system_settings').select('*'),
    client.from('holidays').select('*').order('holiday_date', { ascending: true }),
    client.from('therapies_master').select('*').order('sr_no', { ascending: true }),
    client.from('patient_referrals').select('*').order('created_at', { ascending: false }),
    client.from('therapy_sessions').select('*').order('scheduled_date', { ascending: true }),
    client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(40),
    client.from('gallery_photos').select('*').order('created_at', { ascending: false }).limit(12),
    client.from('hospital_timings').select('*').order('month_key', { ascending: true }),
    client.from('chat_messages').select('*').order('created_at', { ascending: true }).limit(200),
    client.from('do_orders').select('*').order('created_at', { ascending: false }).limit(25),
    client.from('global_therapies_catalog').select('*').order('sr_no', { ascending: true }),
  ]);

  if (h.error) throw new Error(h.error.message);
  if (u.error) throw new Error(u.error.message);
  if (st.error) throw new Error(st.error.message);
  if (hol.error) throw new Error(hol.error.message);
  if (th.error) throw new Error(th.error.message);
  if (ref.error) throw new Error(ref.error.message);
  if (ses.error) throw new Error(ses.error.message);

  return {
    hospitals: (h.data ?? []) as Hospital[],
    users: (u.data ?? []) as User[],
    settings: (st.data ?? []) as SystemSettings[],
    holidays: (hol.data ?? []) as Holiday[],
    therapies: (th.data ?? []) as TherapyMaster[],
    referrals: (ref.data ?? []) as PatientReferral[],
    sessions: (ses.data ?? []) as TherapySession[],
    auditLogs: (aud.data ?? []) as AuditLog[],
    galleryPhotos: (gal.data ?? []) as GalleryPhoto[],
    hospitalTimings: (tim.data ?? []) as HospitalTiming[],
    chatMessages: (chat.data ?? []) as ChatMessage[],
    doOrders: (orders.data ?? []) as DoOrder[],
    globalTherapies: (glob.data ?? []) as GlobalTherapyCatalogItem[],
  };
}

export function getStoredSessionUserId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(SESSION_KEY);
}

export function setStoredSessionUserId(userId: string | null) {
  if (typeof window === 'undefined') return;
  if (userId) localStorage.setItem(SESSION_KEY, userId);
  else localStorage.removeItem(SESSION_KEY);
}

export function getStoredPatientMobile(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(PATIENT_MOBILE_KEY);
}

export function setStoredPatientMobile(mobile: string | null) {
  if (typeof window === 'undefined') return;
  if (mobile) localStorage.setItem(PATIENT_MOBILE_KEY, mobile);
  else localStorage.removeItem(PATIENT_MOBILE_KEY);
}

export function getStoredSuperAdmin(): SuperAdminSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(SUPER_ADMIN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SuperAdminSession;
  } catch {
    return null;
  }
}

export function setStoredSuperAdmin(sa: SuperAdminSession | null) {
  if (typeof window === 'undefined') return;
  if (sa) localStorage.setItem(SUPER_ADMIN_KEY, JSON.stringify(sa));
  else localStorage.removeItem(SUPER_ADMIN_KEY);
}

export async function loginSuperAdmin(
  mobile: string,
  password: string
): Promise<{ superAdmin: SuperAdminSession | null; error?: string }> {
  const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10 || !password) {
    return { superAdmin: null, error: 'Invalid credentials' };
  }
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('verify_super_admin', {
    p_mobile: cleanMobile,
    p_password: password,
  });
  if (error) return { superAdmin: null, error: error.message };
  if (!data || !Array.isArray(data) || data.length === 0) {
    return { superAdmin: null, error: 'Invalid Super Admin username or password' };
  }
  return { superAdmin: data[0] as SuperAdminSession };
}

export async function reviewHospitalRequest(
  hospitalId: string,
  decision: 'approved' | 'rejected',
  superAdminName: string
) {
  const client = getSupabaseClient();
  const { error: hErr } = await client
    .from('hospitals')
    .update({ approval_status: decision })
    .eq('id', hospitalId);
  if (hErr) throw new Error(hErr.message);

  if (decision === 'approved') {
    const { error: uErr } = await client
      .from('users')
      .update({ is_active: true })
      .eq('hospital_id', hospitalId)
      .eq('role', 'admin');
    if (uErr) throw new Error(uErr.message);
  } else {
    const { error: uErr } = await client
      .from('users')
      .update({ is_active: false })
      .eq('hospital_id', hospitalId);
    if (uErr) throw new Error(uErr.message);
  }

  await client.from('audit_logs').insert({
    hospital_id: hospitalId,
    actor_user_id: null,
    actor_name: superAdminName,
    entity_type: 'hospital_approval',
    entity_id: hospitalId,
    action_summary: `Super Admin marked hospital registration as ${decision.toUpperCase()}`,
    reason: 'Super Admin hospital verification',
  });
}

export async function loginPatientByMobile(
  mobile: string
): Promise<{ patient: PatientSessionProfile | null; error?: string }> {
  const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10) {
    return { patient: null, error: 'Enter a valid 10-digit registered Mobile Number' };
  }
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('patient_referrals')
    .select('patient_name, hospital_id, patient_mobile')
    .eq('patient_mobile', cleanMobile)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) return { patient: null, error: error.message };
  if (!data || data.length === 0) {
    return {
      patient: null,
      error: 'No therapy record found for this mobile number. Ask your Doctor/Therapist to add your mobile.',
    };
  }
  return {
    patient: {
      mobile: cleanMobile,
      patientName: data[0].patient_name,
      hospitalId: data[0].hospital_id,
    },
  };
}

export interface PatientLastTherapySummary {
  patient_name: string;
  age: number;
  gender: Gender;
  registration_no: string;
  therapy_name: string;
  duration_minutes: number;
  total_days: number;
  status: string;
  hospital_name: string;
  first_date?: string;
  last_date?: string;
  completed_count: number;
}

export async function fetchPatientLastTherapyByMobile(
  mobile: string
): Promise<PatientLastTherapySummary | null> {
  const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10 || !isSupabaseConfigured()) return null;

  const client = getSupabaseClient();
  const { data: refs } = await client
    .from('patient_referrals')
    .select('*')
    .eq('patient_mobile', cleanMobile)
    .order('created_at', { ascending: false })
    .limit(1);

  if (!refs || refs.length === 0) return null;
  const latest = refs[0] as PatientReferral;

  const [thRes, hRes, sRes] = await Promise.all([
    client.from('therapies_master').select('name, duration_minutes').eq('id', latest.therapy_id).maybeSingle(),
    client.from('hospitals').select('name').eq('id', latest.hospital_id).maybeSingle(),
    client
      .from('therapy_sessions')
      .select('scheduled_date, status')
      .eq('referral_id', latest.id)
      .neq('status', 'cancelled')
      .order('scheduled_date', { ascending: true }),
  ]);

  const sessions = (sRes.data ?? []) as { scheduled_date: string; status: string }[];
  const completedDates = sessions
    .filter((s) => s.status === 'completed')
    .map((s) => s.scheduled_date);
  const allDates = sessions.map((s) => s.scheduled_date);

  return {
    patient_name: latest.patient_name,
    age: latest.age,
    gender: latest.gender,
    registration_no: latest.registration_no ?? '',
    therapy_name: thRes.data?.name ?? 'Panchakarma Therapy',
    duration_minutes: thRes.data?.duration_minutes ?? 30,
    total_days: latest.total_days,
    status: latest.status,
    hospital_name: hRes.data?.name ?? 'AYUSH Hospital',
    first_date: allDates[0] ?? latest.created_at.slice(0, 10),
    last_date:
      completedDates[completedDates.length - 1] ??
      allDates[allDates.length - 1] ??
      latest.created_at.slice(0, 10),
    completed_count: completedDates.length,
  };
}

export async function loginWithMobileAndPin(
  mobile: string,
  pin: string,
  loginType: 'user' | 'admin' | 'do'
): Promise<{ user: User | null; error?: string }> {
  const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10 || !/^\d{4}$/.test(pin)) {
    return { user: null, error: 'Enter a valid 10-digit Mobile Number and 4-Digit PIN' };
  }

  const client = getSupabaseClient();
  const { data, error } = await client
    .from('users')
    .select('*')
    .eq('mobile', cleanMobile)
    .eq('pin', pin)
    .maybeSingle();

  if (error) return { user: null, error: error.message };
  if (!data) return { user: null, error: 'Invalid Mobile Number or 4-Digit PIN' };

  const found = data as User;
  const { data: hosp } = await client
    .from('hospitals')
    .select('approval_status')
    .eq('id', found.hospital_id)
    .maybeSingle();

  if (hosp?.approval_status === 'pending') {
    return {
      user: null,
      error:
        'Pending Super Admin Approval: Your hospital registration is awaiting approval. (सुपर एडमिन की स्वीकृति लंबित है)',
    };
  }
  if (hosp?.approval_status === 'rejected') {
    return {
      user: null,
      error: 'This Hospital registration request was rejected by Super Admin.',
    };
  }
  if (!found.is_active) {
    return {
      user: null,
      error: 'Account is inactive or awaiting approval.',
    };
  }
  if (loginType === 'admin' && found.role !== 'admin') {
    return {
      user: null,
      error: 'This is not a Hospital Admin account. Switch to Staff or DAUO Login.',
    };
  }
  if (loginType === 'do' && found.role !== 'district_officer') {
    return {
      user: null,
      error: 'This is not a DAUO account. Switch to Staff or Admin Login.',
    };
  }
  if (loginType === 'user' && (found.role === 'admin' || found.role === 'district_officer')) {
    return {
      user: null,
      error: `This is a ${found.role === 'admin' ? 'Hospital Admin' : 'DAUO'} account. Please select the matching tab.`,
    };
  }
  return { user: found };
}

export async function createHospitalAndAdmin(input: {
  hospitalName: string;
  district: string;
  address: string;
  logoUrl?: string | null;
  adminName: string;
  mobile: string;
  pin: string;
}): Promise<{ user: User; hospital: Hospital }> {
  const cleanMobile = input.mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10) throw new Error('Enter a valid 10-digit mobile number');
  if (!/^\d{4}$/.test(input.pin)) throw new Error('PIN must be exactly 4 digits');

  const client = getSupabaseClient();

  const { data: existingUser } = await client
    .from('users')
    .select('id')
    .eq('mobile', cleanMobile)
    .maybeSingle();
  if (existingUser) {
    throw new Error('This mobile number is already registered. Please sign in.');
  }

  const hospitalId = uuid();
  const adminId = uuid();

  const hospital: Hospital = {
    id: hospitalId,
    name: input.hospitalName.trim(),
    district: input.district.trim(),
    address: input.address.trim(),
    logo_url: input.logoUrl ?? null,
    created_by_mobile: cleanMobile,
    approval_status: 'pending',
    created_at: new Date().toISOString(),
  };

  const settings: SystemSettings = {
    id: uuid(),
    hospital_id: hospitalId,
    active_male_therapists: 0,
    active_female_therapists: 0,
    working_days_per_month: computeMonthlyWorkingDays(getMonthKey(getTodayISO()), hospitalId, [])
      .workingDays,
    daily_working_minutes_per_therapist: DEFAULT_DAILY_WORKING_MINUTES,
    transition_gap_minutes: DEFAULT_TRANSITION_GAP_MINUTES,
    enable_max_long_cap: false,
    max_long_therapies_per_therapist_per_day: DEFAULT_MAX_LONG_CAP,
  };

  const adminUser: User = {
    id: adminId,
    hospital_id: hospitalId,
    name: input.adminName.trim(),
    mobile: cleanMobile,
    pin: input.pin,
    role: 'admin',
    gender: 'na',
    is_active: false, // Locked until Super Admin approves the hospital
    created_at: new Date().toISOString(),
  };

  const { data: globalCatalog } = await client
    .from('global_therapies_catalog')
    .select('*')
    .order('sr_no', { ascending: true });

  const catalogRows = (globalCatalog ?? []) as GlobalTherapyCatalogItem[];
  const seededTherapies: TherapyMaster[] =
    catalogRows.length > 0
      ? catalogRows.map((t) => ({
          id: uuid(),
          hospital_id: hospitalId,
          sr_no: t.sr_no,
          name: t.name,
          category: t.category,
          performed_by: t.performed_by,
          duration_minutes: t.duration_minutes,
          rate: t.rate,
          is_active: t.is_active,
          image_url: t.image_url ?? '',
          therapy_summary: t.therapy_summary ?? '',
          default_oil: t.default_oil ?? '',
          default_required_items: t.default_required_items ?? [],
          default_instructions: t.default_instructions ?? '',
        }))
      : MASTER_THERAPIES_SEED.map((t) => ({
          id: uuid(),
          hospital_id: hospitalId,
          ...t,
          is_active: true,
        }));

  const { error: hErr } = await client.from('hospitals').insert(hospital);
  if (hErr) throw new Error(hErr.message);

  const { error: sErr } = await client.from('system_settings').insert(settings);
  if (sErr) throw new Error(sErr.message);

  const { error: uErr } = await client.from('users').insert(adminUser);
  if (uErr) throw new Error(uErr.message);

  const { error: tErr } = await client.from('therapies_master').insert(seededTherapies);
  if (tErr) throw new Error(tErr.message);

  await client.from('audit_logs').insert({
    hospital_id: hospitalId,
    actor_user_id: adminId,
    actor_name: adminUser.name,
    entity_type: 'hospital',
    entity_id: hospitalId,
    action_summary: `Created ${hospital.name} (${hospital.district}) with Admin account and 95 official therapies`,
    reason: 'New Hospital Onboarding',
  });

  return { user: adminUser, hospital };
}

export async function createHospitalByAdmin(input: {
  hospitalName: string;
  district: string;
  address: string;
  logoUrl?: string | null;
  actor: User;
}): Promise<Hospital> {
  const client = getSupabaseClient();
  const hospitalId = uuid();

  const hospital: Hospital = {
    id: hospitalId,
    name: input.hospitalName.trim(),
    district: input.district.trim(),
    address: input.address.trim(),
    logo_url: input.logoUrl ?? null,
    created_by_mobile: input.actor.mobile,
    approval_status: 'pending',
    created_at: new Date().toISOString(),
  };

  const settings: SystemSettings = {
    id: uuid(),
    hospital_id: hospitalId,
    active_male_therapists: 0,
    active_female_therapists: 0,
    working_days_per_month: computeMonthlyWorkingDays(getMonthKey(getTodayISO()), hospitalId, [])
      .workingDays,
    daily_working_minutes_per_therapist: DEFAULT_DAILY_WORKING_MINUTES,
    transition_gap_minutes: DEFAULT_TRANSITION_GAP_MINUTES,
    enable_max_long_cap: false,
    max_long_therapies_per_therapist_per_day: DEFAULT_MAX_LONG_CAP,
  };

  const { data: globalCatalog } = await client
    .from('global_therapies_catalog')
    .select('*')
    .order('sr_no', { ascending: true });

  const catalogRows = (globalCatalog ?? []) as GlobalTherapyCatalogItem[];
  const seededTherapies: TherapyMaster[] =
    catalogRows.length > 0
      ? catalogRows.map((t) => ({
          id: uuid(),
          hospital_id: hospitalId,
          sr_no: t.sr_no,
          name: t.name,
          category: t.category,
          performed_by: t.performed_by,
          duration_minutes: t.duration_minutes,
          rate: t.rate,
          is_active: t.is_active,
          image_url: t.image_url ?? '',
          therapy_summary: t.therapy_summary ?? '',
          default_oil: t.default_oil ?? '',
          default_required_items: t.default_required_items ?? [],
          default_instructions: t.default_instructions ?? '',
        }))
      : MASTER_THERAPIES_SEED.map((t) => ({
          id: uuid(),
          hospital_id: hospitalId,
          ...t,
          is_active: true,
        }));

  const { error: hErr } = await client.from('hospitals').insert(hospital);
  if (hErr) throw new Error(hErr.message);

  const { error: sErr } = await client.from('system_settings').insert(settings);
  if (sErr) throw new Error(sErr.message);

  const { error: tErr } = await client.from('therapies_master').insert(seededTherapies);
  if (tErr) throw new Error(tErr.message);

  await client.from('audit_logs').insert({
    hospital_id: hospitalId,
    actor_user_id: input.actor.id,
    actor_name: input.actor.name,
    entity_type: 'hospital',
    entity_id: hospitalId,
    action_summary: `Admin added hospital ${hospital.name} (${hospital.district}) with 95 official therapies`,
    reason: 'Admin multi-hospital expansion',
  });

  return hospital;
}

export async function updateHospitalProfile(
  hospitalId: string,
  patch: Partial<Pick<Hospital, 'name' | 'district' | 'address' | 'logo_url'>>
) {
  const client = getSupabaseClient();
  const { error } = await client.from('hospitals').update(patch).eq('id', hospitalId);
  if (error) throw new Error(error.message);
}

export async function updateSystemSettings(
  hospitalId: string,
  patch: Partial<Omit<SystemSettings, 'id' | 'hospital_id'>>,
  actor: User
) {
  const safePatch = {
    ...patch,
    ...(patch.daily_working_minutes_per_therapist !== undefined
      ? {
          daily_working_minutes_per_therapist: Math.max(
            60,
            Math.min(720, Math.round(patch.daily_working_minutes_per_therapist))
          ),
        }
      : {}),
    ...(patch.transition_gap_minutes !== undefined
      ? {
          transition_gap_minutes: Math.max(
            0,
            Math.min(30, Math.round(patch.transition_gap_minutes))
          ),
        }
      : {}),
    ...(patch.max_long_therapies_per_therapist_per_day !== undefined
      ? {
          max_long_therapies_per_therapist_per_day: Math.max(
            1,
            Math.round(patch.max_long_therapies_per_therapist_per_day)
          ),
        }
      : {}),
  };
  const client = getSupabaseClient();
  const { error } = await client
    .from('system_settings')
    .update({ ...safePatch, updated_at: new Date().toISOString() })
    .eq('hospital_id', hospitalId);
  if (error) throw new Error(error.message);

  await client.from('audit_logs').insert({
    hospital_id: hospitalId,
    actor_user_id: actor.id,
    actor_name: actor.name,
    entity_type: 'system_settings',
    entity_id: hospitalId,
    action_summary: `Updated capacity settings: ${JSON.stringify(patch)}`,
    reason: 'Admin settings update',
  });
}

export async function saveStaffUser(input: {
  id?: string;
  hospital_id: string;
  name: string;
  mobile: string;
  pin: string;
  role: UserRole;
  gender: 'male' | 'female' | 'na';
  designation?: 'MO' | 'SMO' | '';
  photo_url?: string | null;
  can_register_patients?: boolean;
  is_active: boolean;
}) {
  const cleanMobile = input.mobile.replace(/\D/g, '').slice(-10);
  if (cleanMobile.length !== 10) throw new Error('Enter a valid 10-digit mobile number');
  if (!/^\d{4}$/.test(input.pin)) throw new Error('PIN must be 4 digits');

  const client = getSupabaseClient();
  const { data: hosp } = await client
    .from('hospitals')
    .select('approval_status')
    .eq('id', input.hospital_id)
    .maybeSingle();
  if (hosp && hosp.approval_status !== 'approved') {
    throw new Error(
      'This hospital is not yet approved by Super Admin. Staff creation is locked until approval.'
    );
  }
  if (input.id) {
    const { error } = await client
      .from('users')
      .update({
        hospital_id: input.hospital_id,
        name: input.name.trim(),
        mobile: cleanMobile,
        pin: input.pin,
        role: input.role,
        gender: input.role === 'doctor' ? 'na' : input.gender,
        designation: input.role === 'doctor' ? input.designation || 'MO' : '',
        photo_url: input.photo_url ?? null,
        can_register_patients:
          input.role === 'nodal' || (input.role !== 'admin' && Boolean(input.can_register_patients)),
        is_active: input.is_active,
      })
      .eq('id', input.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client.from('users').insert({
      id: uuid(),
      hospital_id: input.hospital_id,
      name: input.name.trim(),
      mobile: cleanMobile,
      pin: input.pin,
      role: input.role,
      gender: input.role === 'doctor' ? 'na' : input.gender,
      designation: input.role === 'doctor' ? input.designation || 'MO' : '',
      photo_url: input.photo_url ?? null,
      can_register_patients:
        input.role === 'nodal' || (input.role !== 'admin' && Boolean(input.can_register_patients)),
      is_active: input.is_active,
    });
    if (error) throw new Error(error.message);
  }
  await syncHospitalTherapistCounts(input.hospital_id);
}

export async function syncHospitalTherapistCounts(hospitalId: string) {
  const client = getSupabaseClient();
  const { data: thRows } = await client
    .from('users')
    .select('gender')
    .eq('hospital_id', hospitalId)
    .eq('role', 'therapist')
    .eq('is_active', true);

  let male = 0;
  let female = 0;
  for (const row of (thRows ?? []) as { gender: string }[]) {
    if (row.gender === 'male') male++;
    else if (row.gender === 'female') female++;
  }
  await client
    .from('system_settings')
    .update({
      active_male_therapists: male,
      active_female_therapists: female,
      updated_at: new Date().toISOString(),
    })
    .eq('hospital_id', hospitalId);
}

export async function deleteStaffUser(input: {
  staffId: string;
  staffName: string;
  staffRole: UserRole;
  hospitalId: string;
  actor: User;
}) {
  if (input.staffId === input.actor.id) {
    throw new Error('You cannot delete your own active Admin account.');
  }
  const client = getSupabaseClient();
  const { error } = await client
    .from('users')
    .delete()
    .eq('id', input.staffId)
    .eq('hospital_id', input.hospitalId);
  if (error) throw new Error(error.message);

  await syncHospitalTherapistCounts(input.hospitalId);

  await client.from('audit_logs').insert({
    hospital_id: input.hospitalId,
    actor_user_id: input.actor.id,
    actor_name: input.actor.name,
    entity_type: 'user_delete',
    entity_id: input.staffId,
    action_summary: `Admin deleted staff member ${input.staffName} (${input.staffRole})`,
    reason: 'Admin staff removal',
  });
}

export async function deletePatientReferral(input: {
  referralId: string;
  patientName: string;
  therapyName: string;
  hospitalId: string;
  actor: User;
}) {
  const client = getSupabaseClient();
  const { error } = await client
    .from('patient_referrals')
    .delete()
    .eq('id', input.referralId)
    .eq('hospital_id', input.hospitalId);
  if (error) throw new Error(error.message);

  await client.from('audit_logs').insert({
    hospital_id: input.hospitalId,
    actor_user_id: input.actor.id,
    actor_name: input.actor.name,
    entity_type: 'patient_referral_delete',
    entity_id: input.referralId,
    action_summary: `${input.actor.name} deleted ${input.patientName} — ${input.therapyName} and all linked therapy session history`,
    reason: 'User deleted patient/therapy record',
  });
}

async function commitUserPinUpdate(input: {
  targetUserId: string;
  newPin: string;
  hospitalId: string;
  actorUserId?: string | null;
  actorName: string;
  actionSummary: string;
  reason: string;
}) {
  const cleanPin = input.newPin.replace(/\D/g, '');
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new Error('PIN must be exactly 4 numeric digits');
  }
  const client = getSupabaseClient();
  const { error } = await client
    .from('users')
    .update({ pin: cleanPin })
    .eq('id', input.targetUserId)
    .eq('hospital_id', input.hospitalId);
  if (error) throw new Error(error.message);

  await client.from('audit_logs').insert({
    hospital_id: input.hospitalId,
    actor_user_id: input.actorUserId ?? null,
    actor_name: input.actorName,
    entity_type: 'user_pin',
    entity_id: input.targetUserId,
    action_summary: input.actionSummary,
    reason: input.reason,
  });
}

export async function updateUserPin(input: {
  targetUserId: string;
  targetUserName: string;
  newPin: string;
  hospitalId: string;
  actor: User;
}) {
  await commitUserPinUpdate({
    targetUserId: input.targetUserId,
    newPin: input.newPin,
    hospitalId: input.hospitalId,
    actorUserId: input.actor.id,
    actorName: input.actor.name,
    actionSummary:
      input.targetUserId === input.actor.id
        ? `Admin ${input.actor.name} updated their own login PIN`
        : `Admin ${input.actor.name} updated/reset login PIN for ${input.targetUserName}`,
    reason: 'Admin PIN management',
  });
}

export async function superAdminResetAdminPin(input: {
  adminUserId: string;
  adminName: string;
  hospitalId: string;
  newPin: string;
  superAdminName: string;
}) {
  await commitUserPinUpdate({
    targetUserId: input.adminUserId,
    newPin: input.newPin,
    hospitalId: input.hospitalId,
    actorUserId: null,
    actorName: `Super Admin (${input.superAdminName})`,
    actionSummary: `Super Admin reset Admin login PIN for ${input.adminName}`,
    reason: 'Super Admin PIN reset',
  });
}

async function syncWorkingDaysAfterHolidayChange(hospitalId: string, monthKey: string) {
  const client = getSupabaseClient();
  const { data: hols } = await client
    .from('holidays')
    .select('*')
    .eq('hospital_id', hospitalId);
  const summary = computeMonthlyWorkingDays(
    monthKey,
    hospitalId,
    (hols ?? []) as Holiday[]
  );
  await client
    .from('system_settings')
    .update({
      working_days_per_month: Math.max(1, summary.workingDays),
      updated_at: new Date().toISOString(),
    })
    .eq('hospital_id', hospitalId);
}

export async function addHoliday(hospitalId: string, holidayDate: string, occasionName: string) {
  const client = getSupabaseClient();
  const { error } = await client.from('holidays').upsert(
    {
      id: uuid(),
      hospital_id: hospitalId,
      holiday_date: holidayDate,
      occasion_name: occasionName.trim() || 'Gazetted Holiday',
    },
    { onConflict: 'hospital_id,holiday_date' }
  );
  if (error) throw new Error(error.message);
  await syncWorkingDaysAfterHolidayChange(hospitalId, getMonthKey(holidayDate));
}

export async function batchUpsertHolidays(
  hospitalId: string,
  entries: { holidayDate: string; occasionName: string }[],
  actor: User
) {
  if (entries.length === 0) return;
  const client = getSupabaseClient();
  const rows = entries.map((e) => ({
    id: uuid(),
    hospital_id: hospitalId,
    holiday_date: e.holidayDate,
    occasion_name: e.occasionName.trim() || 'Gazetted Holiday',
  }));
  const { error } = await client
    .from('holidays')
    .upsert(rows, { onConflict: 'hospital_id,holiday_date' });
  if (error) throw new Error(error.message);

  const lastMonth = getMonthKey(entries[entries.length - 1].holidayDate);
  await syncWorkingDaysAfterHolidayChange(hospitalId, lastMonth);

  await client.from('audit_logs').insert({
    hospital_id: hospitalId,
    actor_user_id: actor.id,
    actor_name: actor.name,
    entity_type: 'holidays',
    entity_id: hospitalId,
    action_summary: `Marked ${entries.length} Gazetted Holiday(s): ${entries.map((e) => e.holidayDate).join(', ')}`,
    reason: 'Admin holiday calendar update',
  });
}

export async function deleteHoliday(holidayId: string, hospitalId?: string, monthKey?: string) {
  const client = getSupabaseClient();
  const { error } = await client.from('holidays').delete().eq('id', holidayId);
  if (error) throw new Error(error.message);
  if (hospitalId && monthKey) {
    await syncWorkingDaysAfterHolidayChange(hospitalId, monthKey);
  }
}

export async function addGalleryPhoto(input: {
  hospitalId?: string;
  title: string;
  caption?: string;
  imageUrl: string;
}) {
  const client = getSupabaseClient();
  const { error } = await client.from('gallery_photos').insert({
    id: uuid(),
    hospital_id: input.hospitalId ?? null,
    title: input.title.trim(),
    caption: input.caption?.trim() ?? '',
    image_url: input.imageUrl,
  });
  if (error) throw new Error(error.message);
}

export async function deleteGalleryPhoto(photoId: string) {
  const client = getSupabaseClient();
  const { error } = await client.from('gallery_photos').delete().eq('id', photoId);
  if (error) throw new Error(error.message);
}

export async function upsertTherapy(therapy: Omit<TherapyMaster, 'id'> & { id?: string }) {
  const durationMinutes = Math.max(5, therapy.duration_minutes);
  const payload = {
    ...therapy,
    duration_minutes: durationMinutes,
    category: enforceDurationCategory(durationMinutes, therapy.category),
  };
  const client = getSupabaseClient();
  if (therapy.id) {
    const { error } = await client.from('therapies_master').update(payload).eq('id', therapy.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client.from('therapies_master').insert({ id: uuid(), ...payload });
    if (error) throw new Error(error.message);
  }
}

export async function syncTherapyDefaultsToActiveReferrals(input: {
  therapyId: string;
  hospitalId: string;
  prescribedOil: string;
  requiredItems: RequiredItem[];
  patientInstructions: string;
}) {
  const client = getSupabaseClient();
  const { error } = await client
    .from('patient_referrals')
    .update({
      prescribed_oil: input.prescribedOil,
      required_items: input.requiredItems,
      patient_instructions: input.patientInstructions,
    })
    .eq('hospital_id', input.hospitalId)
    .eq('therapy_id', input.therapyId)
    .in('status', ['pending_plan', 'active']);
  if (error) throw new Error(error.message);
}

export async function bulkImportTherapies(
  hospitalId: string,
  rows: Omit<TherapyMaster, 'id' | 'hospital_id'>[]
) {
  const toInsert: TherapyMaster[] = rows.map((r) => {
    const durationMinutes = Math.max(5, r.duration_minutes);
    return {
      id: uuid(),
      hospital_id: hospitalId,
      ...r,
      duration_minutes: durationMinutes,
      category: enforceDurationCategory(durationMinutes, r.category),
    };
  });
  const client = getSupabaseClient();
  const { error } = await client.from('therapies_master').insert(toInsert);
  if (error) throw new Error(error.message);
}

export async function upsertHospitalTiming(input: {
  hospitalId: string;
  monthKey: string;
  openTime: string;
  closeTime: string;
  actor: User;
}) {
  const client = getSupabaseClient();
  const { error } = await client.from('hospital_timings').upsert(
    {
      hospital_id: input.hospitalId,
      month_key: input.monthKey,
      open_time: input.openTime,
      close_time: input.closeTime,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'hospital_id,month_key' }
  );
  if (error) throw new Error(error.message);

  await client.from('audit_logs').insert({
    hospital_id: input.hospitalId,
    actor_user_id: input.actor.id,
    actor_name: input.actor.name,
    entity_type: 'hospital_timings',
    entity_id: input.monthKey,
    action_summary: `Set ${input.monthKey} hospital hours to ${input.openTime}–${input.closeTime}`,
    reason: 'Admin monthly timing update',
  });
}

export async function ensureGlobalCatalogSeeded(): Promise<GlobalTherapyCatalogItem[]> {
  const client = getSupabaseClient();
  const { data: existing, error } = await client
    .from('global_therapies_catalog')
    .select('*')
    .order('sr_no', { ascending: true });
  if (error) throw new Error(error.message);
  if (existing && existing.length > 0) {
    return existing as GlobalTherapyCatalogItem[];
  }
  const rows = MASTER_THERAPIES_SEED.map((t) => ({
    id: uuid(),
    sr_no: t.sr_no,
    name: t.name,
    category: t.category,
    performed_by: t.performed_by,
    duration_minutes: t.duration_minutes,
    rate: t.rate,
    is_active: true,
    image_url: '',
    therapy_summary: '',
    default_oil: '',
    default_required_items: [] as RequiredItem[],
    default_instructions: '',
  }));
  const { error: insErr } = await client
    .from('global_therapies_catalog')
    .upsert(rows, { onConflict: 'name' });
  if (insErr) throw new Error(insErr.message);
  const { data: reloaded } = await client
    .from('global_therapies_catalog')
    .select('*')
    .order('sr_no', { ascending: true });
  return (reloaded ?? rows) as GlobalTherapyCatalogItem[];
}

export async function saveGlobalTherapyAndSyncAllHospitals(input: {
  id?: string;
  previousName?: string;
  sr_no: number;
  name: string;
  category: TherapyMaster['category'];
  performed_by: TherapyMaster['performed_by'];
  duration_minutes: number;
  rate: number;
  is_active: boolean;
  image_url?: string;
  therapy_summary?: string;
  default_oil?: string;
  default_required_items?: RequiredItem[];
  default_instructions?: string;
}) {
  const client = getSupabaseClient();
  await ensureGlobalCatalogSeeded();

  const durationMinutes = Math.max(5, input.duration_minutes);
  const cleanPayload = {
    sr_no: input.sr_no,
    name: input.name.trim(),
    category: enforceDurationCategory(durationMinutes, input.category),
    performed_by: input.performed_by,
    duration_minutes: durationMinutes,
    rate: Math.max(0, input.rate),
    is_active: input.is_active,
    image_url: input.image_url?.trim() ?? '',
    therapy_summary: input.therapy_summary?.trim() ?? '',
    default_oil: input.default_oil?.trim() ?? '',
    default_required_items: input.default_required_items ?? [],
    default_instructions: input.default_instructions?.trim() ?? '',
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { error } = await client
      .from('global_therapies_catalog')
      .update(cleanPayload)
      .eq('id', input.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client
      .from('global_therapies_catalog')
      .upsert({ id: uuid(), ...cleanPayload }, { onConflict: 'name' });
    if (error) throw new Error(error.message);
  }

  // Propagate immediately to ALL existing hospitals so every login gets it
  const { data: allHospitals } = await client.from('hospitals').select('id');
  const hospitalIds = (allHospitals ?? []).map((h: { id: string }) => h.id);
  const matchName = input.previousName?.trim() || cleanPayload.name;

  for (const hId of hospitalIds) {
    const { data: existingMatch } = await client
      .from('therapies_master')
      .select('id')
      .eq('hospital_id', hId)
      .ilike('name', matchName)
      .maybeSingle();

    if (existingMatch?.id) {
      await client
        .from('therapies_master')
        .update({
          sr_no: cleanPayload.sr_no,
          name: cleanPayload.name,
          category: cleanPayload.category,
          performed_by: cleanPayload.performed_by,
          duration_minutes: cleanPayload.duration_minutes,
          rate: cleanPayload.rate,
          is_active: cleanPayload.is_active,
          image_url: cleanPayload.image_url,
          therapy_summary: cleanPayload.therapy_summary,
          default_oil: cleanPayload.default_oil,
          default_required_items: cleanPayload.default_required_items,
          default_instructions: cleanPayload.default_instructions,
        })
        .eq('id', existingMatch.id);
    } else {
      await client.from('therapies_master').insert({
        id: uuid(),
        hospital_id: hId,
        sr_no: cleanPayload.sr_no,
        name: cleanPayload.name,
        category: cleanPayload.category,
        performed_by: cleanPayload.performed_by,
        duration_minutes: cleanPayload.duration_minutes,
        rate: cleanPayload.rate,
        is_active: cleanPayload.is_active,
        image_url: cleanPayload.image_url,
        therapy_summary: cleanPayload.therapy_summary,
        default_oil: cleanPayload.default_oil,
        default_required_items: cleanPayload.default_required_items,
        default_instructions: cleanPayload.default_instructions,
      });
    }
  }
}

export async function bulkUpdateCategoryDuration(
  hospitalId: string,
  category: 'long' | 'short',
  durationMinutes: number
) {
  const client = getSupabaseClient();
  const { error } = await client
    .from('therapies_master')
    .update({ duration_minutes: Math.max(5, durationMinutes) })
    .eq('hospital_id', hospitalId)
    .eq('category', category);
  if (error) throw new Error(error.message);
}

export async function createReferral(input: {
  hospital_id: string;
  registration_no?: string;
  patient_name: string;
  age: number;
  gender: Gender;
  patient_mobile: string;
  doctor_id: string;
  created_by_user_id?: string | null;
  therapy?: TherapyMaster;
  therapies?: TherapyMaster[];
  total_days: number;
  start_date?: string;
  slot_time?: string;
  auto_schedule?: boolean;
  prescribed_oil?: string;
  required_items?: RequiredItem[];
  patient_instructions?: string;
  notes?: string;
}): Promise<{
  referral: PatientReferral;
  quotaMonthUsed: string;
  rolledOverToNextMonth: boolean;
  scheduledDates: string[];
  createdSessions: TherapySession[];
}> {
  const cleanPatientMobile = input.patient_mobile.replace(/\D/g, '').slice(-10);
  if (cleanPatientMobile.length !== 10) {
    throw new Error('Enter a valid 10-digit Patient Mobile Number');
  }

  const rawSelected =
    input.therapies && input.therapies.length > 0
      ? input.therapies
      : input.therapy
        ? [input.therapy]
        : [];
  if (rawSelected.length === 0) {
    throw new Error('Select at least 1 therapy');
  }

  const snap = await loadSnapshot();
  const settings = snap.settings.find((s) => s.hospital_id === input.hospital_id);
  const breakdown = computeVisitTimingBreakdown(rawSelected, settings);
  const primaryTherapy = breakdown.therapies[0];
  const totalCourseMinutes = breakdown.dailyVisitMinutes * Math.max(1, input.total_days);

  const currentMonth = getMonthKey(input.start_date || getTodayISO());
  let targetMonth = currentMonth;
  let rolledOverToNextMonth = false;

  if (breakdown.hasTherapistWork) {
    const addedTherapists = getAddedTherapistCounts(snap.users, input.hospital_id);
    if (addedTherapists.total === 0) {
      throw new Error(
        'Cannot register or schedule patient: Admin must add at least 1 active Panchakarma Therapist first.'
      );
    }
    if (addedTherapists[input.gender] === 0) {
      throw new Error(
        `No active ${input.gender} therapist has been added by Admin yet (Capacity = 0).`
      );
    }

    const summary = computeDoctorQuota(
      input.hospital_id,
      input.doctor_id,
      currentMonth,
      settings,
      snap.users,
      snap.referrals,
      snap.therapies,
      snap.holidays
    );
    const pool = getRemainingGenderQuota(summary, input.gender, true);
    if (pool && pool.remainingMinutesForDoctor < totalCourseMinutes) {
      const nextMonth = getNextMonthKey(currentMonth);
      const nextSummary = computeDoctorQuota(
        input.hospital_id,
        input.doctor_id,
        nextMonth,
        settings,
        snap.users,
        snap.referrals,
        snap.therapies,
        snap.holidays
      );
      const nextPool = getRemainingGenderQuota(nextSummary, input.gender, true);
      if (!nextPool || nextPool.remainingMinutesForDoctor < totalCourseMinutes) {
        throw new Error(
          `Quota exhausted for both ${currentMonth} and ${nextMonth}. Needs ${totalCourseMinutes}m, next month left: ${nextPool?.remainingMinutesForDoctor ?? 0}m.`
        );
      }
      targetMonth = nextMonth;
      rolledOverToNextMonth = true;
    }
  }

  const totalFee = Number((breakdown.dailyFeeTotal * Math.max(1, input.total_days)).toFixed(2));
  const isPureDoctorProc = !breakdown.hasTherapistWork;
  const referralId = uuid();

  const referral: PatientReferral = {
    id: referralId,
    hospital_id: input.hospital_id,
    registration_no: input.registration_no?.trim() ?? '',
    patient_name: input.patient_name.trim(),
    age: input.age,
    gender: input.gender,
    patient_mobile: cleanPatientMobile,
    doctor_id: input.doctor_id,
    created_by_user_id: input.created_by_user_id ?? null,
    therapy_id: primaryTherapy.id,
    therapy_ids: breakdown.therapies.map((t) => t.id),
    total_days: Math.max(1, input.total_days),
    daily_visit_minutes: breakdown.dailyVisitMinutes,
    total_course_minutes: totalCourseMinutes,
    quota_month: targetMonth,
    total_fee: totalFee,
    paid_fee: 0,
    payment_cleared: totalFee === 0,
    absent_count: 0,
    status: isPureDoctorProc || input.auto_schedule ? 'active' : 'pending_plan',
    prescribed_oil: input.prescribed_oil?.trim() ?? '',
    required_items: input.required_items ?? [],
    patient_instructions: input.patient_instructions?.trim() ?? '',
    notes: input.notes?.trim() ?? '',
    created_at: new Date().toISOString(),
  };

  const newSessions: TherapySession[] = [];
  if (isPureDoctorProc) {
    const procDate = input.start_date || getTodayISO();
    for (let i = 1; i <= referral.total_days; i++) {
      newSessions.push({
        id: uuid(),
        hospital_id: input.hospital_id,
        referral_id: referralId,
        day_number: i,
        scheduled_date: i === 1 ? procDate : addDaysISO(procDate, i - 1),
        performed_by_user_id: input.doctor_id,
        status: 'scheduled',
        daily_visit_minutes: 0,
        daily_fee_amount: breakdown.dailyFeeTotal,
        is_fee_paid: breakdown.dailyFeeTotal === 0,
        payment_mode: 'none',
      });
    }
  } else if (input.auto_schedule) {
    const startCandidate = rolledOverToNextMonth
      ? findEarliestAvailableDateInMonth({
          monthKey: targetMonth,
          hospitalId: input.hospital_id,
          gender: input.gender,
          visitMinutes: breakdown.dailyVisitMinutes,
          visitLongCount: breakdown.longCountInVisit,
          holidays: snap.holidays,
          settings,
          sessions: snap.sessions,
          referrals: snap.referrals,
          therapies: snap.therapies,
          users: snap.users,
        })
      : input.start_date || getTodayISO();

    const { dates } = computeConsecutiveWorkingDates({
      startDateISO: startCandidate,
      totalDays: referral.total_days,
      hospitalId: input.hospital_id,
      gender: input.gender,
      visitMinutes: breakdown.dailyVisitMinutes,
      visitLongCount: breakdown.longCountInVisit,
      performedBy: 'therapist',
      holidays: snap.holidays,
      settings,
      sessions: snap.sessions,
      referrals: snap.referrals,
      therapies: snap.therapies,
      users: snap.users,
    });

    dates.forEach((dt, idx) => {
      newSessions.push({
        id: uuid(),
        hospital_id: input.hospital_id,
        referral_id: referralId,
        day_number: idx + 1,
        scheduled_date: dt,
        performed_by_user_id: null,
        status: 'scheduled',
        slot_time: input.slot_time ?? '',
        daily_visit_minutes: breakdown.dailyVisitMinutes,
        daily_fee_amount: breakdown.dailyFeeTotal,
        is_fee_paid: breakdown.dailyFeeTotal === 0,
        payment_mode: 'none',
      });
    });
  }

  const client = getSupabaseClient();
  const { error: rErr } = await client.from('patient_referrals').insert(referral);
  if (rErr) throw new Error(rErr.message);

  if (breakdown.therapies.length > 0) {
    await client.from('referral_therapies').insert(
      breakdown.therapies.map((t, idx) => ({
        id: uuid(),
        referral_id: referralId,
        therapy_id: t.id,
        sort_order: idx,
      }))
    );
  }

  if (newSessions.length > 0) {
    const { error: sErr } = await client.from('therapy_sessions').insert(newSessions);
    if (sErr) throw new Error(sErr.message);
  }
  return {
    referral,
    quotaMonthUsed: targetMonth,
    rolledOverToNextMonth,
    scheduledDates: newSessions.map((s) => s.scheduled_date),
    createdSessions: newSessions,
  };
}

export async function planReferralSlots(
  referralId: string,
  startDateISO: string,
  slotTime?: string
): Promise<{ dates: string[]; skippedNotes: string[] }> {
  const snap = await loadSnapshot();
  const ref = snap.referrals.find((r) => r.id === referralId);
  if (!ref) throw new Error('Referral not found');
  const thMap = new Map(snap.therapies.map((t) => [t.id, t]));
  const refTherapies = getReferralTherapies(ref, thMap);
  if (refTherapies.length === 0) throw new Error('Therapy not found');
  const settings = snap.settings.find((s) => s.hospital_id === ref.hospital_id);
  const breakdown = computeVisitTimingBreakdown(refTherapies, settings);

  if (breakdown.hasTherapistWork) {
    const addedTherapists = getAddedTherapistCounts(snap.users, ref.hospital_id);
    if (addedTherapists.total === 0) {
      throw new Error(
        'Cannot schedule slots: Admin must add at least 1 active Panchakarma Therapist first.'
      );
    }
    if (addedTherapists[ref.gender] === 0) {
      throw new Error(
        `No active ${ref.gender} therapist has been added by Admin yet (Capacity = 0).`
      );
    }
  }

  const completedCount = snap.sessions.filter(
    (s) => s.referral_id === referralId && s.status === 'completed'
  ).length;
  const daysToPlan = Math.max(1, ref.total_days - completedCount);

  const { dates, skippedNotes } = computeConsecutiveWorkingDates({
    startDateISO,
    totalDays: daysToPlan,
    hospitalId: ref.hospital_id,
    gender: ref.gender,
    visitMinutes: breakdown.dailyVisitMinutes,
    visitLongCount: breakdown.longCountInVisit,
    performedBy: breakdown.hasTherapistWork ? 'therapist' : 'doctor',
    holidays: snap.holidays,
    settings,
    sessions: snap.sessions,
    referrals: snap.referrals,
    therapies: snap.therapies,
    users: snap.users,
  });

  if (dates.length < daysToPlan) {
    throw new Error('Not enough working time available within the next 180 days.');
  }

  const newSessions: TherapySession[] = dates.map((dt, idx) => ({
    id: uuid(),
    hospital_id: ref.hospital_id,
    referral_id: ref.id,
    day_number: completedCount + idx + 1,
    scheduled_date: dt,
    performed_by_user_id: null,
    status: 'scheduled',
    slot_time: slotTime ?? '',
    daily_visit_minutes: breakdown.dailyVisitMinutes,
    daily_fee_amount: breakdown.dailyFeeTotal,
    is_fee_paid: breakdown.dailyFeeTotal === 0,
    payment_mode: 'none',
  }));

  const client = getSupabaseClient();
  const { error: sErr } = await client.from('therapy_sessions').insert(newSessions);
  if (sErr) throw new Error(sErr.message);

  const { error: rErr } = await client
    .from('patient_referrals')
    .update({
      status: 'active',
      absent_count: ref.status === 'dropped_absent' ? 0 : ref.absent_count,
    })
    .eq('id', ref.id);
  if (rErr) throw new Error(rErr.message);

  return { dates, skippedNotes };
}

export async function markSessionCompleted(
  sessionId: string,
  performedByUserId: string,
  payment?: { collectFee: boolean; paymentMode: PaymentMode; receiptNo?: string }
) {
  const snap = await loadSnapshot();
  const ses = snap.sessions.find((s) => s.id === sessionId);
  if (!ses) throw new Error('Session not found');
  const ref = snap.referrals.find((r) => r.id === ses.referral_id);
  if (!ref) throw new Error('Referral not found');

  const markPaid = Boolean(payment?.collectFee && !ses.is_fee_paid && ses.daily_fee_amount > 0);
  const nextPaidFee = markPaid
    ? Math.min(ref.total_fee, Number((ref.paid_fee + ses.daily_fee_amount).toFixed(2)))
    : ref.paid_fee;
  const paymentCleared = nextPaidFee >= ref.total_fee;

  const remainingScheduled = snap.sessions.filter(
    (s) => s.referral_id === ref.id && s.id !== sessionId && s.status === 'scheduled'
  );
  const completedCountAfter =
    snap.sessions.filter((s) => s.referral_id === ref.id && s.status === 'completed').length + 1;
  const nextStatus =
    remainingScheduled.length === 0 && completedCountAfter >= ref.total_days && paymentCleared
      ? 'completed'
      : ref.status === 'pending_plan'
        ? 'active'
        : ref.status;

  const client = getSupabaseClient();
  const { error: sErr } = await client
    .from('therapy_sessions')
    .update({
      status: 'completed',
      performed_by_user_id: performedByUserId,
      is_fee_paid: markPaid ? true : ses.is_fee_paid,
      payment_mode: markPaid ? payment!.paymentMode : ses.payment_mode,
      receipt_no: markPaid ? payment?.receiptNo ?? '' : ses.receipt_no,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sessionId);
  if (sErr) throw new Error(sErr.message);

  const { error: rErr } = await client
    .from('patient_referrals')
    .update({
      paid_fee: nextPaidFee,
      payment_cleared: paymentCleared,
      status: nextStatus,
    })
    .eq('id', ref.id);
  if (rErr) throw new Error(rErr.message);
}

export async function markSessionAbsent(
  sessionId: string,
  actorUserId: string
): Promise<{ newAbsentCount: number; dropped: boolean; rescheduledTo?: string }> {
  const snap = await loadSnapshot();
  const ses = snap.sessions.find((s) => s.id === sessionId);
  if (!ses) throw new Error('Session not found');
  const ref = snap.referrals.find((r) => r.id === ses.referral_id);
  if (!ref) throw new Error('Referral not found');
  const thMap = new Map(snap.therapies.map((t) => [t.id, t]));
  const refTherapies = getReferralTherapies(ref, thMap);
  if (refTherapies.length === 0) throw new Error('Therapy not found');
  const settings = snap.settings.find((s) => s.hospital_id === ref.hospital_id);
  const visitMinutes =
    typeof ses.daily_visit_minutes === 'number' && ses.daily_visit_minutes > 0
      ? ses.daily_visit_minutes
      : getReferralVisitMinutes(ref, thMap, settings);
  const visitLongCount = getReferralLongCount(ref, thMap);

  const newAbsentCount = ref.absent_count + 1;
  const dropped = newAbsentCount >= 3;

  let rescheduledSession: TherapySession | null = null;
  let rescheduledTo: string | undefined;

  if (!dropped) {
    const refSessions = snap.sessions.filter(
      (s) => s.referral_id === ref.id && s.status !== 'cancelled'
    );
    const maxDate = refSessions.reduce(
      (max, s) => (s.scheduled_date > max ? s.scheduled_date : max),
      ses.scheduled_date
    );
    const nextStart = addDaysISO(maxDate, 1);
    const { dates } = computeConsecutiveWorkingDates({
      startDateISO: nextStart,
      totalDays: 1,
      hospitalId: ref.hospital_id,
      gender: ref.gender,
      visitMinutes,
      visitLongCount,
      performedBy: visitMinutes > 0 ? 'therapist' : 'doctor',
      holidays: snap.holidays,
      settings,
      sessions: snap.sessions,
      referrals: snap.referrals,
      therapies: snap.therapies,
      users: snap.users,
    });
    rescheduledTo = dates[0] ?? nextStart;
    rescheduledSession = {
      id: uuid(),
      hospital_id: ref.hospital_id,
      referral_id: ref.id,
      day_number: ses.day_number,
      scheduled_date: rescheduledTo,
      performed_by_user_id: null,
      status: 'scheduled',
      slot_time: ses.slot_time ?? '',
      daily_visit_minutes: visitMinutes,
      daily_fee_amount: ses.daily_fee_amount,
      is_fee_paid: ses.is_fee_paid,
      payment_mode: ses.payment_mode,
      remarks: `Auto-rescheduled after Absence #${newAbsentCount}`,
    };
  }

  const client = getSupabaseClient();
  const { error: aErr } = await client
    .from('therapy_sessions')
    .update({
      status: 'absent',
      performed_by_user_id: actorUserId,
      remarks: `Strike ${newAbsentCount}/3`,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sessionId);
  if (aErr) throw new Error(aErr.message);

  if (dropped) {
    await client
      .from('therapy_sessions')
      .update({ status: 'cancelled', remarks: 'Auto-cancelled: 3 Absences Rule' })
      .eq('referral_id', ref.id)
      .eq('status', 'scheduled');

    await client
      .from('patient_referrals')
      .update({ absent_count: newAbsentCount, status: 'dropped_absent' })
      .eq('id', ref.id);
  } else {
    await client
      .from('patient_referrals')
      .update({ absent_count: newAbsentCount })
      .eq('id', ref.id);
    if (rescheduledSession) {
      await client.from('therapy_sessions').insert(rescheduledSession);
    }
  }
  return { newAbsentCount, dropped, rescheduledTo };
}

export async function recordSessionOrReferralPayment(input: {
  referralId: string;
  sessionId?: string;
  amount: number;
  paymentMode: PaymentMode;
  receiptNo?: string;
}) {
  const snap = await loadSnapshot();
  const ref = snap.referrals.find((r) => r.id === input.referralId);
  if (!ref) throw new Error('Referral not found');

  const nextPaid = Math.min(ref.total_fee, Number((ref.paid_fee + input.amount).toFixed(2)));
  const cleared = nextPaid >= ref.total_fee;

  const client = getSupabaseClient();
  if (input.sessionId) {
    await client
      .from('therapy_sessions')
      .update({
        is_fee_paid: true,
        payment_mode: input.paymentMode,
        receipt_no: input.receiptNo ?? '',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.sessionId);
  }
  await client
    .from('patient_referrals')
    .update({ paid_fee: nextPaid, payment_cleared: cleared })
    .eq('id', ref.id);
}

export async function closeReferralCourse(referralId: string) {
  const snap = await loadSnapshot();
  const ref = snap.referrals.find((r) => r.id === referralId);
  if (!ref) throw new Error('Referral not found');
  const balance = Math.max(0, ref.total_fee - ref.paid_fee);
  if (balance > 0) {
    throw new Error(`Cannot close course: ₹${balance} pending fee balance remains.`);
  }
  const client = getSupabaseClient();
  await client
    .from('patient_referrals')
    .update({ status: 'completed', payment_cleared: true })
    .eq('id', referralId);
}

export async function adminEditPastSession(input: {
  sessionId: string;
  status: TherapySession['status'];
  scheduled_date: string;
  is_fee_paid: boolean;
  payment_mode: PaymentMode;
  receipt_no: string;
  remarks: string;
  actor: User;
  reason: string;
}) {
  const snap = await loadSnapshot();
  const ses = snap.sessions.find((s) => s.id === input.sessionId);
  if (!ses) throw new Error('Session not found');
  const ref = snap.referrals.find((r) => r.id === ses.referral_id);
  if (!ref) throw new Error('Referral not found');

  const updatedSessions = snap.sessions.map((s) =>
    s.id === input.sessionId
      ? {
          ...s,
          status: input.status,
          scheduled_date: input.scheduled_date,
          is_fee_paid: input.is_fee_paid,
          payment_mode: input.payment_mode,
          receipt_no: input.receipt_no,
          remarks: input.remarks,
          updated_at: new Date().toISOString(),
        }
      : s
  );

  const paidFromSessions = updatedSessions
    .filter((s) => s.referral_id === ref.id && s.is_fee_paid)
    .reduce((sum, s) => sum + s.daily_fee_amount, 0);
  const newPaidFee = Math.min(ref.total_fee, Math.max(0, paidFromSessions));
  const cleared = newPaidFee >= ref.total_fee;

  const log: AuditLog = {
    id: uuid(),
    hospital_id: ref.hospital_id,
    actor_user_id: input.actor.id,
    actor_name: input.actor.name,
    entity_type: 'therapy_session',
    entity_id: ses.id,
    action_summary: `Edited ${ref.patient_name} Day ${ses.day_number}: ${ses.status}→${input.status}, date ${ses.scheduled_date}→${input.scheduled_date}, paid=${input.is_fee_paid}`,
    reason: input.reason || 'Admin correction',
    created_at: new Date().toISOString(),
  };

  const client = getSupabaseClient();
  await client
    .from('therapy_sessions')
    .update({
      status: input.status,
      scheduled_date: input.scheduled_date,
      is_fee_paid: input.is_fee_paid,
      payment_mode: input.payment_mode,
      receipt_no: input.receipt_no,
      remarks: input.remarks,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.sessionId);

  await client
    .from('patient_referrals')
    .update({ paid_fee: newPaidFee, payment_cleared: cleared })
    .eq('id', ref.id);

  await client.from('audit_logs').insert(log);
}

export async function updateReferralSamagri(
  referralId: string,
  patch: {
    prescribed_oil?: string;
    required_items?: RequiredItem[];
    patient_instructions?: string;
  }
) {
  const client = getSupabaseClient();
  const { error } = await client
    .from('patient_referrals')
    .update({
      prescribed_oil: patch.prescribed_oil ?? '',
      required_items: patch.required_items ?? [],
      patient_instructions: patch.patient_instructions ?? '',
    })
    .eq('id', referralId);
  if (error) throw new Error(error.message);
}

export async function updateStaffOwnPhoto(userId: string, photoUrl: string) {
  const client = getSupabaseClient();
  const { error } = await client.from('users').update({ photo_url: photoUrl }).eq('id', userId);
  if (error) throw new Error(error.message);
}

export async function sendChatMessage(input: {
  hospitalId: string;
  senderType: 'staff' | 'patient';
  senderId: string;
  senderName: string;
  senderRole: string;
  recipientType: 'staff' | 'patient';
  recipientId: string;
  referralId?: string | null;
  message: string;
}) {
  const client = getSupabaseClient();
  const { error } = await client.from('chat_messages').insert({
    id: uuid(),
    hospital_id: input.hospitalId,
    sender_type: input.senderType,
    sender_id: input.senderId,
    sender_name: input.senderName,
    sender_role: input.senderRole,
    recipient_type: input.recipientType,
    recipient_id: input.recipientId,
    referral_id: input.referralId ?? null,
    message: input.message.trim(),
    is_read: false,
  });
  if (error) throw new Error(error.message);
}

export async function markMessagesRead(recipientId: string, senderId: string) {
  const client = getSupabaseClient();
  await client
    .from('chat_messages')
    .update({ is_read: true })
    .eq('recipient_id', recipientId)
    .eq('sender_id', senderId)
    .eq('is_read', false);
}

export async function createDoOrder(input: {
  district: string;
  hospitalId?: string | null;
  sender: User;
  title: string;
  message: string;
}) {
  const client = getSupabaseClient();
  const { error } = await client.from('do_orders').insert({
    id: uuid(),
    district: input.district,
    hospital_id: input.hospitalId || null,
    sender_id: input.sender.id,
    sender_name: input.sender.name,
    title: input.title.trim(),
    message: input.message.trim(),
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function toggleDoOrderActive(orderId: string, isActive: boolean) {
  const client = getSupabaseClient();
  const { error } = await client
    .from('do_orders')
    .update({ is_active: isActive })
    .eq('id', orderId);
  if (error) throw new Error(error.message);
}

export { isSupabaseConfigured, isHolidayOrSunday };
