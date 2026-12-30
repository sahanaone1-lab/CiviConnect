-- =============================================================================
-- CivicConnect Phase 4 – Migration 008: Initial Departments & Fictional Demo Wards
-- Safe, repeatable seed migration (ON CONFLICT DO NOTHING).
-- Note: Demo ward records are explicitly fictional for testing/hackathon use
-- and do NOT represent real government ward boundaries.
-- =============================================================================

INSERT INTO public.departments (
  department_name,
  department_code,
  description,
  contact_email,
  contact_phone,
  is_active
)
VALUES
  (
    'Roads and Infrastructure Department',
    'ROADS',
    'Handles road potholes, asphalt damage, traffic signal repairs, and roadway safety.',
    'roads-demo@civicconnect.example',
    '04400001001',
    TRUE
  ),
  (
    'Water Supply Department',
    'WATER',
    'Addresses drinking water leaks, pipeline bursts, valve repairs, and supply interruptions.',
    'water-demo@civicconnect.example',
    '04400001002',
    TRUE
  ),
  (
    'Stormwater Drainage Department',
    'DRAIN',
    'Manages drainage overflows, waterlogging, clogged storm drains, and open manholes.',
    'drainage-demo@civicconnect.example',
    '04400001003',
    TRUE
  ),
  (
    'Solid Waste Management Department',
    'WASTE',
    'Oversees garbage overflow, waste collection schedules, and public sanitation.',
    'waste-demo@civicconnect.example',
    '04400001004',
    TRUE
  ),
  (
    'Streetlight Maintenance Department',
    'LIGHT',
    'Maintains public streetlights, junction lighting, poles, and nighttime visibility.',
    'lighting-demo@civicconnect.example',
    '04400001005',
    TRUE
  ),
  (
    'Public Infrastructure Department',
    'PUBLIC',
    'Maintains footpaths, parks, public benches, civic toilets, and accessible walkways.',
    'public-infra-demo@civicconnect.example',
    '04400001006',
    TRUE
  )
ON CONFLICT (department_code) DO NOTHING;

-- Clearly labelled fictional/demo wards (NOT real government ward boundaries)
INSERT INTO public.wards (
  ward_number,
  ward_name,
  city,
  district,
  state,
  pincode,
  is_demo
)
VALUES
  ('DEMO-01', 'Demo Central Civic Zone',    'Demo City', 'Demo District', 'Demo State', '000001', TRUE),
  ('DEMO-02', 'Demo North Market Zone',     'Demo City', 'Demo District', 'Demo State', '000002', TRUE),
  ('DEMO-03', 'Demo East Lakefront Zone',   'Demo City', 'Demo District', 'Demo State', '000003', TRUE),
  ('DEMO-04', 'Demo South Parkside Zone',   'Demo City', 'Demo District', 'Demo State', '000004', TRUE),
  ('DEMO-05', 'Demo West Transit Hub Zone', 'Demo City', 'Demo District', 'Demo State', '000005', TRUE)
ON CONFLICT ((LOWER(city)), (LOWER(ward_number))) DO NOTHING;
