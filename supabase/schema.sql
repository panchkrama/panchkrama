-- ============================================================================
-- पंचक्रम (PanchKram) - Multi-Tenant AYUSH Hospital Panchakarma & Quota System
-- Pure Production Supabase PostgreSQL Schema + Storage Buckets (No Mock Data)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. HOSPITALS (Multi-Tenant Root)
CREATE TABLE IF NOT EXISTS hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  created_by_mobile TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. USERS (Mobile + 4-Digit PIN Auth + RBAC)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL UNIQUE,
  pin TEXT NOT NULL CHECK (char_length(pin) = 4),
  role TEXT NOT NULL CHECK (role IN ('admin', 'doctor', 'therapist', 'nodal', 'incharge', 'district_officer')),
  gender TEXT NOT NULL DEFAULT 'na' CHECK (gender IN ('male', 'female', 'na')),
  designation TEXT NOT NULL DEFAULT '' CHECK (designation IN ('', 'MO', 'SMO')),
  can_register_patients BOOLEAN NOT NULL DEFAULT false,
  photo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_hospital_role ON users(hospital_id, role, is_active);

-- 3. SYSTEM SETTINGS (Per-Hospital Dynamic Time-Bucket Capacity & Quota Rules)
CREATE TABLE IF NOT EXISTS system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL UNIQUE REFERENCES hospitals(id) ON DELETE CASCADE,
  active_male_therapists INTEGER NOT NULL DEFAULT 0 CHECK (active_male_therapists >= 0),
  active_female_therapists INTEGER NOT NULL DEFAULT 0 CHECK (active_female_therapists >= 0),
  working_days_per_month INTEGER NOT NULL DEFAULT 24 CHECK (working_days_per_month BETWEEN 1 AND 31),
  daily_working_minutes_per_therapist INTEGER NOT NULL DEFAULT 360 CHECK (daily_working_minutes_per_therapist BETWEEN 60 AND 720),
  transition_gap_minutes INTEGER NOT NULL DEFAULT 5 CHECK (transition_gap_minutes BETWEEN 0 AND 30),
  enable_max_long_cap BOOLEAN NOT NULL DEFAULT false,
  max_long_therapies_per_therapist_per_day INTEGER NOT NULL DEFAULT 8 CHECK (max_long_therapies_per_therapist_per_day >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. HOLIDAYS (Gazetted Holidays per Hospital)
CREATE TABLE IF NOT EXISTS holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  holiday_date DATE NOT NULL,
  occasion_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, holiday_date)
);

CREATE INDEX IF NOT EXISTS idx_holidays_hospital_date ON holidays(hospital_id, holiday_date);

-- 5. MASTER THERAPIES RATE LIST (95 Official Seeded per Hospital + Custom)
CREATE TABLE IF NOT EXISTS therapies_master (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  sr_no INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('long', 'short')),
  performed_by TEXT NOT NULL CHECK (performed_by IN ('therapist', 'doctor', 'doctor_supervision')),
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  rate NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rate >= 0),
  image_url TEXT DEFAULT '',
  therapy_summary TEXT DEFAULT '',
  default_oil TEXT DEFAULT '',
  default_required_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_instructions TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_therapies_hospital_cat ON therapies_master(hospital_id, category, is_active);

-- 6. PATIENT REFERRALS
CREATE TABLE IF NOT EXISTS patient_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  registration_no TEXT DEFAULT '',
  patient_name TEXT NOT NULL,
  age INTEGER NOT NULL CHECK (age >= 0 AND age <= 125),
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  patient_mobile TEXT NOT NULL DEFAULT '',
  doctor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  therapy_id UUID NOT NULL REFERENCES therapies_master(id),
  therapy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_days INTEGER NOT NULL DEFAULT 1 CHECK (total_days >= 1),
  daily_visit_minutes INTEGER NOT NULL DEFAULT 35,
  total_course_minutes INTEGER NOT NULL DEFAULT 35,
  quota_month TEXT NOT NULL, -- YYYY-MM
  total_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  paid_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_cleared BOOLEAN NOT NULL DEFAULT false,
  absent_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending_plan' CHECK (status IN ('pending_plan', 'active', 'completed', 'dropped_absent')),
  prescribed_oil TEXT DEFAULT '',
  required_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  patient_instructions TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referrals_hospital_month ON patient_referrals(hospital_id, quota_month, status);
CREATE INDEX IF NOT EXISTS idx_referrals_doctor ON patient_referrals(doctor_id, quota_month);

