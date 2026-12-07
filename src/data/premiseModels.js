/**
 * Friendly Business Themes, 6 Premise Models, One-Tap Scenes, Actuators, Rules & What-If Scenarios
 * Combines the best UX patterns from Apple Home, Home Assistant Mushroom/Bubble, Nest, Aqara, SmartThings & Savant.
 */

export const THEMES = [
  { id: 'dark-neon', label: 'Midnight Liquid Glass', icon: '🌙', group: 'Core' },
  { id: 'light-crisp', label: 'Daylight Frost Glass', icon: '☀️', group: 'Core' },
  { id: 'home', label: 'Warm Sanctuary (Home)', icon: '🏡', group: 'Business' },
  { id: 'telecom', label: 'Signal Pulse (Telecom)', icon: '📡', group: 'Business' },
  { id: 'hospital', label: 'Clinical Frost (Hospital)', icon: '🏥', group: 'Business' },
  { id: 'industrial', label: 'Safety Amber (Factory)', icon: '🏭', group: 'Business' },
  { id: 'greenhouse', label: 'Botanical Glass (Agriculture)', icon: '🌾', group: 'Business' },
  { id: 'transportation', label: 'Transit Sky (Transportation)', icon: '🚆', group: 'Business' },
  { id: 'mining', label: 'Earth Ochre (Mining)', icon: '⛏️', group: 'Business' },
  { id: 'datacenter', label: 'Matrix Vault (Datacenter)', icon: '🏢', group: 'Business' }
];

