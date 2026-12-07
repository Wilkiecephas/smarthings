/**
 * Glassmorphic Modals:
 * 1. Bubble-Card Room Control Drawer (Apple Home / Bubble Card popup pattern)
 * 2. Hardware & Online Telemetry Connection Modal
 * 3. Full-Screen Engineering IDE Workbench
 */

import { FIRMWARE_TEMPLATES } from '../data/boardPinouts.js';
import { PREMISE_MODELS } from '../data/premiseModels.js';
import { getBoardProfile } from '../data/boardProfiles.js';
import { universalMapper } from '../services/universalMapper.js';
import { iconSvg } from '../utils/icons.js';

/**
 * GUIDED BOARD-LINK CONFIGURATION WIZARD (Locks user to setup on new board link!)
 * Shows Auto-Gather detected sensors with % confidence & count, lets user correct
 * sensors, toggle Vision/Camera capability & Radar template, or paste docs -> auto-builds Home UI!
 */
export function renderBoardOnboardingWizard(state) {
  const board = getBoardProfile(state.activeBoardId);
  const predicted = universalMapper.predictedSensors || [];
  const cfg = state.boardConfig || { hasVision: true, radarTemplate: 'radar', confirmedSensors: ['climate', 'radar', 'light', 'shield'] };
  const confirmed = new Set(cfg.confirmedSensors || []);

  const modules = [
    { id: 'climate', label: '🌡️ Grouped Temp & Humidity Compare (DHT11 / LM35 / DHT22)' },
    { id: 'radar', label: '🎯 Proximity, PIR & Radar (Polar Scope or Simple)' },
    { id: 'light', label: '☀️🌙 Ambient Light & Day/Night Sky (LDR / Lux)' },
    { id: 'shield', label: '🎛️ Rotary Knob, IR & Buzzer Add-On Controls' },
    { id: 'energy', label: '⚡ Energy & AC Mains Grid Ring' }
  ];

  return `
    <div class="modal-backdrop">
      <div class="glass-strong modal-panel wide" role="dialog" aria-modal="true" style="max-width:780px;">
        <div class="section-head">
          <div>
            <h2 class="section-title">🧭 Configure Linked Board — ${board.name}</h2>
            <p class="section-sub">Auto-Gather detected <strong>${predicted.length}</strong> sensor signature(s). Confirm or correct below to build your custom Home UI.</p>
          </div>
          <span class="chip chip-ok">SETUP REQUIRED</span>
        </div>

        <!-- Auto-Gather Detected Sensors with % Confidence -->
        <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);margin-bottom:14px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">
            Auto-Gathered Sensors (${predicted.length} detected · Format: <span class="mono">${universalMapper.lastDetectedFormat}</span>)
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${predicted.length
              ? predicted.map((s) => `<span class="chip chip-ok">${s.model} (${s.confidence}%) · ${s.pin}</span>`).join('')
              : '<span style="font-size:12px;color:var(--text-muted);">Waiting for live packets or pick your modules below — you can also type sensors or paste board docs!</span>'}
          </div>
        </div>

        <form id="boardWizardForm" style="display:flex;flex-direction:column;gap:14px;">
          <!-- Vision & Radar Template Choices -->
          <div class="grid-2" style="gap:10px;">
            <label style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
              <div>
                <strong style="font-size:13px;">📷 Board Has Camera / Vision</strong>
                <div style="font-size:11px;color:var(--text-muted);">Uncheck to hide Camera card on Home</div>
              </div>
              <input id="wizHasVision" type="checkbox" ${cfg.hasVision ? 'checked' : ''} />
            </label>

            <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div>
                <strong style="font-size:13px;">🎯 Motion/Distance Style</strong>
                <div style="font-size:11px;color:var(--text-muted);">Polar Radar or Simple Card</div>
              </div>
              <select id="wizRadarMode" class="glass-select" style="padding:5px 8px;font-size:12px;">
                <option value="radar" ${cfg.radarTemplate === 'radar' ? 'selected' : ''}>Radar Sweep</option>
                <option value="simple" ${cfg.radarTemplate === 'simple' ? 'selected' : ''}>Simple Card</option>
              </select>
            </div>
          </div>

          <!-- Predesigned Grouped UI Modules Checklist -->
          <div>
            <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Select Predesigned UI Modules for Home:</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:8px;">
              ${modules.map((m) => `
                <label style="padding:10px 12px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                  <input type="checkbox" name="wizMod" value="${m.id}" ${confirmed.has(m.id) ? 'checked' : ''} />
                  <span>${m.label}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <!-- Manual Sensor Corrections / Board Docs for AI Auto-Map -->
          <div>
            <div style="font-size:12px;font-weight:700;margin-bottom:5px;">Manual Sensor Corrections or Board Docs (Optional — passed to AI Expert):</div>
            <textarea id="wizCustomNotes" class="glass-textarea" rows="2" placeholder="e.g. dht11 on D4, lm35 on A2, ldr on A1, rotary pot on A0, buzzer on D5...">${cfg.customNotes || ''}</textarea>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">✨ Confirm &amp; Build My Home UI</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderMobileMoreSheet(state) {
  const activeAlarms = state.alarms.filter((a) => a.status === 'Active').length;
  const items = [
    { id: 'sites', icon: 'layers', label: 'My Sites 🌍', tint: 'cyan' },
    { id: 'ai', icon: 'sparkle', label: 'AI Expert', tint: 'violet' },
    { id: 'gallery', icon: 'camera', label: 'Gallery', tint: 'cyan' },
    { id: 'alarms', icon: 'bell', label: activeAlarms ? `Alarms (${activeAlarms})` : 'Alarms', tint: 'rose' },
    { id: 'setup', icon: 'cpu', label: 'Boards & Studio', tint: 'emerald' },
    { id: 'help', icon: 'fileText', label: 'Help & Tips', tint: 'amber' }
  ];

  return `
    <div class="sheet-backdrop" data-action="close-modal-backdrop">
      <div class="glass-strong bottom-sheet" role="dialog" aria-modal="true" aria-label="More Navigation">
        <div class="sheet-handle"></div>
        <div class="section-head" style="margin-bottom:12px;">
          <h3 class="section-title">All Views &amp; Hardware</h3>
          <button class="btn btn-icon btn-sm" data-action="close-modal">✕</button>
        </div>
        <div class="device-tiles-grid" style="grid-template-columns:repeat(2, minmax(0, 1fr));margin-bottom:14px;">
          ${items.map((it) => `
            <button class="device-tile ${state.activeView === it.id ? 'is-on' : ''}" data-action="go-view-close" data-view="${it.id}">
              <span class="icon-badge ${it.tint}">${iconSvg(it.icon, 18)}</span>
              <span class="device-tile-name">${it.label}</span>
            </button>
          `).join('')}
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn" style="flex:1;" data-action="open-connection">${iconSvg('wifi', 15)} Hardware Link</button>
          <button class="btn btn-primary" style="flex:1;" data-action="open-ide">${iconSvg('code', 15)} Hardware IDE</button>
        </div>
      </div>
    </div>
  `;
}

