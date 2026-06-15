-- TikTok Attendance App Database Schema
-- Postgres + PostGIS
-- Recommended for SQLx/Diesel migrations in the Axum backend.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS postgis;

-- -----------------------------------------------------------------------------
-- Global enums
-- -----------------------------------------------------------------------------

CREATE TYPE public.org_role AS ENUM (
    'super_admin',
    'owner',
    'admin',
    'manager',
    'employee'
);

CREATE TYPE public.member_status AS ENUM (
    'pending',
    'active',
    'suspended',
    'removed'
);

CREATE TYPE public.employee_status AS ENUM (
    'active',
    'inactive',
    'terminated'
);

CREATE TYPE public.work_site_status AS ENUM (
    'active',
    'inactive'
);

CREATE TYPE public.attendance_event_type AS ENUM (
    'clock_in',
    'clock_out',
    'break_start',
    'break_end'
);

CREATE TYPE public.attendance_session_status AS ENUM (
    'open',
    'closed',
    'flagged',
    'voided'
);

CREATE TYPE public.geofence_result AS ENUM (
    'inside',
    'outside',
    'unknown'
);

CREATE TYPE public.integrity_result AS ENUM (
    'pass',
    'warning',
    'fail',
    'unknown'
);

-- -----------------------------------------------------------------------------
-- Users and auth
-- -----------------------------------------------------------------------------

CREATE TABLE public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email CITEXT UNIQUE,
    phone TEXT,
    password_hash TEXT,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ
);

CREATE INDEX users_email_idx ON public.users (email);

CREATE TABLE public.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    device_id TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_reason TEXT
);

CREATE INDEX refresh_tokens_user_id_idx ON public.refresh_tokens (user_id);
CREATE INDEX refresh_tokens_expires_at_idx ON public.refresh_tokens (expires_at);

-- -----------------------------------------------------------------------------
-- Organizations and memberships
-- -----------------------------------------------------------------------------

CREATE TABLE public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
    logo_url TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX organizations_slug_idx ON public.organizations (slug);

CREATE TABLE public.organization_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role public.org_role NOT NULL DEFAULT 'employee',
    status public.member_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE INDEX memberships_organization_id_idx ON public.organization_memberships (organization_id);
CREATE INDEX memberships_user_id_idx ON public.organization_memberships (user_id);
CREATE INDEX memberships_status_idx ON public.organization_memberships (status);

-- -----------------------------------------------------------------------------
-- Departments and employees
-- -----------------------------------------------------------------------------

CREATE TABLE public.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE INDEX departments_organization_id_idx ON public.departments (organization_id);

CREATE TABLE public.employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    employee_number TEXT,
    display_name TEXT NOT NULL,
    phone TEXT,
    email CITEXT,
    status public.employee_status NOT NULL DEFAULT 'active',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, employee_number)
);

CREATE INDEX employees_organization_id_idx ON public.employees (organization_id);
CREATE INDEX employees_user_id_idx ON public.employees (user_id);
CREATE INDEX employees_department_id_idx ON public.employees (department_id);
CREATE INDEX employees_status_idx ON public.employees (status);

-- -----------------------------------------------------------------------------
-- Invitations
-- -----------------------------------------------------------------------------

CREATE TABLE public.invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    email CITEXT,
    phone TEXT,
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
    invited_by UUID NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
    role public.org_role NOT NULL DEFAULT 'employee',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
    expires_at TIMESTAMPTZ NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ
);

CREATE INDEX invitations_organization_id_idx ON public.invitations (organization_id);
CREATE INDEX invitations_email_idx ON public.invitations (email);
CREATE INDEX invitations_token_hash_idx ON public.invitations (token_hash);

-- -----------------------------------------------------------------------------
-- Work sites and geofences
-- -----------------------------------------------------------------------------

CREATE TABLE public.work_sites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    address TEXT,
    center GEOGRAPHY(Point, 4326) NOT NULL,
    radius_m INTEGER NOT NULL CHECK (radius_m > 0),
    boundary GEOGRAPHY(Polygon, 4326),
    status public.work_site_status NOT NULL DEFAULT 'active',
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX work_sites_organization_id_idx ON public.work_sites (organization_id);
CREATE INDEX work_sites_center_gix ON public.work_sites USING GIST (center);
CREATE INDEX work_sites_boundary_gix ON public.work_sites USING GIST (boundary);

