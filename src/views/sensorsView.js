/**
 * Sensors View — Live Channels, Simulation Sliders, Calibration Offsets & Toggles
 */

const SENSOR_CHANNELS = [
  { key: 'temp', name: 'DHT22 Ambient Temperature', cat: 'climate', unit: '°C', min: 10, max: 45, step: 0.5, pin: 'GPIO 13 / PA8' },
  { key: 'hum', name: 'DHT22 / SZ-HS100 Humidity', cat: 'climate', unit: '% RH', min: 15, max: 98, step: 1, pin: 'GPIO 13 / A0' },
  { key: 'gas', name: 'MQ-2 Combustible Gas & Smoke', cat: 'gas', unit: 'ppm', min: 50, max: 700, step: 5, pin: 'GPIO 36 / PA0' },
  { key: 'voltage', name: 'ZMPT101B AC Mains Voltage', cat: 'power', unit: 'V AC', min: 180, max: 275, step: 0.5, pin: 'GPIO 39 / PA1' },
  { key: 'current', name: 'ACS712 Load Current', cat: 'power', unit: 'A', min: 0, max: 12, step: 0.1, pin: 'GPIO 34 / PA2' },
  { key: 'distance', name: 'HC-SR04 Ultrasonic Distance', cat: 'security', unit: 'cm', min: 5, max: 150, step: 1, pin: 'GPIO 15 / D0-D1' },
  { key: 'pir', name: 'HC-SR501 PIR Motion Detector', cat: 'security', unit: 'bool', binary: true, pin: 'GPIO 12 / D3' },
  { key: 'radar', name: 'RCWL-0516 5.8GHz Microwave Radar', cat: 'security', unit: 'bool', binary: true, pin: 'GPIO 5' },
  { key: 'door', name: 'Magnetic Door Reed Switch', cat: 'security', unit: 'bool', binary: true, pin: 'GPIO 14 / PB1' }
];

export function renderSensorsView(state, activeCategory = 'all') {
  const categories = [
    { id: 'all', label: 'All Channels' },
    { id: 'climate', label: '🌡️ Climate' },
    { id: 'gas', label: '💨 Gas & Air' },
    { id: 'power', label: '⚡ Grid Power' },
    { id: 'security', label: '🛡️ Security & Radar' }
  ];

  const visible = activeCategory === 'all'
    ? SENSOR_CHANNELS
    : SENSOR_CHANNELS.filter((c) => c.cat === activeCategory);

  return `
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">📡 Live Sensor Channels & Calibration</h2>
          <p class="section-sub">Adjust simulation sliders to test automation rules or fine-tune calibration offsets</p>
        </div>
        <div class="pill-row">
          ${categories.map((c) => `
            <button class="filter-pill ${activeCategory === c.id ? 'active' : ''}" data-action="sensor-cat" data-cat="${c.id}">
              ${c.label}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="grid-auto">
        ${visible.map((ch) => {
          const val = state.telemetry[ch.key];
          const enabled = state.sensorEnabled[ch.key] !== false;
          return `
            <div class="glass glass-card" style="opacity:${enabled ? 1 : 0.55};">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div>
                  <div style="font-weight:700;font-size:14px;">${ch.name}</div>
                  <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:2px;">Pin: ${ch.pin}</div>
                </div>
                <label class="switch" title="Enable/Disable Sensor Channel">
                  <input type="checkbox" ${enabled ? 'checked' : ''} data-action="toggle-sensor-enabled" data-key="${ch.key}" />
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div style="margin:14px 0 10px;display:flex;align-items:baseline;justify-content:space-between;">
                <span class="metric-big" style="font-size:26px;">
                  ${ch.binary ? (val ? 'ACTIVE' : 'CLEAR') : `${Number(val).toFixed(ch.step < 1 ? 1 : 0)} ${ch.unit}`}
                </span>
                <span class="chip ${ch.binary && val ? 'chip-danger' : 'chip-ok'}">${enabled ? 'ONLINE' : 'MUTED'}</span>
              </div>

              ${ch.binary ? `
                <button class="btn btn-sm ${val ? 'btn-danger' : 'btn-primary'}" style="width:100%;" data-action="toggle-binary-sensor" data-key="${ch.key}">
                  ${val ? 'Clear Trigger' : 'Simulate Trigger'}
                </button>
              ` : `
                <input
                  type="range"
                  class="glass-range"
                  min="${ch.min}"
                  max="${ch.max}"
                  step="${ch.step}"
                  value="${val}"
                  data-action="slide-sensor"
                  data-key="${ch.key}"
                />
                <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);margin-top:4px;">
                  <span>${ch.min} ${ch.unit}</span>
                  <span>${ch.max} ${ch.unit}</span>
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}
