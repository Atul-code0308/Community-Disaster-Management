import crypto from 'node:crypto';

export const DEMO_ORG_ID = 'd0000000-0000-4000-8000-000000000001';
export const DEMO_COMM_ID = 'd0000000-0000-4000-8000-000000000002';

export const DEMO_SHELTERS = [
  {
    id: 'd0000000-0000-4000-8000-000000000101',
    name: '[DEMO] Ullal Govt Polytechnic Relief Center',
    address: 'Kotepura Main Road, Ullal, Mangaluru, Dakshina Kannada 575020',
    capacity: 120,
    occupancy: 54,
    status: 'open',
    latitude: 12.8086,
    longitude: 74.8512,
    contact_person: 'Divya Rao [DEMO]',
    contact_phone: '+91 824 2461101',
    facilities: ['Drinking Water', 'Hot Meals', 'Basic Medical', 'Backup Power'],
    accessibility: 'Ground-floor ramps, accessible washrooms, Kannada/Tulu/Hindi signage',
  },
  {
    id: 'd0000000-0000-4000-8000-000000000102',
    name: '[DEMO] Town Hall Cyclone Relief Camp, Mangaluru',
    address: 'Hampankatta Circle, Mangaluru, Dakshina Kannada 575001',
    capacity: 250,
    occupancy: 148,
    status: 'open',
    latitude: 12.8691,
    longitude: 74.8422,
    contact_person: 'Raghavendra Bhat [DEMO]',
    contact_phone: '+91 824 2421102',
    facilities: ['Drinking Water', 'Full Medical', 'Hot Meals', 'Backup Power', 'Sanitation'],
    accessibility: 'Step-free main hall entrance, wheelchair bays, dedicated medical isolation room',
  },
  {
    id: 'd0000000-0000-4000-8000-000000000103',
    name: '[DEMO] Bantwal Taluk Stadium Flood Shelter',
    address: 'BC Road, Bantwal, Dakshina Kannada 574219',
    capacity: 180,
    occupancy: 162,
    status: 'limited',
    latitude: 12.8938,
    longitude: 75.0365,
    contact_person: 'Manjunath Alva [DEMO]',
    contact_phone: '+91 8255 232103',
    facilities: ['Drinking Water', 'Basic Medical', 'Hot Meals'],
    accessibility: 'Covered pavilion access, priority family and elderly seating',
  },
  {
    id: 'd0000000-0000-4000-8000-000000000104',
    name: '[DEMO] Mulki Community Hall Standby Shelter',
    address: 'NH-66 Junction, Mulki, Dakshina Kannada 574154',
    capacity: 100,
    occupancy: 0,
    status: 'standby',
    latitude: 13.0908,
    longitude: 74.7948,
    contact_person: 'Shobha Kulkarni [DEMO]',
    contact_phone: '+91 824 2291104',
    facilities: ['Drinking Water', 'Backup Power'],
    accessibility: 'Wide courtyard entry, standby generator tested',
  },
];

export const DEMO_AUX_TEAM_ID = 'd0000000-0000-4000-8000-000000000201';

export const DEMO_EXTERNAL_ALERTS = {
  floodWarning: 'd0000000-0000-4000-8000-000000000501',
  coastalWave: 'd0000000-0000-4000-8000-000000000502',
  ghatThunder: 'd0000000-0000-4000-8000-000000000503',
  expiredRain: 'd0000000-0000-4000-8000-000000000504',
};

/**
 * Generates a deterministic RFC-4122 v4-shaped UUID from a stable demo slug.
 * Passes both Postgres uuid checks and Edge Function UUIDv4 regex validation.
 */
