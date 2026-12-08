export type UserRole =
  | 'admin'
  | 'doctor'
  | 'therapist'
  | 'nodal'
  | 'incharge'
  | 'district_officer';
export type Gender = 'male' | 'female';
export type StaffGender = 'male' | 'female' | 'na';
export type DoctorDesignation = '' | 'MO' | 'SMO';
export type TherapyCategory = 'long' | 'short';
export type PerformedBy = 'therapist' | 'doctor' | 'doctor_supervision';

export function formatTherapyCategoryLabel(category: TherapyCategory): string {
  return category === 'long' ? 'Long Therapy' : 'Short Therapy';
}

export function enforceDurationCategory(
  durationMinutes: number,
  category: TherapyCategory
): TherapyCategory {
  return durationMinutes >= 30 ? 'long' : category;
}

export function formatPerformedByLabel(performedBy: PerformedBy): string {
  if (performedBy === 'doctor') return 'Doctor Only';
  if (performedBy === 'doctor_supervision') return 'Doctor Supervision';
  return 'Therapist';
}
export type ReferralStatus = 'pending_plan' | 'active' | 'completed' | 'dropped_absent';
export type SessionStatus = 'scheduled' | 'completed' | 'absent' | 'cancelled';
export type PaymentMode = 'none' | 'cash' | 'upi' | 'receipt';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export const UTTARAKHAND_DISTRICTS: readonly string[] = [
  'Almora',
  'Bageshwar',
  'Chamoli',
  'Champawat',
  'Dehradun',
  'Haridwar',
  'Nainital',
  'Pauri Garhwal',
  'Pithoragarh',
  'Rudraprayag',
  'Tehri Garhwal',
  'Udham Singh Nagar',
  'Uttarkashi',
];

export interface Hospital {
  id: string;
  name: string;
  district: string;
  address: string;
  logo_url?: string | null;
  created_by_mobile?: string | null;
  approval_status?: ApprovalStatus;
  created_at: string;
}

export interface SuperAdminSession {
  id: string;
  mobile: string;
  name: string;
}

export interface User {
  id: string;
  hospital_id: string;
  name: string;
  mobile: string;
  pin: string;
  role: UserRole;
  gender: StaffGender;
  designation?: DoctorDesignation;
  photo_url?: string | null;
  can_register_patients?: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface SystemSettings {
  id: string;
  hospital_id: string;
  active_male_therapists: number;
  active_female_therapists: number;
  working_days_per_month: number;
  daily_working_minutes_per_therapist: number;
  transition_gap_minutes: number;
  enable_max_long_cap: boolean;
  max_long_therapies_per_therapist_per_day: number;
}

export interface Holiday {
  id: string;
  hospital_id: string;
  holiday_date: string; // YYYY-MM-DD
  occasion_name: string;
}

export interface RequiredItem {
  name: string;
  qty: string;
}

export interface TherapyMaster {
  id: string;
  hospital_id: string;
  sr_no: number;
  name: string;
  category: TherapyCategory;
  performed_by: PerformedBy;
  duration_minutes: number;
  rate: number;
  is_active: boolean;
  image_url?: string;
  therapy_summary?: string;
  default_oil?: string;
  default_required_items?: RequiredItem[];
  default_instructions?: string;
}

export interface GlobalTherapyCatalogItem {
  id: string;
  sr_no: number;
  name: string;
  category: TherapyCategory;
  performed_by: PerformedBy;
  duration_minutes: number;
  rate: number;
  is_active: boolean;
  image_url?: string;
  therapy_summary?: string;
  default_oil?: string;
  default_required_items?: RequiredItem[];
  default_instructions?: string;
  updated_at?: string;
}

export interface PatientReferral {
  id: string;
  hospital_id: string;
  registration_no?: string;
  patient_name: string;
  age: number;
  gender: Gender;
  patient_mobile: string;
  doctor_id: string | null;
  created_by_user_id?: string | null;
  therapy_id: string;
  therapy_ids?: string[];
  total_days: number;
  daily_visit_minutes?: number;
  total_course_minutes?: number;
  quota_month: string; // YYYY-MM
  total_fee: number;
  paid_fee: number;
  payment_cleared: boolean;
  absent_count: number;
  status: ReferralStatus;
  prescribed_oil?: string;
  required_items?: RequiredItem[];
  patient_instructions?: string;
  notes?: string;
  created_at: string;
}

export interface TherapySession {
  id: string;
  hospital_id: string;
  referral_id: string;
  day_number: number;
  scheduled_date: string; // YYYY-MM-DD
  performed_by_user_id?: string | null;
  status: SessionStatus;
  slot_time?: string;
  daily_visit_minutes?: number;
  daily_fee_amount: number;
  is_fee_paid: boolean;
  payment_mode: PaymentMode;
  receipt_no?: string;
  remarks?: string;
  updated_at?: string;
}

export interface AuditLog {
  id: string;
  hospital_id: string;
  actor_user_id?: string | null;
  actor_name: string;
  entity_type: string;
  entity_id: string;
  action_summary: string;
  reason?: string;
  created_at: string;
}

export interface PoolQuota {
  totalMinutesCapacity: number;
  perDoctorMinutesQuota: number;
  usedMinutesByDoctor: number;
  remainingMinutesForDoctor: number;
  totalUsedMinutesHospital: number;
  dailyWorkingMinutesPerTherapist: number;
  activeGenderTherapists: number;
}

export interface DoctorQuotaSummary {
  doctorId: string;
  doctorName: string;
  monthKey: string;
  workingDaysInMonth: number;
  activeDoctorsCount: number;
  malePool: PoolQuota;
  femalePool: PoolQuota;
  doctorProceduresCount: number;
  totalReferredPatients: number;
}

export interface EmployeeOfMonthStats {
  therapist: User;
  hospitalName: string;
  totalRevenue: number;
  completedSessions: number;
  monthKey: string;
  isFallbackPreviousMonth: boolean;
}

export interface TopTherapyStat {
  therapy: TherapyMaster;
  sessionCount: number;
  revenue: number;
  sharePercent: number;
}

export interface GalleryPhoto {
  id: string;
  hospital_id?: string | null;
  title: string;
  caption?: string;
  image_url: string;
  created_at: string;
}

export interface HospitalTiming {
  id: string;
  hospital_id: string;
  month_key: string; // YYYY-MM
  open_time: string; // HH:mm
  close_time: string; // HH:mm
}

export interface ChatMessage {
  id: string;
  hospital_id: string;
  sender_type: 'staff' | 'patient';
  sender_id: string;
  sender_name: string;
  sender_role: string;
  recipient_type: 'staff' | 'patient';
  recipient_id: string;
  referral_id?: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface DoOrder {
  id: string;
  district: string;
  hospital_id?: string | null;
  sender_id: string;
  sender_name: string;
  title: string;
  message: string;
  is_active: boolean;
  created_at: string;
}

export interface PatientSessionProfile {
  mobile: string;
  patientName: string;
  hospitalId: string;
}

export interface PanchkramDataSnapshot {
  hospitals: Hospital[];
  users: User[];
  settings: SystemSettings[];
  holidays: Holiday[];
  therapies: TherapyMaster[];
  referrals: PatientReferral[];
  sessions: TherapySession[];
  auditLogs: AuditLog[];
  galleryPhotos: GalleryPhoto[];
  hospitalTimings: HospitalTiming[];
  chatMessages: ChatMessage[];
  doOrders: DoOrder[];
  globalTherapies?: GlobalTherapyCatalogItem[];
}