-- 7. THERAPY SESSIONS
CREATE TABLE IF NOT EXISTS therapy_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  referral_id UUID NOT NULL REFERENCES patient_referrals(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number >= 1),
  scheduled_date DATE NOT NULL,
  performed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'absent', 'cancelled')),
  slot_time TEXT DEFAULT '',
  daily_visit_minutes INTEGER NOT NULL DEFAULT 35,
  daily_fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  is_fee_paid BOOLEAN NOT NULL DEFAULT false,
  payment_mode TEXT DEFAULT 'none' CHECK (payment_mode IN ('none', 'cash', 'upi', 'receipt')),
  receipt_no TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7B. REFERRAL THERAPIES (Join Table for Combo Visits)
CREATE TABLE IF NOT EXISTS referral_therapies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id UUID NOT NULL REFERENCES patient_referrals(id) ON DELETE CASCADE,
  therapy_id UUID NOT NULL REFERENCES therapies_master(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_referral_therapies_ref ON referral_therapies(referral_id, sort_order);

-- 10. MONTH-WISE HOSPITAL OPERATING HOURS (Admin Controlled)
CREATE TABLE IF NOT EXISTS hospital_timings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL, -- YYYY-MM
  open_time TEXT NOT NULL DEFAULT '09:00', -- HH:mm (24h)
  close_time TEXT NOT NULL DEFAULT '15:00', -- HH:mm (24h)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, month_key)
);

-- 11. CROSS-ROLE CHAT & PATIENT QUERIES
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('staff', 'patient')),
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('staff', 'patient')),
  recipient_id TEXT NOT NULL,
  referral_id UUID REFERENCES patient_referrals(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_hospital_created ON chat_messages(hospital_id, created_at DESC);

-- 12. DO FLASH ORDERS / BROADCAST NOTIFICATIONS
CREATE TABLE IF NOT EXISTS do_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district TEXT NOT NULL,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. SUPER ADMINS (Locked down: verified only via SECURITY DEFINER RPC)
CREATE TABLE IF NOT EXISTS super_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT 'Super Admin',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION verify_super_admin(p_mobile TEXT, p_password TEXT)
RETURNS TABLE (id UUID, mobile TEXT, name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT sa.id, sa.mobile, sa.name
  FROM super_admins sa
  WHERE sa.mobile = p_mobile
    AND sa.password_hash = extensions.crypt(p_password, sa.password_hash);
END;
$$;

-- 14. SUPER ADMIN GLOBAL THERAPIES CATALOG (Synced to All Existing & Future Hospitals)
CREATE TABLE IF NOT EXISTS global_therapies_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sr_no INTEGER NOT NULL,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('long', 'short')),
  performed_by TEXT NOT NULL CHECK (performed_by IN ('therapist', 'doctor', 'doctor_supervision')),
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  rate NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rate >= 0),
  image_url TEXT DEFAULT '',
  therapy_summary TEXT DEFAULT '',
  default_oil TEXT DEFAULT '',
  default_required_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_instructions TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotent column upgrades for live migrations
ALTER TABLE therapy_sessions ADD COLUMN IF NOT EXISTS slot_time TEXT DEFAULT '';
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS created_by_mobile TEXT;
ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE hospitals ALTER COLUMN approval_status SET DEFAULT 'pending';
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS registration_no TEXT DEFAULT '';
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS prescribed_oil TEXT DEFAULT '';
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS required_items JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS patient_instructions TEXT DEFAULT '';
ALTER TABLE therapies_master ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';
ALTER TABLE therapies_master ADD COLUMN IF NOT EXISTS therapy_summary TEXT DEFAULT '';
ALTER TABLE therapies_master ADD COLUMN IF NOT EXISTS default_oil TEXT DEFAULT '';
ALTER TABLE therapies_master ADD COLUMN IF NOT EXISTS default_required_items JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE therapies_master ADD COLUMN IF NOT EXISTS default_instructions TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_register_patients BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation TEXT NOT NULL DEFAULT '';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'doctor', 'therapist', 'nodal', 'incharge', 'district_officer'));

ALTER TABLE therapies_master DROP CONSTRAINT IF EXISTS therapies_master_category_check;
ALTER TABLE therapies_master DROP CONSTRAINT IF EXISTS therapies_master_performed_by_check;
ALTER TABLE therapies_master DROP CONSTRAINT IF EXISTS therapies_master_duration_long_check;
UPDATE therapies_master
SET category = 'long'
WHERE duration_minutes >= 30 AND category <> 'long';
UPDATE therapies_master
SET category = CASE WHEN duration_minutes >= 30 THEN 'long' ELSE 'short' END
WHERE category = 'doctor_procedure';
ALTER TABLE therapies_master ADD CONSTRAINT therapies_master_category_check CHECK (category IN ('long', 'short'));
ALTER TABLE therapies_master ADD CONSTRAINT therapies_master_performed_by_check CHECK (performed_by IN ('therapist', 'doctor', 'doctor_supervision'));
ALTER TABLE therapies_master ADD CONSTRAINT therapies_master_duration_long_check CHECK (duration_minutes < 30 OR category = 'long');