export function demoUuid(slug) {
  const hash = crypto.createHash('sha256').update(`cdarm-demo-v1:${slug}`).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function demoUsers(extraUsers = false) {
  const core = [
    {
      key: 'rescue1',
      email: 'demo.rescue1@cdarm.example',
      requested_role: 'rescue_team',
      contact_name: 'Vikram Shenoy [DEMO]',
      phone: '+91 98450 11001',
      emergency_contact_name: 'Ananya Shenoy [DEMO]',
      emergency_contact_phone: '+91 98450 11091',
      decision: 'approved',
      decision_note: '[DEMO] Approved swiftwater and flood rescue unit for Dakshina Kannada.',
      details: {
        team_name: '[DEMO] Netravati Swiftwater Rescue Unit',
        capabilities: ['Swiftwater Rescue', 'Boat Evacuation', 'Flood Triage'],
        operating_area: 'Bantwal, Panemangalore & Netravati Basin',
      },
      needsDocument: true,
    },
    {
      key: 'volunteer1',
      email: 'demo.volunteer1@cdarm.example',
      requested_role: 'volunteer',
      contact_name: 'Arjun Hegde [DEMO]',
      phone: '+91 98450 11002',
      emergency_contact_name: 'Prashanth Hegde [DEMO]',
      emergency_contact_phone: '+91 98450 11092',
      decision: 'approved',
      decision_note: '[DEMO] Verified first-aid and field relief volunteer.',
      details: {
        skills: ['First Aid & CPR', 'Flood Relief', 'Community Outreach'],
        availability: 'Weekdays & Emergency Callout',
        service_area: 'Mangaluru Urban, Ullal & Pumpwell',
      },
    },
    {
      key: 'shelter1',
      email: 'demo.shelter1@cdarm.example',
      requested_role: 'shelter_manager',
      contact_name: 'Divya Rao [DEMO]',
      phone: '+91 98450 11003',
      emergency_contact_name: 'Srinivas Rao [DEMO]',
      emergency_contact_phone: '+91 98450 11093',
      shelter_id: DEMO_SHELTERS[0].id,
      decision: 'approved',
      decision_note: '[DEMO] Assigned to manage Ullal Govt Polytechnic Relief Center.',
      details: {
        experience: '5 years managing Dakshina Kannada monsoon relief camps',
      },
    },
    {
      key: 'provider1',
      email: 'demo.provider1@cdarm.example',
      requested_role: 'resource_provider',
      contact_name: 'Karthik Kamath [DEMO]',
      phone: '+91 98450 11004',
      emergency_contact_name: 'Nandini Kamath [DEMO]',
      emergency_contact_phone: '+91 98450 11094',
      decision: 'approved',
      decision_note: '[DEMO] Approved regional relief depot inventory provider.',
      details: {
        organization_title: '[DEMO] Sahyadri Relief & Red Cross Depot',
        resource_types: ['water', 'food', 'medical', 'rescue_equipment', 'blankets', 'shelter_materials', 'transport'],
      },
    },
    {
      key: 'pending1',
      email: 'demo.pending1@cdarm.example',
      requested_role: 'volunteer',
      contact_name: 'Sneha Pai [DEMO]',
      phone: '+91 98450 11005',
      decision: 'under_review',
      decision_note: '[DEMO] Reviewing district Red Cross first-aid certificate.',
      details: {
        skills: ['Medical Triage', 'Kannada/Tulu Translation'],
        availability: 'Full-time during monsoon alert',
        service_area: 'Puttur & Bantwal',
      },
    },
  ];

  if (!extraUsers) return core;

  return [
    ...core,
    {
      key: 'volunteer2',
      email: 'demo.volunteer2@cdarm.example',
      requested_role: 'volunteer',
      contact_name: 'Kavya Shetty [DEMO]',
      phone: '+91 98450 11006',
      emergency_contact_name: 'Ramesh Shetty [DEMO]',
      emergency_contact_phone: '+91 98450 11096',
      decision: 'approved',
      decision_note: '[DEMO] Verified logistics and evacuation volunteer.',
      details: {
        skills: ['Evacuation Support', 'Shelter Logistics', 'Tulu/Kannada'],
        availability: 'On-call',
        service_area: 'Bantwal & Baikampady',
      },
    },
    {
      key: 'teammember1',
      email: 'demo.teammember1@cdarm.example',
      requested_role: 'team_member',
      contact_name: 'Prakash Alva [DEMO]',
      phone: '+91 98450 11007',
      emergency_contact_name: 'Geetha Alva [DEMO]',
      emergency_contact_phone: '+91 98450 11097',
      team_id: DEMO_AUX_TEAM_ID,
      decision: 'approved',
      decision_note: '[DEMO] Added to Coastal Medical & Cyclone Support Team.',
      details: {
        team_id: DEMO_AUX_TEAM_ID,
        role_note: 'Field triage and radio coordination',
      },
    },
    {
      key: 'coordteam1',
      email: 'demo.coordteam1@cdarm.example',
      requested_role: 'coordinator_team',
      contact_name: 'Meera Nair [DEMO]',
      phone: '+91 98450 11008',
      decision: 'approved',
      decision_note: '[DEMO] Approved coordinator support role with scoped duties.',
      assigned_responsibilities: ['review_applications', 'manage_alerts', 'assign_teams', 'coordinate_resources', 'manage_shelters'],
      details: {
        responsibilities: ['review_applications', 'manage_alerts', 'assign_teams', 'coordinate_resources', 'manage_shelters'],
        responsibilities_text: 'District Control Room support for alerts, shelter capacity, and volunteer coordination.',
      },
    },
  ];
}

function isoDaysOffset(days, hours = 0) {
  return new Date(Date.now() + days * 86_400_000 + hours * 3_600_000);
}

function isoDateDaysOffset(days) {
  return isoDaysOffset(days).toISOString().slice(0, 10);
}

export function demoResourcesSpec() {
  return [
    {
      key: 'water-cans',
      id: demoUuid('resource:water-cans'),
      name: '[DEMO] 20L Packaged Drinking Water Cans',
      category: 'water',
      total_quantity: 400,
      unit: 'cans',
      location: 'Mangaluru Central Relief Depot, Bunder',
      expires_on: isoDateDaysOffset(180),
      availability: 'available',
      low_stock_threshold: 60,
    },
    {
      key: 'ration-kits',
      id: demoUuid('resource:ration-kits'),
      name: '[DEMO] Ready-to-Eat Meal & Dry Ration Kits',
      category: 'food',
      total_quantity: 300,
      unit: 'kits',
      location: 'Kuntikan Civil Supplies Godown, Mangaluru',
      expires_on: isoDateDaysOffset(90),
      availability: 'available',
      low_stock_threshold: 50,
    },
    {
      key: 'trauma-kits',
      id: demoUuid('resource:trauma-kits'),
      name: '[DEMO] ORS & Trauma First-Aid Kits',
      category: 'medical',
      total_quantity: 35,
      unit: 'kits',
      location: 'Wenlock District Medical Store, Hampankatta',
      expires_on: isoDateDaysOffset(120),
      availability: 'limited',
      low_stock_threshold: 40,
    },
    {
      key: 'purification-tabs',
      id: demoUuid('resource:purification-tabs'),
      name: '[DEMO] Halogen Water Purification Tablet Packs',
      category: 'water',
      total_quantity: 120,
      unit: 'packs',
      location: 'Bantwal Taluk Relief Store',
      expires_on: isoDateDaysOffset(15),
      availability: 'available',
      low_stock_threshold: 25,
    },
    {
      key: 'rescue-boats',
      id: demoUuid('resource:rescue-boats'),
      name: '[DEMO] Inflatable Dinghies & Life-Jacket Sets',
      category: 'rescue_equipment',
      total_quantity: 18,
      unit: 'sets',
      location: 'Panambur Coastal Guard Staging Yard',
      expires_on: '',
      availability: 'available',
      low_stock_threshold: 4,
    },
    {
      key: 'tarpaulins',
      id: demoUuid('resource:tarpaulins'),
      name: '[DEMO] Heavy-Duty Waterproof Tarpaulin Sheets',
      category: 'shelter_materials',
      total_quantity: 160,
      unit: 'sheets',
      location: 'Ullal Polytechnic Relief Store',
      expires_on: '',
      availability: 'available',
      low_stock_threshold: 30,
    },
    {
      key: 'blankets',
      id: demoUuid('resource:blankets'),
      name: '[DEMO] Thermal Blankets & Sleeping Mat Packs',
      category: 'blankets',
      total_quantity: 220,
      unit: 'packs',
      location: 'Mangaluru Town Hall Camp Store',
      expires_on: '',
      availability: 'available',
      low_stock_threshold: 40,
    },
    {
      key: 'generators',
      id: demoUuid('resource:generators'),
      name: '[DEMO] 15kVA Mobile Diesel Generator Units',
      category: 'other',
      total_quantity: 2,
      unit: 'units',
      location: 'Baikampady PWD Yard (Under Maintenance)',
      expires_on: '',
      availability: 'unavailable',
      low_stock_threshold: 1,
    },
  ];
}

export function demoIncidentsSpec() {
  return [
    {
      key: 'bantwal-flood',
      id: demoUuid('incident:bantwal-flood'),
      title: '[DEMO] Netravati River Embankment Overflow at Panemangalore',
      category: 'flood',
      severity: 'critical',
      location: 'Panemangalore Old Bridge & Jakribettu Ward, Bantwal',
      latitude: 12.8912,
      longitude: 75.0345,
      people_affected: 420,
      reported_at: isoDaysOffset(0, -5).toISOString(),
      description: 'Continuous monsoon inflow has breached low-lying riverbanks near Panemangalore, inundating 85 homes and cutting off approach lanes.',
      assistance: 'Inflatable boat evacuation, drinking water cans, and dry ration kits required immediately.',
      target_status: 'in_progress',
      target_priority: 'critical',
      shelter_id: DEMO_SHELTERS[2].id,
      note: '[DEMO] Swiftwater team actively evacuating stranded families to Bantwal Taluk Stadium.',
    },
    {
      key: 'ullal-cyclone',
      id: demoUuid('incident:ullal-cyclone'),
      title: '[DEMO] Coastal Squall & Sea Erosion at Ullal Someshwara',
      category: 'severe_weather',
      severity: 'critical',
      location: 'Someshwara Seafront Road, Ullal, Dakshina Kannada',
      latitude: 12.8015,
      longitude: 74.8452,
      people_affected: 180,
      reported_at: isoDaysOffset(0, -4).toISOString(),
      description: 'High tide combined with 60 kmph squally winds damaged coastal retaining walls and flooded 32 fishermen cottages.',
      assistance: 'Coastal evacuation transport, tarpaulin sheets, and shelter admission at Ullal Polytechnic.',
      target_status: 'confirmed',
      target_priority: 'critical',
      shelter_id: DEMO_SHELTERS[0].id,
      note: '[DEMO] Verified by coastal patrol; preparing shelter intake and tarpaulin deployment.',
    },
    {
      key: 'baikampady-fire',
      id: demoUuid('incident:baikampady-fire'),
      title: '[DEMO] Timber & Packaging Warehouse Fire at Baikampady Industrial Area',
      category: 'fire',
      severity: 'high',
      location: 'Plot 42, Baikampady Industrial Estate, Mangaluru',
      latitude: 12.9538,
      longitude: 74.8124,
      people_affected: 35,
      reported_at: isoDaysOffset(0, -3).toISOString(),
      description: 'Short-circuit during power surge triggered a major warehouse fire emitting dense smoke near adjacent worker quarters.',
      assistance: 'Trauma first-aid kits, smoke-inhalation triage, and perimeter crowd control.',
      target_status: 'confirmed',
      target_priority: 'high',
      shelter_id: null,
      note: '[DEMO] Industrial fire brigade on scene; CDARM medical and safety perimeter confirmed.',
    },
    {
      key: 'mulki-medical',
      id: demoUuid('incident:mulki-medical'),
      title: '[DEMO] Acute Waterborne Illness Cluster in Mulki Colony',
      category: 'medical',
      severity: 'high',
      location: 'Karnad Low-Lying Colony, Mulki, Dakshina Kannada',
      latitude: 13.0914,
      longitude: 74.7932,
      people_affected: 48,
      reported_at: isoDaysOffset(0, -6).toISOString(),
      description: 'Well water contamination following flood runoff caused 48 residents to report acute dehydration and fever requiring urgent ORS and medical screening.',
      assistance: 'ORS & trauma kits, halogen purification tablets, and safe packaged drinking water.',
      target_status: 'under_review',
      target_priority: 'high',
      shelter_id: null,
      note: '[DEMO] District health officer alerted; verifying clinic capacity.',
    },
    {
      key: 'shiradi-landslide',
      id: demoUuid('incident:shiradi-landslide'),
      title: '[DEMO] Monsoon Hillside Mudslide Blocking NH-75 Approach',
      category: 'landslide',
      severity: 'high',
      location: 'NH-75 near Uppinangady–Nelyady Approach, Dakshina Kannada',
      latitude: 12.8382,
      longitude: 75.2528,
      people_affected: 22,
      reported_at: isoDaysOffset(0, -2).toISOString(),
      description: 'Slope saturation caused earth and boulders to slide onto two lanes of NH-75, stranding 14 vehicles and disrupting relief convoy movement.',
      assistance: 'Earth-moving clearance alert, emergency lighting, and commuter shelter support.',
      target_status: 'under_review',
      target_priority: 'high',
      shelter_id: null,
      note: '[DEMO] Assessing slope stability before dispatching field teams.',
    },
    {
      key: 'hampankatta-collapse',
      id: demoUuid('incident:hampankatta-collapse'),
      title: '[DEMO] Partial Roof Collapse at Old Market Godown',
      category: 'building_collapse',
      severity: 'medium',
      location: 'Central Market Lane, Hampankatta, Mangaluru',
      latitude: 12.8698,
      longitude: 74.843,
      people_affected: 6,
      reported_at: isoDaysOffset(0, -1).toISOString(),
      description: 'Heavy rain soaked an aging tiled warehouse roof causing partial collapse; six workers evacuated with minor bruises.',
      assistance: 'Structural safety cordoning and first-aid check.',
      target_status: 'submitted',
      target_priority: 'medium',
      shelter_id: null,
      note: '',
    },
    {
      key: 'pumpwell-resolved',
      id: demoUuid('incident:pumpwell-resolved'),
      title: '[DEMO] Pumpwell Underpass Flash Waterlogging Cleared',
      category: 'flood',
      severity: 'medium',
      location: 'Pumpwell Circle Underpass, NH-66, Mangaluru',
      latitude: 12.8685,
      longitude: 74.8689,
      people_affected: 65,
      reported_at: isoDaysOffset(-1, -6).toISOString(),
      description: 'Stormwater drains choked by debris flooded the underpass; dewatering pumps and rescue escort cleared all stranded commuters.',
      assistance: 'Drain clearance and traffic diversion completed.',
      target_status: 'resolved',
      target_priority: 'medium',
      shelter_id: DEMO_SHELTERS[1].id,
      note: '[DEMO] Drainage restored and water receded below safe level.',
      completedByTeam: true,
    },
    {
      key: 'surathkal-closed',
      id: demoUuid('incident:surathkal-closed'),
      title: '[DEMO] Fallen Banyan Tree & Tanker Skid Cleared on Surathkal NH-66',
      category: 'road_accident',
      severity: 'low',
      location: 'NITK Toll Approach, Surathkal, Mangaluru',
      latitude: 13.0112,
      longitude: 74.7944,
      people_affected: 4,
      reported_at: isoDaysOffset(-2, -4).toISOString(),
      description: 'Gusty wind uprooted a roadside tree blocking southbound lanes and causing a minor tanker skid with no hazardous leak.',
      assistance: 'Tree cutting and commuter first aid completed.',
      target_status: 'closed',
      target_priority: 'low',
      shelter_id: null,
      note: '[DEMO] Road fully reopened and incident closed after inspection.',
      completedByVolunteer: true,
    },
  ];
}

export function demoHelpRequestsSpec() {
  return [
    {
      key: 'bantwal-evac',
      idempotency_key: demoUuid('help:bantwal-evac'),
      requester_name: '[DEMO] Ramesh Nayak',
      phone: '+91 98451 22001',
      precise_location: '[DEMO] House 14, Riverbank Road, Panemangalore, Bantwal',
      latitude: '12.8895',
      longitude: '75.0312',
      request_type: 'evacuation',
      urgency: 'critical',
      people_affected: '4',
      description: '[DEMO] Floodwater has entered ground floor up to 4 feet; two elderly parents need boat evacuation.',
      injury_information: 'Mild hypothermia risk for 78-year-old resident.',
      special_assistance: 'Wheelchair mobility support needed after landing.',
      target_stage: 'verified',
      target_priority: 'critical',
      shelter_id: DEMO_SHELTERS[2].id,
    },
    {
      key: 'ullal-medical',
      idempotency_key: demoUuid('help:ullal-medical'),
      requester_name: '[DEMO] Fatima Beebi',
      phone: '+91 98451 22002',
      precise_location: '[DEMO] Kotepura Coastal Colony, Lane 3, Ullal',
      latitude: '12.811',
      longitude: '74.8485',
      request_type: 'medical',
      urgency: 'critical',
      people_affected: '2',
      description: '[DEMO] Road cut off by coastal surge; patient requires urgent insulin & dialysis transport.',
      injury_information: 'Chronic kidney patient missing scheduled session.',
      special_assistance: 'Cold-chain insulin kit and medical escort.',
      target_stage: 'verified',
      target_priority: 'critical',
      shelter_id: DEMO_SHELTERS[0].id,
      assignVolunteer: true,
    },
    {
      key: 'panambur-water',
      idempotency_key: demoUuid('help:panambur-water'),
      requester_name: '[DEMO] Suresh Poojary',
      phone: '+91 98451 22003',
      precise_location: '[DEMO] Mogaveera Colony, Panambur Beach Road, Mangaluru',
      latitude: '12.942',
      longitude: '74.808',
      request_type: 'water',
      urgency: 'high',
      people_affected: '12',
      description: '[DEMO] Municipal water pipeline snapped during storm surge; 12 families need clean drinking water.',
      injury_information: 'None reported.',
      special_assistance: 'Infant formula safe water needed.',
      target_stage: 'received',
      target_priority: 'high',
      shelter_id: null,
    },
    {
      key: 'mulki-food',
      idempotency_key: demoUuid('help:mulki-food'),
      requester_name: '[DEMO] Lakshmi Devadiga',
      phone: '+91 98451 22004',
      precise_location: '[DEMO] Near Govt Primary School, Mulki Bus Stand',
      latitude: '13.0921',
      longitude: '74.7945',
      request_type: 'food',
      urgency: 'medium',
      people_affected: '6',
      description: '[DEMO] Six displaced residents sheltering near Mulki school gate require dry ration and meal kits.',
      injury_information: 'None.',
      special_assistance: 'Two children under age 5.',
      target_stage: 'received',
      target_priority: 'medium',
      shelter_id: null,
    },
    {
      key: 'oldport-missing',
      idempotency_key: demoUuid('help:oldport-missing'),
      requester_name: '[DEMO] Rajesh Kharvi',
      phone: '+91 98451 22005',
      precise_location: '[DEMO] Bunder Old Port Wharf Gate 2, Mangaluru',
      latitude: '12.8588',
      longitude: '74.8325',
      request_type: 'missing_person',
      urgency: 'high',
      people_affected: '1',
      description: '[DEMO] Small country fishing craft delayed since morning squall near Ullal estuary; family seeking coastal patrol check.',
      injury_information: 'Unknown.',
      special_assistance: 'Coordinate with Coastal Security Police.',
      target_stage: 'verified',
      target_priority: 'high',
      shelter_id: null,
    },
  ];
}

export function demoAlertsSpec() {
  return [
    {
      key: 'netravati-red',
      id: demoUuid('alert:netravati-red'),
      title: '[DEMO] Red Alert: Netravati River Flood & Dam Outflow Warning',
      description: 'Water levels at Bantwal gauge have crossed the danger mark due to heavy Western Ghats rainfall. Residents in Panemangalore, Jakribettu, and low-lying Mangaluru wards should relocate to designated relief shelters immediately.',
      category: 'flood',
      severity: 'critical',
      affected_location: 'Bantwal, Panemangalore & Netravati Riverbank Wards',
      latitude: 12.8912,
      longitude: 75.0345,
      issuing_authority: 'Dakshina Kannada District Emergency Operations Center [DEMO]',
      status: 'published',
      expires_at: isoDaysOffset(2).toISOString(),
      radius_m: 6000,
    },
    {
      key: 'coastal-orange',
      id: demoUuid('alert:coastal-orange'),
      title: '[DEMO] Orange Alert: Cyclonic Squall & High Wave Coastal Advisory',
      description: 'Squally winds up to 65 kmph and rough sea conditions expected along Ullal, Someshwara, Panambur, and Surathkal coast. Fishing boats must remain berthed; avoid coastal promenades.',
      category: 'severe_weather',
      severity: 'high',
      affected_location: 'Ullal, Someshwara, Panambur & Surathkal Coastline',
      latitude: 12.825,
      longitude: 74.839,
      issuing_authority: 'IMD / INCOIS Coastal Advisory Desk [DEMO]',
      status: 'published',
      expires_at: isoDaysOffset(1, 12).toISOString(),
      radius_m: 8000,
      acknowledgeByResponders: true,
    },
    {
      key: 'school-draft',
      id: demoUuid('alert:school-draft'),
      title: '[DEMO] Draft: Precautionary Taluk School Holiday Notification',
      description: 'Draft advisory prepared by control room awaiting final DC concurrence for Bantwal and Belthangady schools tomorrow.',
      category: 'severe_weather',
      severity: 'moderate',
      affected_location: 'Bantwal & Belthangady Taluks',
      latitude: null,
      longitude: null,
      issuing_authority: 'District Education & Disaster Cell [DEMO]',
      status: 'draft',
      expires_at: isoDaysOffset(1).toISOString(),
      radius_m: 0,
    },
    {
      key: 'rain-closed',
      id: demoUuid('alert:rain-closed'),
      title: '[DEMO] Closed: Earlier Surathkal Traffic & Tree-Fall Advisory',
      description: 'NH-66 Surathkal carriageway has been cleared and normal vehicular traffic has resumed.',
      category: 'road_accident',
      severity: 'low',
      affected_location: 'Surathkal NH-66 Corridor',
      latitude: 13.0112,
      longitude: 74.7944,
      issuing_authority: 'Mangaluru Traffic & Disaster Desk [DEMO]',
      status: 'closed',
      expires_at: isoDaysOffset(1).toISOString(),
      radius_m: 0,
    },
  ];
}

const INCIDENT_SEQUENCE = ['submitted', 'under_review', 'confirmed', 'assigned', 'in_progress', 'resolved', 'closed'];
const HELP_SEQUENCE = ['received', 'verified', 'team_assigned', 'on_the_way', 'provided'];

/**
 * Shared repeatable seed orchestrator.
 * `api` abstracts HTTP (live Supabase REST/RPC/Edge) vs local PGlite test harness
 * so the exact same seed logic and order are validated end-to-end.
 */
export async function runDemoSeed(api, options) {
  const { extraUsers = false, log = console.log } = options;
  const stats = {
    usersRegistered: 0,
    usersReused: 0,
    applicationsReviewed: 0,
    sheltersUpdated: 0,
    resourcesSaved: 0,
    incidentsSubmitted: 0,
    helpRequestsSubmitted: 0,
    assignmentsCreated: 0,
    alertsSaved: 0,
    externalAlertsReviewed: 0,
    mapLocationsSaved: 0,
    conversationsCreated: 0,
    messagesSent: 0,
  };

  // 1. Verify Coordinator access to isolated [DEMO] community
  const coordSession = await api.signInCoordinator();
  const memberships = await api.getMemberships(coordSession);
  const coordMembership = memberships.find(
    (m) =>
      m.organization_id === DEMO_ORG_ID &&
      m.community_id === DEMO_COMM_ID &&
      m.role === 'coordinator' &&
      m.verified_at &&
      m.account_status === 'active',
  );
  if (!coordMembership) {
    throw new Error(
      `Coordinator does not have an active verified membership in [DEMO] Dakshina Kannada District (${DEMO_COMM_ID}). Run supabase/demo/01_demo_prerequisites.sql in Supabase SQL Editor first.`,
    );
  }
  log(`Verified Coordinator access for ${coordSession.email} on ${DEMO_COMM_ID}`);

  // 2. Demo responders: sign in if already registered, else register via register-application Edge Function
  const userSpecs = demoUsers(extraUsers);
  const sessions = {};
  for (const spec of userSpecs) {
    const existing = await api.trySignInDemoUser(spec);
    if (existing) {
      sessions[spec.key] = existing;
      stats.usersReused += 1;
      log(`Reusing existing demo account: ${spec.email} (${spec.requested_role})`);
    } else {
      await api.registerDemoUser(spec);
      const signedIn = await api.trySignInDemoUser(spec);
      if (!signedIn) {
        throw new Error(`Registered ${spec.email} but could not sign in immediately.`);
      }
      sessions[spec.key] = signedIn;
      stats.usersRegistered += 1;
      log(`Registered demo account via register-application: ${spec.email} (${spec.requested_role})`);
    }
  }

  // 3. Coordinator reviews & approves/updates demo applications via review_account_application
  const apps = await api.listCoordinatorApplications(coordSession, DEMO_COMM_ID);
  for (const spec of userSpecs) {
    const userId = sessions[spec.key].userId;
    const app = apps.find((a) => a.applicant_id === userId && a.requested_role === spec.requested_role);
    if (!app) {
      throw new Error(`Missing verification_applications row for ${spec.email}`);
    }
    if (app.status !== spec.decision && app.status !== 'approved' && app.status !== 'rejected') {
      await api.rpc(coordSession, 'review_account_application', {
        p_application: app.id,
        p_decision: spec.decision,
        p_note: spec.decision_note,
        p_assigned_responsibilities: spec.assigned_responsibilities ?? [],
      });
      stats.applicationsReviewed += 1;
      log(`Reviewed application for ${spec.contact_name} -> ${spec.decision}`);
    }
  }

  // 4. Update self-profiles (phone & emergency contact) for approved responders
  for (const spec of userSpecs.filter((u) => u.decision === 'approved' && u.emergency_contact_name)) {
    await api.updateOwnProfile(sessions[spec.key], {
      display_name: spec.contact_name,
      contact_phone: spec.phone,
      emergency_contact_name: spec.emergency_contact_name,
      emergency_contact_phone: spec.emergency_contact_phone,
    });
  }

  // 5. Approve rescue team & set responder profiles/availability
  let roster = await api.rpc(coordSession, 'responder_roster', { p_community: DEMO_COMM_ID });
  const rescueTeamName = '[DEMO] Netravati Swiftwater Rescue Unit';
  const rescueTeam = roster.teams.find((t) => t.name === rescueTeamName);
  if (!rescueTeam) {
    throw new Error(`Expected approved rescue team "${rescueTeamName}" not found in responder_roster.`);
  }
  if (rescueTeam.verification_status !== 'approved') {
    await api.rpc(coordSession, 'review_rescue_team', { p_team: rescueTeam.id, p_status: 'approved' });
  }
  await api.rpc(sessions.rescue1, 'save_responder_profile', {
    p_community: DEMO_COMM_ID,
    p_team: rescueTeam.id,
    p_skills: ['Swiftwater Rescue', 'Boat Evacuation', 'Flood Triage'],
    p_area: 'Bantwal, Panemangalore & Netravati Basin',
    p_availability: 'available',
  });
  await api.rpc(sessions.volunteer1, 'save_responder_profile', {
    p_community: DEMO_COMM_ID,
    p_team: null,
    p_skills: ['First Aid & CPR', 'Flood Relief', 'Community Outreach'],
    p_area: 'Mangaluru Urban, Ullal & Pumpwell',
    p_availability: 'available',
  });
  if (sessions.volunteer2) {
    await api.rpc(sessions.volunteer2, 'save_responder_profile', {
      p_community: DEMO_COMM_ID,
      p_team: null,
      p_skills: ['Evacuation Support', 'Shelter Logistics', 'Tulu/Kannada'],
      p_area: 'Bantwal & Baikampady',
      p_availability: 'available',
    });
  }

  // 6. Shelters: update via save_shelter RPC (idempotent optimistic check)
  const existingShelters = await api.rpc(coordSession, 'list_shelters', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_status: '',
  });
  for (const s of DEMO_SHELTERS) {
    const current = existingShelters.records.find((row) => row.id === s.id);
    if (!current) {
      throw new Error(`Prerequisite shelter ${s.name} (${s.id}) missing. Run 01_demo_prerequisites.sql first.`);
    }
    const alreadySynced =
      current.name === s.name &&
      current.occupancy === s.occupancy &&
      current.capacity === s.capacity &&
      current.status === s.status;
    if (!alreadySynced) {
      await api.rpc(coordSession, 'save_shelter', {
        p_id: s.id,
        p_expected: current.updated_at,
        p_data: {
          name: s.name,
          address: s.address,
          capacity: s.capacity,
          occupancy: s.occupancy,
          status: s.status,
          latitude: s.latitude,
          longitude: s.longitude,
          contact_person: s.contact_person,
          contact_phone: s.contact_phone,
          facilities: s.facilities,
          accessibility: s.accessibility,
        },
      });
      stats.sheltersUpdated += 1;
    }
  }

  // 7. Resources: save via save_resource RPC as resource_provider
  const existingInv = await api.rpc(sessions.provider1, 'list_inventory', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_category: '',
    p_status: '',
    p_sort: 'updated',
  });
  const resourceSpecs = demoResourcesSpec();
  for (const r of resourceSpecs) {
    const found = existingInv.records.find((row) => row.id === r.id);
    if (!found) {
      await api.rpc(sessions.provider1, 'save_resource', {
        p_id: r.id,
        p_community: DEMO_COMM_ID,
        p_expected: null,
        p_data: {
          name: r.name,
          category: r.category,
          total_quantity: r.total_quantity,
          unit: r.unit,
          location: r.location,
          expires_on: r.expires_on,
          availability: r.availability,
          low_stock_threshold: r.low_stock_threshold,
        },
      });
      stats.resourcesSaved += 1;
    }
  }

  // 8. Incidents: submit via submit_incident RPC (idempotent on UUID)
  const incidentSpecs = demoIncidentsSpec();
  for (const inc of incidentSpecs) {
    const reporter = inc.key === 'hampankatta-collapse' ? sessions.volunteer1 : coordSession;
    await api.rpc(reporter, 'submit_incident', {
      p_id: inc.id,
      p_community: DEMO_COMM_ID,
      p_documents: [],
      p_report: {
        title: inc.title,
        description: inc.description,
        category: inc.category,
        severity: inc.severity,
        location: inc.location,
        reported_at: inc.reported_at,
        latitude: inc.latitude,
        longitude: inc.longitude,
        people_affected: inc.people_affected,
        assistance: inc.assistance,
        contact: {
          name: reporter.email === coordSession.email ? 'District Control Room [DEMO]' : 'Arjun Hegde [DEMO]',
          phone: '+91 824 2220108',
          email: reporter.email,
        },
      },
    });
    stats.incidentsSubmitted += 1;
  }

  // 9. Citizen Public Help Requests via public-help Edge Function (skip if already in matrix)
  const matrixHelp = await api.rpc(coordSession, 'list_response_matrix', {
    p_community: DEMO_COMM_ID,
    p_page: 0,
    p_search: '',
    p_priority: '',
    p_status: '',
    p_kind: 'help',
  });
  const helpSpecs = demoHelpRequestsSpec();
  const helpIdsByKey = {};
  for (const h of helpSpecs) {
    const existing = matrixHelp.records.find((row) => row.location === h.precise_location);
    if (existing) {
      helpIdsByKey[h.key] = existing.id;
    } else {
      const receipt = await api.submitPublicHelp(h);
      stats.helpRequestsSubmitted += 1;
      const refreshed = await api.rpc(coordSession, 'list_response_matrix', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_search: receipt.reference,
        p_priority: '',
        p_status: '',
        p_kind: 'help',
      });
      const created = refreshed.records.find((row) => row.reference === receipt.reference);
      if (!created) {
        throw new Error(`Submitted public help ${receipt.reference} not visible in coordinator matrix.`);
      }
      helpIdsByKey[h.key] = created.id;
    }
  }

  // Helper to progress an incident step-by-step using manage_response
  async function advanceIncidentTo(incId, targetStatus, opts = {}) {
    const detail = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'incident', p_id: incId });
    let currentIdx = INCIDENT_SEQUENCE.indexOf(detail.status);
    const targetIdx = INCIDENT_SEQUENCE.indexOf(targetStatus);
    let latest = detail;
    while (currentIdx < targetIdx) {
      const nextStatus = INCIDENT_SEQUENCE[currentIdx + 1];
      const useTeam = ['assigned', 'in_progress'].includes(nextStatus) ? (opts.teamId ?? latest.team_id ?? null) : null;
      const useVols = ['assigned', 'in_progress'].includes(nextStatus) ? (opts.volunteerIds ?? latest.volunteer_ids ?? []) : [];
      await api.rpc(coordSession, 'manage_response', {
        p_kind: 'incident',
        p_id: incId,
        p_expected: latest.updated_at,
        p_status: nextStatus,
        p_priority: opts.priority ?? latest.priority,
        p_team: ['resolved', 'closed'].includes(nextStatus) ? latest.team_id : useTeam,
        p_volunteers: ['resolved', 'closed'].includes(nextStatus) ? latest.volunteer_ids : useVols,
        p_shelter: opts.shelterId ?? latest.shelter_id,
        p_note: opts.note ?? '',
        p_resource: null,
        p_quantity: 0,
      });
      latest = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'incident', p_id: incId });
      currentIdx = INCIDENT_SEQUENCE.indexOf(latest.status);
    }
  }

  // 10. Historical completed assignments FIRST (so responders become free again before active tasks!)
  const pumpwell = incidentSpecs.find((i) => i.key === 'pumpwell-resolved');
  const pumpwellDetail = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'incident', p_id: pumpwell.id });
  if (!['resolved', 'closed'].includes(pumpwellDetail.status)) {
    await advanceIncidentTo(pumpwell.id, 'in_progress', {
      priority: pumpwell.target_priority,
      teamId: rescueTeam.id,
      shelterId: pumpwell.shelter_id,
      note: '[DEMO] Drainage incident assigned to Swiftwater Unit.',
    });
    const activeTask = (
      await api.rpc(sessions.rescue1, 'list_assignments', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_filter: 'active',
        p_target: pumpwell.id,
      })
    ).records[0];
    if (activeTask) {
      let ver = activeTask.version;
      if (activeTask.status === 'offered') {
        ver = (await api.rpc(sessions.rescue1, 'update_assignment', { p_id: activeTask.id, p_version: ver, p_status: 'accepted', p_note: 'Unit en route to Pumpwell.' })).version;
      }
      if (ver === 2) {
        ver = (await api.rpc(sessions.rescue1, 'update_assignment', { p_id: activeTask.id, p_version: ver, p_status: 'in_progress', p_note: 'Clearing waterlogged lanes.' })).version;
      }
      await api.rpc(sessions.rescue1, 'update_assignment', { p_id: activeTask.id, p_version: ver, p_status: 'completed', p_note: '[DEMO] All commuters evacuated; water cleared.' });
      stats.assignmentsCreated += 1;
    }
    await advanceIncidentTo(pumpwell.id, 'resolved', {
      priority: pumpwell.target_priority,
      shelterId: pumpwell.shelter_id,
      note: pumpwell.note,
    });
  }

  const surathkal = incidentSpecs.find((i) => i.key === 'surathkal-closed');
  const surathkalDetail = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'incident', p_id: surathkal.id });
  if (surathkalDetail.status !== 'closed') {
    await advanceIncidentTo(surathkal.id, 'in_progress', {
      priority: surathkal.target_priority,
      volunteerIds: [sessions.volunteer1.userId],
      note: '[DEMO] Volunteer assigned for highway commuter assistance.',
    });
    const activeVolTask = (
      await api.rpc(sessions.volunteer1, 'list_assignments', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_filter: 'active',
        p_target: surathkal.id,
      })
    ).records[0];
    if (activeVolTask) {
      let ver = activeVolTask.version;
      if (activeVolTask.status === 'offered') {
        ver = (await api.rpc(sessions.volunteer1, 'update_assignment', { p_id: activeVolTask.id, p_version: ver, p_status: 'accepted', p_note: 'Proceeding to Surathkal.' })).version;
      }
      if (ver === 2) {
        ver = (await api.rpc(sessions.volunteer1, 'update_assignment', { p_id: activeVolTask.id, p_version: ver, p_status: 'in_progress', p_note: 'Coordinating traffic flow.' })).version;
      }
      await api.rpc(sessions.volunteer1, 'update_assignment', { p_id: activeVolTask.id, p_version: ver, p_status: 'completed', p_note: '[DEMO] Carriageway reopened safely.' });
      stats.assignmentsCreated += 1;
    }
    await advanceIncidentTo(surathkal.id, 'closed', { priority: surathkal.target_priority, note: surathkal.note });
  }

  // 11. Progress remaining incidents and assign active rescue team task to Bantwal flood
  for (const inc of incidentSpecs.filter((i) => !i.completedByTeam && !i.completedByVolunteer)) {
    if (inc.key === 'bantwal-flood') {
      await advanceIncidentTo(inc.id, 'in_progress', {
        priority: inc.target_priority,
        teamId: rescueTeam.id,
        shelterId: inc.shelter_id,
        note: inc.note,
      });
      // Advance rescue team assignment from offered -> accepted -> in_progress
      const activeList = await api.rpc(sessions.rescue1, 'list_assignments', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_filter: 'active',
        p_target: inc.id,
      });
      const task = activeList.records[0];
      if (task && task.status === 'offered') {
        const u = await api.rpc(sessions.rescue1, 'update_assignment', { p_id: task.id, p_version: task.version, p_status: 'accepted', p_note: '[DEMO] Swiftwater team launched two dinghies at Panemangalore.' });
        await api.rpc(sessions.rescue1, 'update_assignment', { p_id: task.id, p_version: u.version, p_status: 'in_progress', p_note: '[DEMO] Evacuating riverside families to Bantwal shelter.' });
      }
    } else {
      await advanceIncidentTo(inc.id, inc.target_status, {
        priority: inc.target_priority,
        shelterId: inc.shelter_id,
        note: inc.note,
      });
    }
  }

  // 12. Progress help requests & offer active volunteer assignment on Ullal medical request
  for (const h of helpSpecs) {
    const hId = helpIdsByKey[h.key];
    const detail = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'help', p_id: hId });
    let idx = HELP_SEQUENCE.indexOf(detail.status);
    const targetIdx = HELP_SEQUENCE.indexOf(h.target_stage);
    let latest = detail;
    while (idx < targetIdx) {
      const next = HELP_SEQUENCE[idx + 1];
      await api.rpc(coordSession, 'manage_response', {
        p_kind: 'help',
        p_id: hId,
        p_expected: latest.updated_at,
        p_status: next,
        p_priority: h.target_priority,
        p_team: null,
        p_volunteers: [],
        p_shelter: h.shelter_id,
        p_note: `[DEMO] Triaged ${h.request_type} request.`,
        p_resource: null,
        p_quantity: 0,
      });
      latest = await api.rpc(coordSession, 'get_response_detail', { p_kind: 'help', p_id: hId });
      idx = HELP_SEQUENCE.indexOf(latest.status);
    }
    if (h.assignVolunteer) {
      const existingAssignments = await api.rpc(coordSession, 'list_assignments', {
        p_community: DEMO_COMM_ID,
        p_page: 0,
        p_filter: 'active',
        p_target: hId,
      });
      if (existingAssignments.records.length === 0) {
        await api.rpc(coordSession, 'create_assignment', {
          p_id: demoUuid('assignment:ullal-vol-offer'),
          p_kind: 'help',
          p_target: hId,
          p_team: null,
          p_volunteer: sessions.volunteer1.userId,
          p_priority: 'critical',
          p_instructions: '[DEMO] Deliver cold-chain insulin kit and coordinate ambulance link at Kotepura Lane 3, Ullal.',
        });
        stats.assignmentsCreated += 1;
      }
    }
  }

  // 13. Allocate & partially fulfil relief resources across incidents, help requests & shelters
  const allocationSpecs = [
    { resourceId: demoUuid('resource:water-cans'), kind: 'incident', targetId: demoUuid('incident:bantwal-flood'), quantity: 80, fulfil: 50 },
    { resourceId: demoUuid('resource:ration-kits'), kind: 'incident', targetId: demoUuid('incident:bantwal-flood'), quantity: 60, fulfil: 40 },
    { resourceId: demoUuid('resource:rescue-boats'), kind: 'incident', targetId: demoUuid('incident:bantwal-flood'), quantity: 6, fulfil: 6 },
    { resourceId: demoUuid('resource:trauma-kits'), kind: 'incident', targetId: demoUuid('incident:baikampady-fire'), quantity: 10, fulfil: 0 },
    { resourceId: demoUuid('resource:water-cans'), kind: 'help', targetId: helpIdsByKey['panambur-water'], quantity: 25, fulfil: 0 },
    { resourceId: demoUuid('resource:tarpaulins'), kind: 'shelter', targetId: DEMO_SHELTERS[0].id, quantity: 40, fulfil: 25 },
    { resourceId: demoUuid('resource:blankets'), kind: 'shelter', targetId: DEMO_SHELTERS[2].id, quantity: 60, fulfil: 45 },
  ];
  for (const alloc of allocationSpecs) {
    const detail = await api.rpc(sessions.provider1, 'inventory_detail', { p_id: alloc.resourceId, p_page: 0 });
    let existing = detail.allocations.find((a) => a.kind === alloc.kind && a.target_id === alloc.targetId);
    if (!existing) {
      await api.rpc(coordSession, 'allocate_resource', {
        p_resource: alloc.resourceId,
        p_kind: alloc.kind,
        p_target: alloc.targetId,
        p_quantity: alloc.quantity,
        p_expected: null,
      });
      const refreshed = await api.rpc(sessions.provider1, 'inventory_detail', { p_id: alloc.resourceId, p_page: 0 });
      existing = refreshed.allocations.find((a) => a.kind === alloc.kind && a.target_id === alloc.targetId);
    }
    if (existing && alloc.fulfil > existing.fulfilled_quantity) {
      await api.rpc(sessions.provider1, 'fulfil_allocation', {
        p_id: existing.id,
        p_expected: existing.updated_at,
        p_fulfilled: alloc.fulfil,
      });
    }
  }

  // 14. Emergency Alerts & Map Zone Radii & Acknowledgements
  const alertList = await api.rpc(coordSession, 'list_emergency_alerts', {
    p_community: DEMO_COMM_ID,
    p_page: 1,
    p_search: '',
    p_severity: '',
    p_category: '',
    p_status: '',
    p_location: '',
    p_id: null,
  });
  for (const al of demoAlertsSpec()) {
    const existing = alertList.records.find((row) => row.id === al.id);
    if (!existing) {
      const initialStatus = al.status === 'closed' ? 'published' : al.status;
      const saved = await api.rpc(coordSession, 'save_emergency_alert', {
        p_id: al.id,
        p_community: DEMO_COMM_ID,
        p_version: null,
        p_data: {
          title: al.title,
          description: al.description,
          category: al.category,
          severity: al.severity,
          affected_location: al.affected_location,
          latitude: al.latitude,
          longitude: al.longitude,
          issuing_authority: al.issuing_authority,
          status: initialStatus,
          expires_at: al.expires_at,
        },
      });
      stats.alertsSaved += 1;
      if (al.status === 'closed') {
        await api.rpc(coordSession, 'save_emergency_alert', {
          p_id: al.id,
          p_community: DEMO_COMM_ID,
          p_version: saved.version,
          p_data: {
            title: al.title,
            description: al.description,
            category: al.category,
            severity: al.severity,
            affected_location: al.affected_location,
            latitude: al.latitude,
            longitude: al.longitude,
            issuing_authority: al.issuing_authority,
            status: 'closed',
            expires_at: al.expires_at,
          },
        });
      }
    }
  }

  // Set map positions for rescue team, shared resource depots, and published alert circular zones
  const targets = await api.rpc(coordSession, 'map_location_targets', { p_community: DEMO_COMM_ID });
  const teamTarget = targets.find((t) => t.kind === 'team' && t.id === rescueTeam.id);
  if (teamTarget && teamTarget.latitude === null) {
    await api.rpc(coordSession, 'save_map_location', {
      p_kind: 'team',
      p_id: teamTarget.id,
      p_expected: teamTarget.expected,
      p_lat: 12.8902,
      p_lng: 75.0285,
      p_shared: false,
      p_radius_m: 0,
    });
    stats.mapLocationsSaved += 1;
  }
  const depotPositions = [
    { id: demoUuid('resource:water-cans'), lat: 12.8639, lng: 74.8358 },
    { id: demoUuid('resource:ration-kits'), lat: 12.8998, lng: 74.8495 },
    { id: demoUuid('resource:rescue-boats'), lat: 12.9445, lng: 74.8091 },
  ];
  for (const dp of depotPositions) {
    const t = targets.find((row) => row.kind === 'resource' && row.id === dp.id);
    if (t && t.latitude === null) {
      await api.rpc(coordSession, 'save_map_location', {
        p_kind: 'resource',
        p_id: t.id,
        p_expected: t.expected,
        p_lat: dp.lat,
        p_lng: dp.lng,
        p_shared: true,
        p_radius_m: 0,
      });
      stats.mapLocationsSaved += 1;
    }
  }
  for (const al of demoAlertsSpec().filter((a) => a.status === 'published' && a.radius_m > 0)) {
    const t = targets.find((row) => row.kind === 'zone' && row.id === al.id);
    if (t && t.radius_m === 0) {
      await api.rpc(coordSession, 'save_map_location', {
        p_kind: 'zone',
        p_id: t.id,
        p_expected: t.expected,
        p_lat: al.latitude,
        p_lng: al.longitude,
        p_shared: false,
        p_radius_m: al.radius_m,
      });
      stats.mapLocationsSaved += 1;
    }
  }

  // Acknowledge the coastal orange alert from volunteer & rescue team (leaving red alert unacknowledged)
  const latestAlerts = await api.rpc(sessions.volunteer1, 'list_emergency_alerts', {
    p_community: DEMO_COMM_ID,
    p_page: 1,
    p_search: '',
    p_severity: '',
    p_category: '',
    p_status: '',
    p_location: '',
    p_id: DEMO_EXTERNAL_ALERTS.coastalWave ? demoUuid('alert:coastal-orange') : null,
  });
  const coastalAlert = latestAlerts.records[0];
  if (coastalAlert && coastalAlert.effective_status === 'published') {
    if (!coastalAlert.acknowledged) {
      await api.rpc(sessions.volunteer1, 'acknowledge_alert', { p_id: coastalAlert.id, p_version: coastalAlert.version });
    }
    await api.rpc(sessions.rescue1, 'acknowledge_alert', { p_id: coastalAlert.id, p_version: coastalAlert.version });
  }

  // 15. External Alerts (NDMA SACHET): approve #1 -> creates linked incident, mark #3 duplicate, leave #2 pending
  const extAlerts = await api.listExternalAlerts(coordSession, DEMO_COMM_ID);
  const ext1 = extAlerts.find((e) => e.id === DEMO_EXTERNAL_ALERTS.floodWarning);
  if (ext1 && ext1.verification_status === 'pending') {
    await api.rpc(coordSession, 'review_external_alert', {
      p_alert: ext1.id,
      p_decision: 'approved',
      p_reason: '',
    });
    stats.externalAlertsReviewed += 1;
  }
  const ext3 = extAlerts.find((e) => e.id === DEMO_EXTERNAL_ALERTS.ghatThunder);
  if (ext3 && ext3.verification_status === 'pending') {
    await api.rpc(coordSession, 'review_external_alert', {
      p_alert: ext3.id,
      p_decision: 'duplicate',
      p_reason: '[DEMO] Covered under existing district monsoon alert bulletin.',
    });
    stats.externalAlertsReviewed += 1;
  }

  // 16. Persistent Conversations & Messages
  const groupConvId = demoUuid('conv:monsoon-ops-room');
  await api.rpc(coordSession, 'create_conversation', {
    p_id: groupConvId,
    p_community: DEMO_COMM_ID,
    p_kind: 'group',
    p_title: '[DEMO] Dakshina Kannada Monsoon Ops Room',
    p_members: [
      sessions.rescue1.userId,
      sessions.volunteer1.userId,
      sessions.shelter1.userId,
      sessions.provider1.userId,
    ],
  });
  stats.conversationsCreated += 1;

  const groupMsgs = [
    { id: demoUuid('msg:ops:1'), sender: coordSession, body: '[DEMO] Monsoon Ops Room active. Netravati river gauge at Bantwal is above warning level; prioritize Panemangalore evacuation.' },
    { id: demoUuid('msg:ops:2'), sender: sessions.rescue1, body: '[DEMO] Netravati Swiftwater Unit has two inflatable boats in the water near Panemangalore bridge. Moving 14 residents to Bantwal Stadium shelter.' },
    { id: demoUuid('msg:ops:3'), sender: sessions.shelter1, body: '[DEMO] Ullal Govt Polytechnic camp currently at 54/120 occupancy. Drinking water and hot meals ready for incoming families.' },
    { id: demoUuid('msg:ops:4'), sender: sessions.provider1, body: '[DEMO] Sahyadri Relief Depot dispatched 80 water cans and 60 ration kits toward Bantwal; ORS kits are running below threshold.' },
  ];
  for (const m of groupMsgs) {
    await api.rpc(m.sender, 'send_conversation_message', {
      p_id: m.id,
      p_conversation: groupConvId,
      p_body: m.body,
    });
    stats.messagesSent += 1;
  }
  const groupHistory = await api.rpc(coordSession, 'conversation_history', { p_conversation: groupConvId, p_before: null });
  if (groupHistory.records.length >= 2) {
    await api.rpc(sessions.volunteer1, 'read_conversation', {
      p_conversation: groupConvId,
      p_through: Number(groupHistory.records[1].sequence),
    });
  }

  const dmConvId = await api.rpc(coordSession, 'create_conversation', {
    p_id: demoUuid('conv:coord-vol1-dm'),
    p_community: DEMO_COMM_ID,
    p_kind: 'direct',
    p_title: '[DEMO] Ullal Medical Triage Direct',
    p_members: [sessions.volunteer1.userId],
  });
  await api.rpc(coordSession, 'send_conversation_message', {
    p_id: demoUuid('msg:dm:1'),
    p_conversation: dmConvId,
    p_body: '[DEMO] Arjun, please check the offered Ullal insulin delivery assignment and confirm ETA once en route.',
  });
  await api.rpc(sessions.volunteer1, 'send_conversation_message', {
    p_id: demoUuid('msg:dm:2'),
    p_conversation: dmConvId,
    p_body: '[DEMO] Received. Confirming cold-pack availability at Wenlock store before accepting.',
  });
  stats.messagesSent += 2;

  return {
    stats,
    sessions,
    helpIdsByKey,
    rescueTeamId: rescueTeam.id,
  };
}