export const PREMISE_MODELS = {
  home: {
    id: 'home',
    name: 'Smart Residential Home',
    shortName: 'Residential Home',
    icon: '🏡',
    svgIcon: 'home',
    recommendedTheme: 'home',
    tagline: 'Cozy residential climate, kitchen gas interlock, perimeter security & grid energy telemetry.',
    scenes: [
      { id: 'morning', label: 'Good Morning', icon: 'sun', tint: 'amber', desc: 'Open window, disarm siren, eco AC', actuators: { smartWindow: true, inverterAc: true, floodlights: false, nightGuard: false, alarmSiren: false }, targetTemp: 23.5 },
      { id: 'movie', label: 'Movie Night', icon: 'sparkle', tint: 'violet', desc: 'Dim floodlights, cool 21.5°C, lock entrance', actuators: { floodlights: false, inverterAc: true, maglock: true, smartWindow: false }, targetTemp: 21.5 },
      { id: 'night', label: 'Good Night', icon: 'moon', tint: 'indigo', desc: 'Arm Night Guard, lock doors, close window', actuators: { nightGuard: true, maglock: true, smartWindow: false, floodlights: true }, targetTemp: 22.0 },
      { id: 'away', label: 'Away Guard', icon: 'shield', tint: 'cyan', desc: 'Full perimeter armed, AC eco standby', actuators: { nightGuard: true, maglock: true, inverterAc: false, floodlights: false }, targetTemp: 26.0 },
      { id: 'eco', label: 'Eco Breeze', icon: 'leaf', tint: 'emerald', desc: 'Natural airflow + low grid draw', actuators: { smartWindow: true, exhaustFan: true, inverterAc: false }, targetTemp: 25.0 }
    ],
    zones: [
      { id: 'living', name: 'Living Haven', icon: 'home', tint: 'amber', clearance: 'General', sensors: ['dht22', 'rcwl0516', 'bh1750'], actuators: ['inverterAc', 'smartWindow'] },
      { id: 'kitchen', name: 'Kitchen & Gas Bay', icon: 'flame', tint: 'rose', clearance: 'Safety', sensors: ['mq2', 'flame_ir', 'solenoid_valve_12v'], actuators: ['exhaustFan', 'gasValve'] },
      { id: 'entrance', name: 'Front Entrance', icon: 'lock', tint: 'cyan', clearance: 'Security', sensors: ['hcsr04', 'hcsr501', 'reed_switch'], actuators: ['maglock', 'floodlights', 'alarmSiren'] },
      { id: 'power', name: 'Utility & Energy', icon: 'zap', tint: 'emerald', clearance: 'Grid', sensors: ['zmpt101b', 'acs712_20', 'relay_1ch'], actuators: ['mainsBreaker', 'sumpPump'] }
    ]
  },
  telecom: {
    id: 'telecom',
    name: 'Telecom Site & Perimeter Fence',
    shortName: 'Telecom Site',
    icon: '📡',
    svgIcon: 'sensors',
    recommendedTheme: 'telecom',
    tagline: 'Cellular base station, microwave tower, 48V battery bank & physical perimeter radar.',
    scenes: [
      { id: 'normal_ops', label: 'Normal Ops', icon: 'activity', tint: 'cyan', desc: 'CRAC cooling active, perimeter armed', actuators: { inverterAc: true, nightGuard: true, mainsBreaker: true, floodlights: false }, targetTemp: 21.0 },
      { id: 'maintenance', label: 'Tech Access', icon: 'lock', tint: 'amber', desc: 'Unlock gate, disarm siren, floodlights ON', actuators: { maglock: false, nightGuard: false, floodlights: true, alarmSiren: false }, targetTemp: 23.0 },
      { id: 'lockdown', label: 'Perimeter Lock', icon: 'shield', tint: 'rose', desc: 'Full fence guard, floodlights & maglock ON', actuators: { nightGuard: true, maglock: true, floodlights: true }, targetTemp: 20.5 },
      { id: 'battery_save', label: 'Battery Saver', icon: 'leaf', tint: 'emerald', desc: 'Shed non-critical loads on UPS', actuators: { floodlights: false, exhaustFan: true, inverterAc: false }, targetTemp: 25.0 }
    ],
    zones: [
      { id: 'perimeter', name: 'Perimeter Fence', icon: 'shield', tint: 'cyan', clearance: 'Restricted', sensors: ['rcwl0516', 'hcsr501', 'reed_switch'], actuators: ['floodlights', 'alarmSiren', 'maglock'] },
      { id: 'shelter', name: 'BTS Shelter', icon: 'cpu', tint: 'indigo', clearance: 'Restricted', sensors: ['dht22', 'mq2', 'bme280'], actuators: ['inverterAc', 'exhaustFan'] },
      { id: 'battery', name: '48V Battery Bank', icon: 'zap', tint: 'emerald', clearance: 'Power', sensors: ['zmpt101b', 'acs712_20', 'mq8_h2'], actuators: ['mainsBreaker', 'exhaustFan'] },
      { id: 'tower', name: 'Tower & Genset', icon: 'sensors', tint: 'amber', clearance: 'Safety', sensors: ['hcsr04', 'ds18b20', 'relay_1ch'], actuators: ['sumpPump', 'floodlights'] }
    ]
  },
  hospital: {
    id: 'hospital',
    name: 'Hospital & Medical Campus',
    shortName: 'Medical Campus',
    icon: '🏥',
    svgIcon: 'activity',
    recommendedTheme: 'hospital',
    tagline: 'Patient ICU vitals, vaccine cryo-vault cold chain, sterile OR airflow & O2 manifolds.',
    scenes: [
      { id: 'clinical', label: 'Clinical Calm', icon: 'activity', tint: 'emerald', desc: '21.5°C sterile HVAC, quiet alerts', actuators: { inverterAc: true, alarmSiren: false, maglock: true, mainsBreaker: true }, targetTemp: 21.5 },
      { id: 'sterile_purge', label: 'Air Purge', icon: 'wind', tint: 'cyan', desc: 'Max laminar exhaust + sealed doors', actuators: { exhaustFan: true, smartWindow: false, maglock: true }, targetTemp: 20.0 },
      { id: 'cryo_lock', label: 'Cryo Vault Lock', icon: 'snowflake', tint: 'indigo', desc: 'Lock cold-chain doors & arm tamper', actuators: { maglock: true, nightGuard: true, inverterAc: true }, targetTemp: 19.5 },
      { id: 'code_alert', label: 'Emergency Alert', icon: 'bell', tint: 'rose', desc: 'Engage corridor lights & alert log', actuators: { floodlights: true, exhaustFan: true }, targetTemp: 21.0 }
    ],
    zones: [
      { id: 'icu', name: 'Intensive Care (ICU)', icon: 'activity', tint: 'emerald', clearance: 'Sterile', sensors: ['dht22', 'max30102', 'bh1750'], actuators: ['inverterAc', 'smartWindow'] },
      { id: 'cryo', name: 'Vaccine Cryo-Vault', icon: 'snowflake', tint: 'cyan', clearance: 'Restricted', sensors: ['ds18b20', 'reed_switch', 'relay_1ch'], actuators: ['maglock', 'alarmSiren'] },
      { id: 'theater', name: 'Operating Theater', icon: 'shield', tint: 'indigo', clearance: 'Sterile', sensors: ['bme280', 'mq2', 'hcsr501'], actuators: ['exhaustFan', 'inverterAc'] },
      { id: 'oxygen', name: 'O2 & Backup Grid', icon: 'zap', tint: 'amber', clearance: 'Safety', sensors: ['zmpt101b', 'acs712_20', 'hcsr04'], actuators: ['gasValve', 'mainsBreaker'] }
    ]
  },
  industrial: {
    id: 'industrial',
    name: 'Industrial Chemical & Factory',
    shortName: 'Industrial Factory',
    icon: '🏭',
    svgIcon: 'flame',
    recommendedTheme: 'industrial',
    tagline: 'Chemical synthesis vapor monitoring, steam boiler pressure, conveyor safety & hazmat interlocks.',
    scenes: [
      { id: 'shift_run', label: 'Shift Active', icon: 'zap', tint: 'amber', desc: 'Mains live, gas valve open, ventilation ready', actuators: { mainsBreaker: true, gasValve: true, exhaustFan: true, alarmSiren: false }, targetTemp: 24.0 },
      { id: 'hazmat_purge', label: 'Hazmat Purge', icon: 'wind', tint: 'rose', desc: 'Shut gas valve, max exhaust, open louvers', actuators: { gasValve: false, exhaustFan: true, smartWindow: true }, targetTemp: 22.0 },
      { id: 'night_secure', label: 'Plant Lockdown', icon: 'lock', tint: 'indigo', desc: 'Secure bays, perimeter floodlights & guard', actuators: { nightGuard: true, maglock: true, floodlights: true }, targetTemp: 25.0 }
    ],
    zones: [
      { id: 'synthesis', name: 'Chemical Synthesis', icon: 'flame', tint: 'amber', clearance: 'Hazardous', sensors: ['mq2', 'dht22', 'solenoid_valve_12v'], actuators: ['exhaustFan', 'gasValve'] },
      { id: 'boiler', name: 'Steam Boiler Bay', icon: 'thermometer', tint: 'rose', clearance: 'Safety', sensors: ['ds18b20', 'bme280', 'flame_ir'], actuators: ['sumpPump', 'alarmSiren'] },
      { id: 'assembly', name: 'Conveyor Line', icon: 'sliders', tint: 'cyan', clearance: 'General', sensors: ['hcsr04', 'rcwl0516', 'hcsr501'], actuators: ['floodlights', 'smartWindow'] },
      { id: 'substation', name: 'Mains Substation', icon: 'zap', tint: 'emerald', clearance: 'Restricted', sensors: ['zmpt101b', 'acs712_20', 'relay_1ch'], actuators: ['mainsBreaker', 'maglock'] }
    ]
  },
  greenhouse: {
    id: 'greenhouse',
    name: 'Agriculture & Smart Farm',
    shortName: 'Agriculture',
    icon: '🌾',
    svgIcon: 'leaf',
    recommendedTheme: 'greenhouse',
    tagline: 'Precision horticulture canopy climate, hydroponic nutrient bay & drip irrigation dosing.',
    scenes: [
      { id: 'sun_growth', label: 'Daytime Growth', icon: 'sun', tint: 'emerald', desc: 'Optimal 25°C canopy, open vents, drip ready', actuators: { smartWindow: true, sumpPump: true, floodlights: false, inverterAc: false }, targetTemp: 25.0 },
      { id: 'mist_cool', label: 'Canopy Mist', icon: 'droplet', tint: 'cyan', desc: 'Active cooling + exhaust circulation', actuators: { exhaustFan: true, sumpPump: true, smartWindow: true }, targetTemp: 22.5 },
      { id: 'night_retain', label: 'Night Warmth', icon: 'moon', tint: 'amber', desc: 'Close vents, retain thermal canopy, arm guard', actuators: { smartWindow: false, nightGuard: true, exhaustFan: false }, targetTemp: 21.0 }
    ],
    zones: [
      { id: 'canopy', name: 'Canopy Climate', icon: 'leaf', tint: 'emerald', clearance: 'Optimal', sensors: ['dht22', 'bh1750', 'bme280'], actuators: ['smartWindow', 'exhaustFan'] },
      { id: 'hydroponics', name: 'Hydroponics Bay', icon: 'droplet', tint: 'cyan', clearance: 'Active', sensors: ['hcsr04', 'ds18b20', 'relay_1ch'], actuators: ['sumpPump', 'inverterAc'] },
      { id: 'drip', name: 'Precision Drip', icon: 'sun', tint: 'amber', clearance: 'Irrigating', sensors: ['soil_moisture', 'solenoid_valve_12v', 'mq2'], actuators: ['gasValve', 'sumpPump'] },
      { id: 'solar', name: 'Solar Inverter Hub', icon: 'zap', tint: 'indigo', clearance: 'Power', sensors: ['zmpt101b', 'acs712_20', 'hcsr501'], actuators: ['mainsBreaker', 'floodlights'] }
    ]
  },
  datacenter: {
    id: 'datacenter',
    name: 'Enterprise Data Center',
    shortName: 'Data Center',
    icon: '🏢',
    svgIcon: 'cpu',
    recommendedTheme: 'datacenter',
    tagline: 'Cold/hot aisle containment, 3-phase PDU power metering, subfloor leak & biometric access.',
    scenes: [
      { id: 'high_density', label: 'Cold Aisle Boost', icon: 'snowflake', tint: 'emerald', desc: '19.5°C precision CRAC + exhaust active', actuators: { inverterAc: true, exhaustFan: true, maglock: true, nightGuard: true }, targetTemp: 19.5 },
      { id: 'noc_audit', label: 'NOC Inspection', icon: 'lock', tint: 'cyan', desc: 'Unlock cage, enable aisle lights', actuators: { maglock: false, floodlights: true, nightGuard: false }, targetTemp: 21.0 },
      { id: 'eco_pue', label: 'Eco PUE 1.2', icon: 'leaf', tint: 'indigo', desc: 'Balanced 22.5°C containment efficiency', actuators: { inverterAc: true, exhaustFan: false, floodlights: false }, targetTemp: 22.5 }
    ],
    zones: [
      { id: 'cold_aisle', name: 'Cold Aisle', icon: 'snowflake', tint: 'cyan', clearance: 'Restricted', sensors: ['dht22', 'bme280', 'reed_switch'], actuators: ['inverterAc', 'maglock'] },
      { id: 'hot_aisle', name: 'Hot Aisle Exhaust', icon: 'wind', tint: 'amber', clearance: 'Restricted', sensors: ['ds18b20', 'mq2', 'relay_1ch'], actuators: ['exhaustFan', 'smartWindow'] },
      { id: 'pdu', name: '3-Phase PDU', icon: 'zap', tint: 'emerald', clearance: 'Power', sensors: ['zmpt101b', 'acs712_20', 'flame_ir'], actuators: ['mainsBreaker', 'sumpPump'] },
      { id: 'cage', name: 'Biometric Cage', icon: 'shield', tint: 'violet', clearance: 'Secure', sensors: ['rcwl0516', 'hcsr501', 'hcsr04'], actuators: ['maglock', 'alarmSiren', 'floodlights'] }
    ]
  },
  transportation: {
    id: 'transportation',
    name: 'Transportation & Fleet Logistics',
    shortName: 'Transportation',
    icon: '🚆',
    svgIcon: 'activity',
    recommendedTheme: 'transportation',
    tagline: 'Fleet dispatch yard, EV/fuel bay metering, cold-chain cargo monitoring & gate access security.',
    scenes: [
      { id: 'dispatch_active', label: 'Active Dispatch', icon: 'activity', tint: 'cyan', desc: 'Gate unlocked, bay ventilation ON, cold-chain cooling', actuators: { maglock: false, exhaustFan: true, inverterAc: true, floodlights: false }, targetTemp: 20.0 },
      { id: 'ev_charging', label: 'Depot Charging', icon: 'zap', tint: 'emerald', desc: 'High-current charging bay live, thermal cooling ON', actuators: { mainsBreaker: true, inverterAc: true, exhaustFan: true }, targetTemp: 22.0 },
      { id: 'yard_lockdown', label: 'Night Yard Lock', icon: 'shield', tint: 'indigo', desc: 'Lock depot gates, floodlights ON, perimeter armed', actuators: { maglock: true, floodlights: true, nightGuard: true }, targetTemp: 23.0 }
    ],
    zones: [
      { id: 'dispatch', name: 'Fleet Dispatch Bay', icon: 'activity', tint: 'cyan', clearance: 'Operations', sensors: ['hcsr04', 'rcwl0516', 'hcsr501'], actuators: ['floodlights', 'maglock'] },
      { id: 'charging', name: 'EV Charging & Fuel', icon: 'zap', tint: 'emerald', clearance: 'Power', sensors: ['zmpt101b', 'acs712_20', 'mq2'], actuators: ['mainsBreaker', 'exhaustFan'] },
      { id: 'coldchain', name: 'Cold-Chain Cargo', icon: 'snowflake', tint: 'indigo', clearance: 'Thermal', sensors: ['dht22', 'ds18b20', 'reed_switch'], actuators: ['inverterAc', 'alarmSiren'] },
      { id: 'gate', name: 'Gate & Weighbridge', icon: 'lock', tint: 'amber', clearance: 'Security', sensors: ['hcsr04', 'reed_switch', 'bh1750'], actuators: ['maglock', 'floodlights'] }
    ]
  },
  mining: {
    id: 'mining',
    name: 'Mining & Extraction Operations',
    shortName: 'Mining',
    icon: '⛏️',
    svgIcon: 'flame',
    recommendedTheme: 'mining',
    tagline: 'Underground shaft ventilation, methane/CO gas safety interlocks, dewatering pumps & heavy power.',
    scenes: [
      { id: 'active_shift', label: 'Active Excavation', icon: 'zap', tint: 'amber', desc: 'Shaft exhaust ON, dewatering ready, substation live', actuators: { exhaustFan: true, mainsBreaker: true, sumpPump: true, floodlights: true }, targetTemp: 23.0 },
      { id: 'methane_purge', label: 'Methane Purge', icon: 'wind', tint: 'rose', desc: 'Max shaft ventilation, shut gas lines, sound warning', actuators: { exhaustFan: true, gasValve: false, alarmSiren: true }, targetTemp: 21.0 },
      { id: 'blast_lock', label: 'Blast Lockdown', icon: 'shield', tint: 'indigo', desc: 'Lock tunnel access, arm perimeter & clear personnel', actuators: { maglock: true, nightGuard: true, floodlights: true }, targetTemp: 24.0 }
    ],
    zones: [
      { id: 'shaft', name: 'Shaft Ventilation', icon: 'wind', tint: 'amber', clearance: 'Hazardous', sensors: ['mq2', 'dht22', 'bme280'], actuators: ['exhaustFan', 'smartWindow'] },
      { id: 'dewater', name: 'Dewatering Sump', icon: 'droplet', tint: 'cyan', clearance: 'Safety', sensors: ['hcsr04', 'ds18b20', 'relay_1ch'], actuators: ['sumpPump', 'alarmSiren'] },
      { id: 'crusher', name: 'Crusher & Conveyor', icon: 'flame', tint: 'rose', clearance: 'Restricted', sensors: ['rcwl0516', 'hcsr501', 'flame_ir'], actuators: ['floodlights', 'gasValve'] },
      { id: 'mine_power', name: 'Mine Substation', icon: 'zap', tint: 'emerald', clearance: 'Power', sensors: ['zmpt101b', 'acs712_20', 'reed_switch'], actuators: ['mainsBreaker', 'maglock'] }
    ]
  }
};

