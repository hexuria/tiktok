# Anti-Cheat Endpoints

## Design

The anti-cheat module is server-side scoring helpers that:
- Validate inputs from the mobile (or admin)
- Compute a risk score (0-100)
- Persist a `vpn_checks` or `mock_location_checks` row
- Return a verdict (pass / warning / fail)

The actual clock-in flow (POST /attendance/events) already does its own
inline risk scoring from client-supplied signals. These standalone
endpoints are for:
- Pre-flight checks (mobile app calls before submitting the event)
- Admin manual review (re-score an existing event)
- Future: integration with a real IP-intelligence provider

## Endpoints

All under `/api/v1/anti-cheat/...`.

### POST /anti-cheat/vpn-check

Input:
- organization_id
- employee_id (optional)
- ip_address (required)

Behavior:
- Look up the IP against a static allowlist of public DNS / loopback / RFC1918
- If it matches, score 0
- Otherwise, score based on heuristic (private IP from a "public" client = suspicious)
- Persist a row in `vpn_checks`
- Return { result: pass|warning|fail, is_vpn, is_proxy, is_tor, risk_score, payload }

Note: the real implementation will call an IP-intel provider (e.g. IPQualityScore,
MaxMind, ipinfo). For the MVP this is a heuristic.

### POST /anti-cheat/location-consistency

Input:
- ip_country
- ip_city
- gps_lat
- gps_lng

Behavior:
- If the IP country is provided and the GPS is far from the country's
  expected region, flag as warning (50) or fail (80) depending on
  distance. The real implementation will use a country-bbox lookup.
- For MVP: if ip_country is set and differs from a placeholder, score 30
  (warning) if no GPS, or 0 if no IP.

### POST /anti-cheat/impossible-travel

Input:
- organization_id
- employee_id
- previous_lat, previous_lng, previous_at
- current_lat, current_lng, current_at

Behavior:
- Compute haversine distance in km between the two points
- Compute elapsed seconds
- Compute speed in m/s
- If speed > 200 m/s (~720 km/h, faster than a commercial jet), score 100
  (impossible)
- If speed > 80 m/s (~288 km/h, faster than a car), score 60 (suspicious)
- Else score 0
- Return { result, distance_m, seconds, speed_mps, risk_score }

### Persisting from clock-in

The clock-in event already accepts `anti_cheat.vpn` and `anti_cheat.mock_location`
blocks and stores their scores on the event row. The schema has
`vpn_checks` and `mock_location_checks` tables for per-check history.
For now, these are populated when:
- The mobile pre-calls /anti-cheat/vpn-check (with employee_id) before
  submitting the event, AND
- The client also passes the `vpn_checks` rows it received in the event
  submit payload

For MVP, the clock-in event will create a `vpn_checks` row itself if the
client provides a `vpn.ip_address` and a `vpn.risk_score` in the anti_cheat
block. This keeps the wire format simple.

## Decisions

- All endpoints require JWT auth.
- No external IP-intel provider yet. Heuristic only.
- `vpn_checks` rows are linked to events via the `event_id` foreign key;
  the clock-in flow will write them when the client includes a vpn block.
- The endpoints return the same envelope as the clock-in flow (risk + flags)
  for consistency.