export function renderRoomDrawerModal(state, zoneId) {
  const model = PREMISE_MODELS[state.premiseModel];
  const zones = state.customZones[state.premiseModel] || model.zones;
  const zone = zones.find((z) => z.id === zoneId) || zones[0];
  if (!zone) return '';

  const t = state.telemetry;
  const zActIds = zone.actuators || [];
  const roomActuators = state.actuators.filter((a) => zActIds.includes(a.id));
  const fallbackActuators = roomActuators.length ? roomActuators : state.actuators.slice(0, 3);

  return `
    <div class="modal-backdrop" data-action="close-modal-backdrop">
      <div class="glass-strong modal-panel" role="dialog" aria-modal="true">
        <div class="section-head">
          <div style="display:flex;align-items:center;gap:12px;">
            <span class="icon-badge ${zone.tint || 'cyan'}">${iconSvg(zone.icon || 'home', 20)}</span>
            <div>
              <h2 class="section-title">${zone.name}</h2>
              <p class="section-sub">${model.shortName} &bull; Clearance: ${zone.clearance}</p>
            </div>
          </div>
          <button class="btn btn-icon" data-action="close-modal">✕</button>
        </div>

        <!-- Live Zone Readings -->
        <div class="grid-3" style="margin-bottom:18px;">
          <div style="padding:12px 14px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:11px;color:var(--text-muted);font-weight:700;">CLIMATE</div>
            <div class="mono" style="font-size:18px;font-weight:800;margin-top:3px;">${t.temp.toFixed(1)}°C · ${t.hum.toFixed(0)}%</div>
          </div>
          <div style="padding:12px 14px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:11px;color:var(--text-muted);font-weight:700;">AIR QUALITY</div>
            <div class="mono" style="font-size:18px;font-weight:800;margin-top:3px;">${Math.round(t.gas)} ppm</div>
          </div>
          <div style="padding:12px 14px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:11px;color:var(--text-muted);font-weight:700;">POWER DRAW</div>
            <div class="mono" style="font-size:18px;font-weight:800;margin-top:3px;">${Math.round(t.power)} W</div>
          </div>
        </div>

        <!-- Quick Room Controls -->
        <div style="font-size:12px;font-weight:700;color:var(--text-secondary);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.06em;">
          Zone Quick Controls
        </div>
        <div class="device-tiles-grid" style="margin-bottom:18px;">
          ${fallbackActuators.map((a) => `
            <button class="device-tile ${a.state ? 'is-on' : ''}" data-action="toggle-actuator" data-id="${a.id}">
              <span class="icon-badge ${a.tint || 'cyan'}">${iconSvg(a.icon || 'power', 18)}</span>
              <div>
                <div class="device-tile-name">${a.short || a.name}</div>
                <div class="device-tile-state">${a.state ? (a.onLabel || 'On') : (a.offLabel || 'Off')}</div>
              </div>
            </button>
          `).join('')}
        </div>

        <!-- Assigned Sensors -->
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:12px;border-top:1px solid var(--glass-border);">
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${zone.sensors.map((s) => `<span class="chip">${s.toUpperCase()}</span>`).join('')}
          </div>
          <button class="btn btn-sm" data-action="go-view-close" data-view="setup">Edit Zone in Studio →</button>
        </div>
      </div>
    </div>
  `;
}

