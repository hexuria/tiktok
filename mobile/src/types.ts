// Shared types matching the backend's JSON shapes.

export type User = {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  status: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  role: "super_admin" | "owner" | "admin" | "manager" | "employee";
  status: "active" | "suspended";
};

export type WorkSite = {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  center_lat: number;
  center_lng: number;
  radius_m: number;
  status: "active" | "inactive";
};

export type Employee = {
  id: string;
  organization_id: string;
  user_id: string | null;
  display_name: string;
  employee_number: string | null;
  status: "active" | "inactive" | "terminated";
};

export type AttendanceEvent = {
  id: string;
  organization_id: string;
  employee_id: string;
  event_type: "clock_in" | "clock_out" | "break_start" | "break_end";
  captured_at: string;
  submitted_at: string;
  location_lat: number | null;
  location_lng: number | null;
  accuracy_m: number | null;
  device_id: string;
  ip_address: string | null;
  vpn_risk_score: number;
  mock_location_risk_score: number;
  device_integrity_risk_score: number;
  overall_risk_score: number;
  risk_flags: string[];
  requires_review: boolean;
  review_status: "unreviewed" | "approved" | "rejected" | "voided";
};

export type ClockEventResult = {
  event: AttendanceEvent;
  verdict: "accepted" | "accepted_with_review" | "rejected";
  geofence: {
    result: "inside" | "outside" | "unknown";
    distance_m: number | null;
    radius_m: number | null;
    accuracy_ok: boolean;
  };
  risk: {
    vpn: number;
    mock_location: number;
    device_integrity: number;
    overall: number;
    flags: string[];
  };
};