-- Helper generated columns for Google Maps/admin UI.
ALTER TABLE public.work_sites
    ADD COLUMN IF NOT EXISTS center_lat DOUBLE PRECISION GENERATED ALWAYS AS (ST_Y(center::geometry)) STORED,
    ADD COLUMN IF NOT EXISTS center_lng DOUBLE PRECISION GENERATED ALWAYS AS (ST_X(center::geometry)) STORED;

-- -----------------------------------------------------------------------------
-- Attendance events and sessions
-- -----------------------------------------------------------------------------

CREATE TABLE public.attendance_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    event_type public.attendance_event_type NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    location GEOGRAPHY(Point, 4326),
    accuracy_m DOUBLE PRECISION,
    altitude_m DOUBLE PRECISION,
    heading_degrees DOUBLE PRECISION,
    speed_mps DOUBLE PRECISION,
    selfie_bucket TEXT NOT NULL,
    selfie_object_key TEXT NOT NULL,
    selfie_content_type TEXT NOT NULL DEFAULT 'image/jpeg',
    device_id TEXT NOT NULL,
    ip_address INET,
    ip_country TEXT,
    ip_city TEXT,
    vpn_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (vpn_risk_score BETWEEN 0 AND 100),
    mock_location_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (mock_location_risk_score BETWEEN 0 AND 100),
    device_integrity_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (device_integrity_risk_score BETWEEN 0 AND 100),
    overall_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (overall_risk_score BETWEEN 0 AND 100),
    risk_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    requires_review BOOLEAN NOT NULL DEFAULT false,
    review_status TEXT NOT NULL DEFAULT 'unreviewed' CHECK (review_status IN ('unreviewed', 'approved', 'rejected', 'voided')),
    reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX attendance_events_organization_id_idx ON public.attendance_events (organization_id);
CREATE INDEX attendance_events_employee_id_idx ON public.attendance_events (employee_id);
CREATE INDEX attendance_events_captured_at_idx ON public.attendance_events (captured_at);
CREATE INDEX attendance_events_location_gix ON public.attendance_events USING GIST (location);
CREATE INDEX attendance_events_risk_idx ON public.attendance_events (overall_risk_score, requires_review);

CREATE TABLE public.attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    work_site_id UUID REFERENCES public.work_sites(id) ON DELETE SET NULL,
    clock_in_event_id UUID NOT NULL UNIQUE REFERENCES public.attendance_events(id) ON DELETE RESTRICT,
    clock_out_event_id UUID REFERENCES public.attendance_events(id) ON DELETE SET NULL,
    status public.attendance_session_status NOT NULL DEFAULT 'open',
    scheduled_start_at TIMESTAMPTZ,
    scheduled_end_at TIMESTAMPTZ,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    early_minutes INTEGER NOT NULL DEFAULT 0,
    total_worked_seconds INTEGER NOT NULL DEFAULT 0,
    overall_risk_score INTEGER NOT NULL DEFAULT 0,
    requires_review BOOLEAN NOT NULL DEFAULT false,
    reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX attendance_sessions_organization_id_idx ON public.attendance_sessions (organization_id);
CREATE INDEX attendance_sessions_employee_id_idx ON public.attendance_sessions (employee_id);
CREATE INDEX attendance_sessions_work_site_id_idx ON public.attendance_sessions (work_site_id);
CREATE INDEX attendance_sessions_status_idx ON public.attendance_sessions (status);
CREATE INDEX attendance_sessions_created_at_idx ON public.attendance_sessions (created_at);

-- -----------------------------------------------------------------------------
-- Geofence checks
-- -----------------------------------------------------------------------------

