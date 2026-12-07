/**
 * Hardware Views — 100+ Sensors & Serial Examiner + Multi-Zone Drag-and-Drop Setup & Pinouts
 */

import { SENSOR_CATEGORIES, SENSOR_TEMPLATES, serialOutputExaminer } from '../data/sensorCatalog.js';
import { PREMISE_MODELS } from '../data/premiseModels.js';
import { BOARD_PINOUTS } from '../data/boardPinouts.js';
import { BOARD_PROFILES, getBoardProfile } from '../data/boardProfiles.js';
import { universalMapper } from '../services/universalMapper.js';
import { iconSvg } from '../utils/icons.js';

const EXAMINER_SAMPLES = [
  { label: 'DHT22 JSON', text: '{"temp": 24.6, "hum": 57.2, "sensor": "DHT22"}' },
  { label: 'MQ-2 Smoke', text: '{"gas": 412, "sensor": "MQ-2", "status": "WARN"}' },
  { label: 'ZMPT101B AC', text: '{"vac": 238.4, "current": 1.15, "sensor": "ZMPT101B"}' },
  { label: 'Arduino CSV', text: 'TEMP:25.1,HUM:54.0,GAS:182,VOLT:237.2,REED:0,PIR:1' },
  { label: 'STM32 Frame', text: '{"board":"STM32","temp":23.9,"hum":55.0,"gas":165,"volt":236.8,"current":0.92,"pir":0}' }
];