ALTER TABLE global_therapies_catalog DROP CONSTRAINT IF EXISTS global_therapies_catalog_category_check;
ALTER TABLE global_therapies_catalog DROP CONSTRAINT IF EXISTS global_therapies_catalog_performed_by_check;
ALTER TABLE global_therapies_catalog DROP CONSTRAINT IF EXISTS global_therapies_catalog_duration_long_check;
UPDATE global_therapies_catalog
SET category = 'long'
WHERE duration_minutes >= 30 AND category <> 'long';
UPDATE global_therapies_catalog
SET category = CASE WHEN duration_minutes >= 30 THEN 'long' ELSE 'short' END
WHERE category = 'doctor_procedure';
ALTER TABLE global_therapies_catalog ADD CONSTRAINT global_therapies_catalog_category_check CHECK (category IN ('long', 'short'));
ALTER TABLE global_therapies_catalog ADD CONSTRAINT global_therapies_catalog_performed_by_check CHECK (performed_by IN ('therapist', 'doctor', 'doctor_supervision'));
ALTER TABLE global_therapies_catalog ADD CONSTRAINT global_therapies_catalog_duration_long_check CHECK (duration_minutes < 30 OR category = 'long');

UPDATE therapies_master
SET duration_minutes = 30
WHERE category = 'long' AND duration_minutes IN (45, 60);

UPDATE global_therapies_catalog
SET duration_minutes = 30
WHERE category = 'long' AND duration_minutes IN (45, 60);

UPDATE therapies_master
SET duration_minutes = 15
WHERE category = 'short' AND duration_minutes <> 15;