export function renderConnectionModal(state, selectedTab = 'serial') {
  const conn = state.connection;
  return `
    <div class="modal-backdrop" data-action="close-modal-backdrop">
      <div class="glass-strong modal-panel" role="dialog" aria-modal="true">
        <div class="section-head">
          <div>
            <h2 class="section-title">${iconSvg('wifi', 18)} Hardware &amp; Online Telemetry</h2>
            <p class="section-sub">Connect a physical microcontroller or stream live over MQTT / HTTP Cloud Relay</p>
          </div>
          <button class="btn btn-icon" data-action="close-modal">✕</button>
        </div>

        <div class="grid-4" style="margin-bottom:16px;">
          ${[
            { id: 'serial', icon: 'plug', label: 'Web Serial', sub: 'USB UART' },
            { id: 'ble', icon: 'sensors', label: 'Bluetooth', sub: 'Web BLE' },
            { id: 'ws', icon: 'wifi', label: 'Wi-Fi / IP', sub: 'WebSocket' },
            { id: 'online', icon: 'cloud', label: 'Online Cloud', sub: 'HTTP / MQTT' }
          ].map((m) => `
            <button class="glass" style="text-align:center;cursor:pointer;padding:14px 10px;border-radius:16px;border-color:${selectedTab === m.id ? 'var(--accent)' : 'var(--glass-border)'};background:${selectedTab === m.id ? 'var(--accent-soft)' : 'var(--glass-bg-soft)'};display:flex;flex-direction:column;align-items:center;gap:6px;color:var(--text-primary);" data-action="conn-tab" data-tab="${m.id}">
              <span>${iconSvg(m.icon, 20)}</span>
              <span style="font-weight:700;font-size:13px;">${m.label}</span>
              <span style="font-size:11px;color:var(--text-muted);">${m.sub}</span>
            </button>
          `).join('')}
        </div>

        ${selectedTab === 'serial' ? `
          <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px;">
            <select id="modalBaudSelect" class="glass-select" style="flex:1;">
              <option value="auto" selected>Auto-Detect Baud (Arduino 9600 / Spark &amp; ESP 115200)</option>
              <option value="9600">9600 baud (Arduino Uno / Nano / Mega)</option>
              <option value="115200">115200 baud (ESP32 / STM32 / Spark Core)</option>
              <option value="57600">57600 baud</option>
            </select>
            <button class="btn btn-primary" data-action="do-connect-serial">Connect USB Serial</button>
          </div>
        ` : selectedTab === 'ble' ? `
          <div style="margin-bottom:14px;">
            <button class="btn btn-primary" style="width:100%;" data-action="do-connect-ble">Scan &amp; Pair BLE Nordic UART</button>
          </div>
        ` : selectedTab === 'ws' ? `
          <div style="display:flex;gap:10px;margin-bottom:14px;">
            <input id="modalWsUrl" class="glass-input" style="flex:1;" value="ws://192.168.4.1:81" placeholder="ws://192.168.4.1:81" />
            <button class="btn btn-primary" data-action="do-connect-ws">Connect WS</button>
          </div>
        ` : `
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
            <button class="btn btn-primary" data-action="relay-push-now">Push to HTTP Relay</button>
            <button class="btn btn-ok" data-action="mqtt-connect">Connect Live MQTT</button>
            <button class="btn" data-action="go-view-close" data-view="cloud">Open Online &amp; Cloud Hub →</button>
          </div>
        `}

        <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:11px;color:var(--text-muted);">Current Status</div>
            <div style="font-weight:700;font-size:13px;">${conn.hardwareLabel} &bull; ${conn.mqttConnected ? 'MQTT Live' : conn.onlineRelayActive ? 'HTTP Relay Live' : 'Local'}</div>
          </div>
          <button class="btn btn-sm btn-danger" data-action="do-disconnect-hw">Disconnect</button>
        </div>
      </div>
    </div>
  `;
}