export function renderExaminerView(state, ui) {
  const cat = ui.catalogCategory || 'all';
  const q = (ui.catalogSearch || '').trim().toLowerCase();
  const filtered = SENSOR_TEMPLATES.filter((s) => {
    const matchCat = cat === 'all' || s.category === cat;
    const matchQ = !q || s.name.toLowerCase().includes(q) || s.model.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const examResult = ui.examinerInput ? serialOutputExaminer.examine(ui.examinerInput) : null;
  const generatedCode = serialOutputExaminer.generateFirmware(state.firmwareStack, ui.fwBoard || 'esp32cam', '115200');

  return `
    <!-- Serial Output Examiner -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🔬 Serial Output Examiner & Heuristic Classifier</h2>
          <p class="section-sub">Paste any raw JSON, CSV, or KEY:VAL frame from your microcontroller to auto-classify sensors and inject live telemetry</p>
        </div>
        <div class="pill-row">
          ${EXAMINER_SAMPLES.map((s, idx) => `
            <button class="filter-pill" data-action="examiner-sample" data-idx="${idx}">${s.label}</button>
          `).join('')}
        </div>
      </div>

      <div class="grid-2">
        <div>
          <textarea class="glass-textarea" rows="4" id="examinerTextarea" placeholder='Paste raw stream e.g. {"temp":24.6,"hum":58.2,"gas":180,"vac":238.0}'>${ui.examinerInput || ''}</textarea>
          <div style="display:flex;gap:8px;margin-top:10px;">
            <button class="btn btn-primary" data-action="run-examiner">🔍 Classify & Parse</button>
            <button class="btn btn-ok" data-action="inject-examiner">⚡ Feed into Live Hub</button>
          </div>
        </div>
        <div class="glass" style="padding:14px;border-radius:14px;">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px;">Classifier Analysis</div>
          ${!examResult ? `
            <p style="font-size:12px;color:var(--text-secondary);margin:0;">Click any sample signature above or paste your own serial packet to inspect detected protocol & matching sensor templates.</p>
          ` : `
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
              <span class="chip chip-ok">Format: ${examResult.format || 'Structured'}</span>
              <span class="chip">Matches: ${examResult.matchCount}</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${examResult.matches.slice(0, 4).map((m) => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 8px;border-radius:8px;background:var(--glass-bg-soft);">
                  <strong>${m.template.model}</strong>
                  <span class="chip chip-ok">${m.confidence}% match</span>
                </div>
              `).join('') || '<span style="font-size:12px;color:var(--text-muted);">Generic key-value telemetry detected.</span>'}
            </div>
          `}
        </div>
      </div>
    </section>

    <!-- 124+ Sensor Catalog -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">📚 120+ Sensor & Device Catalog (${filtered.length} / ${SENSOR_TEMPLATES.length})</h2>
          <p class="section-sub">High-contrast glass cards with pinouts, operating voltage, firmware stack builder & one-click zone assignment</p>
        </div>
        <input class="glass-input" style="width:100%;max-width:260px;" placeholder="Search DHT22, MQ-2, Radar, Valve..." value="${ui.catalogSearch || ''}" data-action="catalog-search" />
      </div>

      <div class="pill-row" style="margin-bottom:14px;">
        ${SENSOR_CATEGORIES.map((c) => `
          <button class="filter-pill ${cat === c.id ? 'active' : ''}" data-action="catalog-cat" data-cat="${c.id}">
            ${c.icon} ${c.label}
          </button>
        `).join('')}
      </div>

      <div class="grid-auto">
        ${filtered.slice(0, 36).map((s) => {
          const inStack = state.firmwareStack.includes(s.id);
          return `
            <div class="glass glass-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <strong style="font-size:14px;">${s.name}</strong>
                  <span class="chip">${s.analogOrDigital}</span>
                </div>
                <div class="mono" style="font-size:11px;color:var(--accent-text);margin-top:4px;">${s.voltage} &bull; ${s.signalType}</div>
                <p style="font-size:12px;color:var(--text-secondary);margin:8px 0 0;">${s.description}</p>
              </div>
              <div>
                <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">
                  ${(s.pins || []).slice(0, 4).map((p) => `<span class="chip">${p}</span>`).join('')}
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-sm ${inStack ? 'btn-ok' : 'btn-primary'}" style="flex:1;" data-action="toggle-fw-stack" data-id="${s.id}">
                    ${inStack ? '✓ In Firmware Stack' : '+ Firmware Stack'}
                  </button>
                  <button class="btn btn-sm" data-action="add-sensor-to-zone" data-id="${s.id}">+ To Zone</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${filtered.length > 36 ? `<p style="text-align:center;color:var(--text-muted);font-size:12px;margin-top:14px;">Showing first 36 of ${filtered.length} matching models — refine search or category to narrow down.</p>` : ''}
    </section>

    <!-- Unified Firmware Stack Generator -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">⚡ Unified Multi-Sensor Firmware Generator (${state.firmwareStack.length} selected)</h3>
          <p class="section-sub">Selected stack: <span class="mono">${state.firmwareStack.join(', ')}</span></p>
        </div>
        <div style="display:flex;gap:8px;">
          <select class="glass-select" data-action="fw-board-select">
            <option value="esp32cam" ${ui.fwBoard === 'esp32cam' ? 'selected' : ''}>ESP32-CAM</option>
            <option value="sparkcore" ${ui.fwBoard === 'sparkcore' ? 'selected' : ''}>Spark Core</option>
            <option value="stm32" ${ui.fwBoard === 'stm32' ? 'selected' : ''}>STM32 Nucleo</option>
            <option value="uno" ${ui.fwBoard === 'uno' ? 'selected' : ''}>Arduino Uno</option>
          </select>
          <button class="btn btn-primary btn-sm" data-action="copy-text" data-text="${generatedCode.replace(/"/g, '&quot;')}">📋 Copy Sketch</button>
        </div>
      </div>
      <div class="terminal-box">
        <pre class="code-pre">${generatedCode.replace(/</g, '&lt;')}</pre>
      </div>
    </section>
  `;
}

export function renderSetupView(state, selectedBoard = 'esp32cam', ui = {}) {
  const model = PREMISE_MODELS[state.premiseModel];
  const zones = state.customZones[state.premiseModel] || model.zones;
  const board = BOARD_PINOUTS[selectedBoard] || BOARD_PINOUTS.esp32cam;
  const paletteSensors = SENSOR_TEMPLATES.slice(0, 18);
  const c = state.cloud;
  const conn = state.connection;
  const t = state.telemetry;
  const hostPorts = ui.hostPorts || [];
  const predicted = universalMapper.predictedSensors || [];
  const activeMapEntries = Object.entries(universalMapper.activeMap || {});

  const activeBoard = state.activeBoardId ? getBoardProfile(state.activeBoardId) : null;

  return `
    <!-- 1. UNIVERSAL BOARD SELECTOR, ONLINE FLASHERS & LIVE AUTO-MAPPER -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🔌 Board Manager &amp; Auto-Mapper</h2>
          <p class="section-sub">Add a board only when you're ready — connect via USB Serial or browser online flashers</p>
        </div>
        <select class="glass-select" style="max-width:100%;" data-action="select-active-board" title="Select Active Microcontroller">
          <option value="" ${!state.activeBoardId ? 'selected' : ''}>— Select a Board —</option>
          ${BOARD_PROFILES.map((bp) => `
            <option value="${bp.id}" ${state.activeBoardId === bp.id ? 'selected' : ''}>${bp.name}</option>
          `).join('')}
        </select>
      </div>

      <div class="grid-2">
        <!-- Active Board Controls & Online Flasher -->
        <div style="padding:14px 16px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:9px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">${activeBoard ? activeBoard.name : 'No Board Selected Yet'}</strong>
            ${activeBoard ? `<span class="chip chip-ok">${activeBoard.family} · ${activeBoard.defaultBaud} baud</span>` : '<span class="chip">STANDBY</span>'}
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">${activeBoard ? activeBoard.notes : 'Choose a board from the dropdown above or click Connect USB Serial to auto-detect.'}</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-action="do-connect-serial-auto">🔌 Connect USB Serial</button>
            ${activeBoard?.onlineFlasherUrl ? `<a class="btn btn-sm" href="${activeBoard.onlineFlasherUrl}" target="_blank" rel="noopener">🌐 ${activeBoard.onlineFlasherName}</a>` : ''}
            ${activeBoard?.flashTarget ? `<button class="btn btn-sm" data-action="ai-flash-board" data-board="${activeBoard.flashTarget}">⚡ Local Flash</button>` : ''}
            <button class="btn btn-sm" data-action="ai-scan-ports">🔍 Scan COM</button>
          </div>
          <div class="input-row-wrap" style="margin-top:4px;">
            <input class="glass-input" style="font-size:12px;padding:6px 10px;" value="${c.espCamUrl}" placeholder="Optional IP Camera URL (e.g. http://192.168.4.1)" data-cloud-field="espCamUrl" />
            <button class="btn btn-sm ${conn.espCamStreamActive ? 'btn-ok' : ''}" data-action="espcam-toggle-stream">${conn.espCamStreamActive ? '● Cam ON' : 'Link Cam'}</button>
          </div>
        </div>

        <!-- Live Auto-Mapper & Detected Ports -->
        <div style="padding:14px 16px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">🧭 Live Auto-Mapper (${universalMapper.lastDetectedBoard})</strong>
            <button class="btn btn-sm btn-ok" data-action="go-view" data-view="ai">🤖 Ask AI Expert</button>
          </div>
          ${hostPorts.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;">${hostPorts.map((p) => `<span class="chip chip-ok">${p.DeviceID}: ${p.Name}</span>`).join('')}</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${activeMapEntries.length
              ? activeMapEntries.map(([r, k]) => `<span class="chip">${r}→<strong>${k}</strong></span>`).join('')
              : '<span style="font-size:11.5px;color:var(--text-muted);">Connect any board via USB Serial or cloud to auto-map its sensors &amp; build Home UI cards.</span>'}
          </div>
          ${predicted.length ? `<div style="font-size:11px;color:var(--text-secondary);">127-DB Match: ${predicted.slice(0, 5).map((s) => `${s.model} (${s.confidence}%)`).join(' · ')}</div>` : ''}
          ${ui.flashStatus ? `<div class="terminal-box" style="max-height:95px;"><pre class="code-pre" style="white-space:pre-wrap;">${ui.flashStatus.replace(/</g, '&lt;')}</pre></div>` : ''}
        </div>
      </div>
    </section>

    <!-- Drag & Drop Premise Studio -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🏗️ Premise Business Studio & Drag-and-Drop Zones</h2>
          <p class="section-sub">Drag any sensor chip into a zone below, add custom rooms, or switch business archetypes</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" data-action="add-custom-zone">+ Add Zone</button>
          <button class="btn btn-sm" data-action="export-json">⬇️ Export Facility JSON</button>
        </div>
      </div>

      <!-- Palette -->
      <div style="margin-bottom:14px;">
        <div style="font-size:12px;font-weight:700;color:var(--text-secondary);margin-bottom:8px;">Sensor Palette (Drag into any zone):</div>
        <div style="display:flex;flex-wrap:wrap;gap:7px;">
          ${paletteSensors.map((s) => `
            <span class="draggable-chip" draggable="true" data-drag-sensor="${s.id}" title="${s.name}">
              ⠿ ${s.model}
            </span>
          `).join('')}
        </div>
      </div>

      <!-- Zones Drop Grid -->
      <div class="grid-2">
        ${zones.map((z) => `
          <div class="drop-zone" data-drop-zone="${z.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong style="display:inline-flex;align-items:center;gap:8px;">${iconSvg(z.icon || 'home', 16)} ${z.name}</strong>
              <span class="chip chip-ok">${z.clearance}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${z.sensors.map((sid) => `
                <span class="chip">
                  ${sid.toUpperCase()}
                  <button style="background:none;border:none;color:inherit;cursor:pointer;padding:0 0 0 4px;font-weight:700;" data-action="remove-zone-sensor" data-zone="${z.id}" data-sensor="${sid}">×</button>
                </span>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </section>

    <!-- Interactive Board Pinout Visualizer -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">🔌 Interactive Microcontroller Pinout Map</h3>
          <p class="section-sub">${board.mcu} &bull; ${board.voltage}</p>
        </div>
        <div class="pill-row">
          ${Object.entries(BOARD_PINOUTS).map(([id, b]) => `
            <button class="filter-pill ${selectedBoard === id ? 'active' : ''}" data-action="select-pin-board" data-board="${id}">
              ${b.name.split(' ')[0]}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="pin-grid">
        ${board.pins.map((p) => `
          <div class="pin-chip ${p.assigned ? 'assigned' : ''}">
            <span class="pin-num">${p.pin}</span>
            <span style="color:var(--text-primary);font-weight:600;">${p.role}</span>
            <span class="chip ${p.assigned ? 'chip-ok' : ''}">${p.assigned ? 'MAPPED' : 'FREE'}</span>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

export { EXAMINER_SAMPLES };