export const TIME_SCENE_SCHEDULE = {
  home:           { morning: 'morning', afternoon: 'eco', evening: 'movie', night: 'night' },
  telecom:        { morning: 'normal_ops', afternoon: 'normal_ops', evening: 'normal_ops', night: 'lockdown' },
  hospital:       { morning: 'clinical', afternoon: 'clinical', evening: 'sterile_purge', night: 'cryo_lock' },
  industrial:     { morning: 'shift_run', afternoon: 'shift_run', evening: 'shift_run', night: 'night_secure' },
  greenhouse:     { morning: 'sun_growth', afternoon: 'mist_cool', evening: 'night_retain', night: 'night_retain' },
  datacenter:     { morning: 'high_density', afternoon: 'eco_pue', evening: 'high_density', night: 'high_density' },
  transportation: { morning: 'dispatch_active', afternoon: 'dispatch_active', evening: 'ev_charging', night: 'yard_lockdown' },
  mining:         { morning: 'active_shift', afternoon: 'active_shift', evening: 'active_shift', night: 'blast_lock' }
};

export function getTimeSlot(date = new Date()) {
  const hr = date.getHours();
  if (hr >= 5 && hr < 12) return { id: 'morning', label: 'Morning (05:00–12:00)' };
  if (hr >= 12 && hr < 18) return { id: 'afternoon', label: 'Afternoon (12:00–18:00)' };
  if (hr >= 18 && hr < 22) return { id: 'evening', label: 'Evening (18:00–22:00)' };
  return { id: 'night', label: 'Night (22:00–05:00)' };
}