export function renderIdeModal(state, activeSketch = 'online_http') {
  const sketch = FIRMWARE_TEMPLATES[activeSketch] || FIRMWARE_TEMPLATES.online_http;
  return `
    <div class="modal-backdrop" data-action="close-modal-backdrop">
      <div class="glass-strong modal-panel wide" role="dialog" aria-modal="true">
        <div class="section-head">
          <div>
            <h2 class="section-title">${iconSvg('code', 18)} Engineering IDE &amp; Online Telemetry Workbench</h2>
            <p class="section-sub">${sketch.desc}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-action="do-connect-serial">USB Serial</button>
            <button class="btn btn-ok btn-sm" data-action="relay-push-now">Test HTTP Relay</button>
            <button class="btn btn-sm" data-action="copy-text" data-text="${sketch.code.replace(/"/g, '&quot;')}">Copy Code</button>
            <button class="btn btn-icon" data-action="close-modal">✕</button>
          </div>
        </div>

        <div class="pill-row" style="margin-bottom:12px;">
          ${Object.entries(FIRMWARE_TEMPLATES).map(([id, tpl]) => `
            <button class="filter-pill ${activeSketch === id ? 'active' : ''}" data-action="ide-sketch" data-sketch="${id}">
              ${tpl.label}
            </button>
          `).join('')}
        </div>

        <div class="grid-2">
          <div class="terminal-box" style="max-height:420px;">
            <pre class="code-pre">${sketch.code.replace(/</g, '&lt;')}</pre>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13px;">Live Serial &amp; Online Terminal</strong>
              <button class="btn btn-sm" data-action="inject-test-frame">Inject Test JSON</button>
            </div>
            <div class="terminal-box" style="flex:1;max-height:375px;">
              ${state.terminalLines.map((l) => `<div>${l.replace(/</g, '&lt;')}</div>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