CREATE TABLE public.geofence_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.attendance_events(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    work_site_id UUID REFERENCES public.work_sites(id) ON DELETE SET NULL,
    selected_site_id UUID REFERENCES public.work_sites(id) ON DELETE SET NULL,
    result public.geofence_result NOT NULL,
    distance_m DOUBLE PRECISION,
    radius_m INTEGER,
    accuracy_m DOUBLE PRECISION,
    accuracy_threshold_m INTEGER,
    accuracy_ok BOOLEAN,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX geofence_checks_event_id_idx ON public.geofence_checks (event_id);
CREATE INDEX geofence_checks_work_site_id_idx ON public.geofence_checks (work_site_id);
CREATE INDEX geofence_checks_result_idx ON public.geofence_checks (result);

-- -----------------------------------------------------------------------------
-- Device trust and anti-cheat checks
-- -----------------------------------------------------------------------------

CREATE TABLE public.device_trust_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
    device_model TEXT,
    os_version TEXT,
    app_version TEXT,
    attestation_status public.integrity_result NOT NULL DEFAULT 'unknown',
    trust_score INTEGER NOT NULL DEFAULT 50 CHECK (trust_score BETWEEN 0 AND 100),
    risk_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, employee_id, device_id)
);

CREATE INDEX device_trust_employee_id_idx ON public.device_trust_records (employee_id);
CREATE INDEX device_trust_device_id_idx ON public.device_trust_records (device_id);

CREATE TABLE public.vpn_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.attendance_events(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    ip_address INET NOT NULL,
    ip_country TEXT,
    ip_city TEXT,
    ip_asn TEXT,
    is_vpn BOOLEAN,
    is_proxy BOOLEAN,
    is_tor BOOLEAN,
    is_hosting_provider BOOLEAN,
    risk_score INTEGER NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    result public.integrity_result NOT NULL DEFAULT 'unknown',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX vpn_checks_event_id_idx ON public.vpn_checks (event_id);
CREATE INDEX vpn_checks_ip_address_idx ON public.vpn_checks (ip_address);
CREATE INDEX vpn_checks_result_idx ON public.vpn_checks (result);

CREATE TABLE public.mock_location_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.attendance_events(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    is_mock_location BOOLEAN,
    developer_options_enabled BOOLEAN,
    provider_name TEXT,
    risk_score INTEGER NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    result public.integrity_result NOT NULL DEFAULT 'unknown',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX mock_location_checks_event_id_idx ON public.mock_location_checks (event_id);
CREATE INDEX mock_location_checks_result_idx ON public.mock_location_checks (result);

-- -----------------------------------------------------------------------------
-- Audit logs
-- -----------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    actor_employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id UUID,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_organization_id_idx ON public.audit_logs (organization_id);
CREATE INDEX audit_logs_actor_user_id_idx ON public.audit_logs (actor_user_id);
CREATE INDEX audit_logs_created_at_idx ON public.audit_logs (created_at);

-- -----------------------------------------------------------------------------
-- Updated_at trigger helper
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER organizations_set_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER organization_memberships_set_updated_at
BEFORE UPDATE ON public.organization_memberships
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER departments_set_updated_at
BEFORE UPDATE ON public.departments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER employees_set_updated_at
BEFORE UPDATE ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER work_sites_set_updated_at
BEFORE UPDATE ON public.work_sites
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER attendance_sessions_set_updated_at
BEFORE UPDATE ON public.attendance_sessions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER device_trust_records_set_updated_at
BEFORE UPDATE ON public.device_trust_records
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Useful views
-- -----------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_attendance_sessions_with_names AS
SELECT
    s.id,
    s.organization_id,
    o.name AS organization_name,
    s.employee_id,
    e.display_name AS employee_name,
    e.employee_number,
    s.work_site_id,
    ws.name AS work_site_name,
    s.clock_in_event_id,
    s.clock_out_event_id,
    s.status,
    s.late_minutes,
    s.early_minutes,
    s.total_worked_seconds,
    s.overall_risk_score,
    s.requires_review,
    s.created_at,
    s.updated_at
FROM public.attendance_sessions s
JOIN public.employees e ON e.id = s.employee_id
JOIN public.organizations o ON o.id = s.organization_id
LEFT JOIN public.work_sites ws ON ws.id = s.work_site_id;