export const DEFAULT_ACTUATORS = [
  { id: 'inverterAc', name: 'Inverter Climate AC', short: 'Climate AC', icon: 'snowflake', tint: 'cyan', protocol: 'UART / Modbus', state: true, onLabel: 'Cooling', offLabel: 'Standby', desc: 'Precision thermal stabilization.' },
  { id: 'exhaustFan', name: 'Exhaust Ventilation', short: 'Exhaust Fan', icon: 'wind', tint: 'emerald', protocol: 'GPIO 4 Relay', state: false, onLabel: 'Running', offLabel: 'Idle', desc: 'Clears smoke, LPG, or excess heat.' },
  { id: 'smartWindow', name: 'Smart Airflow Louver', short: 'Airflow Window', icon: 'sun', tint: 'amber', protocol: 'PWM Servo', state: false, onLabel: '45° Open', offLabel: 'Closed', desc: 'Automated natural ventilation louver.' },
  { id: 'floodlights', name: 'Perimeter Lighting', short: 'Floodlights', icon: 'sun', tint: 'amber', protocol: 'Relay CH2', state: false, onLabel: 'Illuminated', offLabel: 'Off', desc: 'High-lumen area & deterrent lighting.' },
  { id: 'maglock', name: 'Entrance Maglock', short: 'Door Lock', icon: 'lock', tint: 'indigo', protocol: '12V Fail-Safe', state: true, onLabel: 'Locked', offLabel: 'Unlocked', desc: 'Electromagnetic access control lock.' },
  { id: 'gasValve', name: 'Gas Line Solenoid', short: 'Gas Valve', icon: 'flame', tint: 'emerald', protocol: '12V Interlock', state: true, onLabel: 'Open', offLabel: 'Shutoff', desc: 'Emergency fuel/gas line cutoff.' },
  { id: 'alarmSiren', name: 'Piezo Alarm Siren', short: 'Alarm Siren', icon: 'bell', tint: 'rose', protocol: 'GPIO 33', state: false, onLabel: 'Sounding', offLabel: 'Silent', desc: 'Audible intrusion & hazard siren.' },
  { id: 'sumpPump', name: 'Reservoir / Sump Pump', short: 'Water Pump', icon: 'droplet', tint: 'cyan', protocol: 'Contactor', state: false, onLabel: 'Pumping', offLabel: 'Idle', desc: 'Fluid evacuation or tank refill.' },
  { id: 'mainsBreaker', name: 'Mains AC Breaker', short: 'Grid Breaker', icon: 'zap', tint: 'emerald', protocol: 'Shunt Trip', state: true, onLabel: 'Live', offLabel: 'Tripped', desc: 'Overvoltage circuit protection.' },
  { id: 'nightGuard', name: 'Perimeter Auto-Arm', short: 'Night Guard', icon: 'shield', tint: 'violet', protocol: 'Rule Engine', state: true, onLabel: 'Armed', offLabel: 'Disarmed', desc: 'Automatic intrusion escalation.' }
];