UPDATE global_therapies_catalog
SET duration_minutes = 15
WHERE category = 'short' AND duration_minutes <> 15;

ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE patient_referrals ALTER COLUMN doctor_id DROP NOT NULL;
ALTER TABLE patient_referrals DROP CONSTRAINT IF EXISTS patient_referrals_doctor_id_fkey;
ALTER TABLE patient_referrals ADD CONSTRAINT patient_referrals_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE therapy_sessions DROP CONSTRAINT IF EXISTS therapy_sessions_performed_by_user_id_fkey;
ALTER TABLE therapy_sessions ADD CONSTRAINT therapy_sessions_performed_by_user_id_fkey FOREIGN KEY (performed_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

-- Dynamic Time-Bucket & Combo Therapy Column Migrations
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS daily_working_minutes_per_therapist INTEGER NOT NULL DEFAULT 360;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS transition_gap_minutes INTEGER NOT NULL DEFAULT 5;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS enable_max_long_cap BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS max_long_therapies_per_therapist_per_day INTEGER NOT NULL DEFAULT 8;
ALTER TABLE system_settings DROP COLUMN IF EXISTS long_per_therapist_per_day;
ALTER TABLE system_settings DROP COLUMN IF EXISTS short_per_therapist_per_day;

ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS therapy_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS daily_visit_minutes INTEGER NOT NULL DEFAULT 35;
ALTER TABLE patient_referrals ADD COLUMN IF NOT EXISTS total_course_minutes INTEGER NOT NULL DEFAULT 35;
ALTER TABLE therapy_sessions ADD COLUMN IF NOT EXISTS daily_visit_minutes INTEGER NOT NULL DEFAULT 35;

-- Backfill existing legacy referrals/sessions with accurate minute calculations
UPDATE patient_referrals pr
SET
  therapy_ids = CASE
    WHEN jsonb_array_length(COALESCE(pr.therapy_ids, '[]'::jsonb)) = 0
      THEN jsonb_build_array(pr.therapy_id::text)
    ELSE pr.therapy_ids
  END,
  daily_visit_minutes = COALESCE((
    SELECT CASE
      WHEN tm.performed_by = 'doctor' THEN 0
      ELSE tm.duration_minutes + COALESCE(ss.transition_gap_minutes, 5)
    END
    FROM therapies_master tm
    LEFT JOIN system_settings ss ON ss.hospital_id = pr.hospital_id
    WHERE tm.id = pr.therapy_id
  ), pr.daily_visit_minutes),
  total_course_minutes = COALESCE((
    SELECT CASE
      WHEN tm.performed_by = 'doctor' THEN 0
      ELSE (tm.duration_minutes + COALESCE(ss.transition_gap_minutes, 5)) * pr.total_days
    END
    FROM therapies_master tm
    LEFT JOIN system_settings ss ON ss.hospital_id = pr.hospital_id
    WHERE tm.id = pr.therapy_id
  ), pr.total_course_minutes)
WHERE jsonb_array_length(COALESCE(pr.therapy_ids, '[]'::jsonb)) = 0;

UPDATE therapy_sessions ts
SET daily_visit_minutes = COALESCE((
  SELECT pr.daily_visit_minutes FROM patient_referrals pr WHERE pr.id = ts.referral_id
), 35)
WHERE ts.daily_visit_minutes = 35;

UPDATE system_settings ss
SET
  active_male_therapists = COALESCE((
    SELECT COUNT(*) FROM users u
    WHERE u.hospital_id = ss.hospital_id AND u.role = 'therapist' AND u.is_active = true AND u.gender = 'male'
  ), 0),
  active_female_therapists = COALESCE((
    SELECT COUNT(*) FROM users u
    WHERE u.hospital_id = ss.hospital_id AND u.role = 'therapist' AND u.is_active = true AND u.gender = 'female'
  ), 0);

CREATE INDEX IF NOT EXISTS idx_sessions_hospital_date ON therapy_sessions(hospital_id, scheduled_date, status);
CREATE INDEX IF NOT EXISTS idx_sessions_referral ON therapy_sessions(referral_id, day_number);

-- 8. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action_summary TEXT NOT NULL,
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_actor_user_id_fkey;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;

-- 9. PANCHAKARMA PHOTO GALLERY (Public Landing Showcase)
CREATE TABLE IF NOT EXISTS gallery_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  caption TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. STORAGE BUCKETS FOR THERAPIST PHOTOS, HOSPITAL LOGOS & PANCHAKARMA GALLERY
INSERT INTO storage.buckets (id, name, public)
VALUES ('therapist-photos', 'therapist-photos', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('hospital-logos', 'hospital-logos', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('panchakarma-gallery', 'panchakarma-gallery', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read media buckets" ON storage.objects;
CREATE POLICY "Public read media buckets" ON storage.objects
  FOR SELECT USING (bucket_id IN ('therapist-photos', 'hospital-logos', 'panchakarma-gallery'));

DROP POLICY IF EXISTS "Allow upload media buckets" ON storage.objects;
CREATE POLICY "Allow upload media buckets" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id IN ('therapist-photos', 'hospital-logos', 'panchakarma-gallery'));

DROP POLICY IF EXISTS "Allow update media buckets" ON storage.objects;
CREATE POLICY "Allow update media buckets" ON storage.objects
  FOR UPDATE USING (bucket_id IN ('therapist-photos', 'hospital-logos', 'panchakarma-gallery'));

DROP POLICY IF EXISTS "Allow delete media buckets" ON storage.objects;
CREATE POLICY "Allow delete media buckets" ON storage.objects
  FOR DELETE USING (bucket_id IN ('therapist-photos', 'hospital-logos', 'panchakarma-gallery'));

-- RLS Enablement (App enforces hospital_id isolation per authenticated session)
ALTER TABLE hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE therapies_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_therapies ENABLE ROW LEVEL SECURITY;
ALTER TABLE therapy_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_timings ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE do_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE global_therapies_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "App access global_therapies_catalog" ON global_therapies_catalog;
CREATE POLICY "App access global_therapies_catalog" ON global_therapies_catalog FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access hospitals" ON hospitals;
CREATE POLICY "App access hospitals" ON hospitals FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access users" ON users;
CREATE POLICY "App access users" ON users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access settings" ON system_settings;
CREATE POLICY "App access settings" ON system_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access holidays" ON holidays;
CREATE POLICY "App access holidays" ON holidays FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access therapies" ON therapies_master;
CREATE POLICY "App access therapies" ON therapies_master FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access referrals" ON patient_referrals;
CREATE POLICY "App access referrals" ON patient_referrals FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access sessions" ON therapy_sessions;
CREATE POLICY "App access sessions" ON therapy_sessions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access referral_therapies" ON referral_therapies;
CREATE POLICY "App access referral_therapies" ON referral_therapies FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access audit_logs" ON audit_logs;
CREATE POLICY "App access audit_logs" ON audit_logs FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access gallery_photos" ON gallery_photos;
CREATE POLICY "App access gallery_photos" ON gallery_photos FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access hospital_timings" ON hospital_timings;
CREATE POLICY "App access hospital_timings" ON hospital_timings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access chat_messages" ON chat_messages;
CREATE POLICY "App access chat_messages" ON chat_messages FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "App access do_orders" ON do_orders;
CREATE POLICY "App access do_orders" ON do_orders FOR ALL USING (true) WITH CHECK (true);