export const DEFAULT_RULES = [
  { id: 'r_gas', name: 'Gas / Smoke Hazard Interlock', condition: 'gas > 350 ppm', action: 'Enable Exhaust Fan + Shut Gas Valve', armed: true, metric: 'gas', op: '>', threshold: 350, triggers: 0 },
  { id: 'r_temp', name: 'Thermal Comfort Stabilization', condition: 'temp > 26.5 °C', action: 'Activate Inverter AC Cooling', armed: true, metric: 'temp', op: '>', threshold: 26.5, triggers: 0 },
  { id: 'r_intrusion', name: 'Perimeter Intrusion Response', condition: 'pir == 1 && nightGuard', action: 'Sound Siren + Floodlights + Snapshot', armed: true, metric: 'pir', op: '==', threshold: 1, triggers: 0 },
  { id: 'r_surge', name: 'AC Grid Overvoltage Trip', condition: 'voltage > 252 V', action: 'Trip Mains AC Grid Breaker', armed: true, metric: 'voltage', op: '>', threshold: 252, triggers: 0 },
  { id: 'r_tank', name: 'Low Reservoir Auto-Refill', condition: 'distance > 85 cm', action: 'Activate Sump / Refill Pump', armed: true, metric: 'distance', op: '>', threshold: 85, triggers: 0 }
];

export const WHAT_IF_SCENARIOS = [
  { id: 'gas_leak', label: 'Gas Leak 580 ppm', icon: '💨', patch: { gas: 580 }, consequence: 'Exhaust Fan ON, Gas Valve SHUTOFF, Critical Alarm & Cloud Alert.' },
  { id: 'heatwave', label: 'Heatwave 36.5 °C', icon: '🔥', patch: { temp: 36.5, hum: 34 }, consequence: 'Inverter AC Cooling engaged, thermal alert logged.' },
  { id: 'intruder', label: 'Intruder Breach', icon: '🚨', patch: { pir: 1, radar: 1, distance: 14, door: 1 }, consequence: 'Siren ON, Floodlights ON, HUD Evidence Snapshot captured.' },
  { id: 'ac_surge', label: 'AC Surge 264 V', icon: '⚡', patch: { voltage: 264.2, current: 6.4 }, consequence: 'Mains Breaker tripped to protect equipment.' },
  { id: 'tank_low', label: 'Tank Low 12%', icon: '💧', patch: { distance: 92 }, consequence: 'Refill / Sump Pump engaged automatically.' },
  { id: 'nominal', label: 'Restore Nominal', icon: '✅', patch: { temp: 24.4, hum: 55.2, gas: 168, voltage: 236.5, current: 0.92, distance: 42, pir: 0, radar: 0, door: 0 }, consequence: 'All channels returned to serene nominal state.' }
];
