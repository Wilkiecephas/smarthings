/**
 * Flagship Smart Home / Premise Bento View
 * Synthesizes the best UX from 10 leading smart-home platforms:
 * - Home Assistant Mushroom Status Chips
 * - Apple Home & Savant One-Tap Scenes
 * - Nest / Ecobee Radial Thermostat Dial
 * - Aqara / Google Home Circular Energy Gauge
 * - Bubble Card Interactive Room Bento Tiles (tap to open room drawer!)
 * - Illuminating Mushroom Quick Device Tiles
 */

import { PREMISE_MODELS, getTimeSlot } from '../data/premiseModels.js';
import { captureHudSnapshot } from '../services/snapshotCanvas.js';
import { onlineTelemetry } from '../services/onlineTelemetry.js';
import { iconSvg } from '../utils/icons.js';

function renderThermostatDialSvg(targetTemp, mode) {
  const min = 16;
  const max = 30;
  const pct = Math.max(0, Math.min(1, (targetTemp - min) / (max - min)));
  const r = 78;
  const cx = 105;
  const cy = 100;
  // 240-degree sweep from 150deg to 390deg
  const circumference = 2 * Math.PI * r;
  const arcLen = circumference * (240 / 360);
  const dashOffset = arcLen * (1 - pct);

  const strokeColor =
    mode === 'heat' ? '#f59e0b' :
    mode === 'eco' ? '#10b981' :
    mode === 'off' ? '#64748b' : '#06b6d4';

  return `
    <svg width="168" height="146" viewBox="0 0 210 186" aria-hidden="true">
      <defs>
        <filter id="dialGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <!-- Track -->
      <circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none"
        stroke="var(--glass-border-strong)"
        stroke-width="11"
        stroke-linecap="round"
        stroke-dasharray="${arcLen.toFixed(1)} ${circumference.toFixed(1)}"
        transform="rotate(150 ${cx} ${cy})"
      />
      <!-- Active Progress Arc -->
      <circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none"
        stroke="${strokeColor}"
        stroke-width="11"
        stroke-linecap="round"
        stroke-dasharray="${arcLen.toFixed(1)} ${circumference.toFixed(1)}"
        stroke-dashoffset="${dashOffset.toFixed(1)}"
        transform="rotate(150 ${cx} ${cy})"
        filter="url(#dialGlow)"
        style="transition: stroke-dashoffset 260ms ease, stroke 260ms ease;"
      />
    </svg>
  `;
}

function renderEnergyRingSvg(powerWatts, maxWatts = 1500) {
  const pct = Math.max(0.05, Math.min(1, powerWatts / maxWatts));
  const r = 48;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);
  const stroke = powerWatts > 1100 ? '#f43f5e' : powerWatts > 600 ? '#f59e0b' : '#10b981';

  return `
    <div style="position:relative;width:120px;height:120px;flex-shrink:0;display:grid;place-items:center;">
      <svg width="120" height="120" viewBox="0 0 120 120" style="transform:rotate(-90deg);">
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--glass-border-strong)" stroke-width="10" />
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="${stroke}" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
          style="transition: stroke-dashoffset 320ms ease;" />
      </svg>
      <div style="position:absolute;text-align:center;">
        <div class="mono" style="font-size:20px;font-weight:800;line-height:1;">${Math.round(powerWatts)}</div>
        <div style="font-size:10px;font-weight:700;color:var(--text-muted);letter-spacing:0.06em;">WATTS</div>
      </div>
    </div>
  `;
}

export function renderMonitorView(state, activeSceneId = null) {
  const model = PREMISE_MODELS[state.premiseModel];
  const zones = state.customZones[state.premiseModel] || model.zones;
  const scenes = model.scenes || [];
  const t = state.telemetry;
  const acOn = state.actuators.find((a) => a.id === 'inverterAc')?.state;
  const nightGuard = state.actuators.find((a) => a.id === 'nightGuard')?.state;
  const sirenOn = state.actuators.find((a) => a.id === 'alarmSiren')?.state;
  const onlineActive = state.connection.onlineRelayActive || state.connection.mqttConnected;
  const espLinked = state.connection.espCamConnected;
  const streamActive = state.connection.espCamStreamActive;
  const activeMode = !acOn ? 'off' : (state.acMode || 'cool');
  const timeSlot = getTimeSlot();
  const cloudCamUrl = `${(state.cloud.relayBaseUrl || '').trim().replace(/\/+$/, '')}/api/camera?device=${encodeURIComponent(state.cloud.deviceId || 'lab4-node-01')}&t=${Math.floor(Date.now() / 3000)}`;
  const hudFallbackSrc = captureHudSnapshot(t, state.facilityName, `Live Stream · ${t.lastSource}`);
  const liveCamSrc = streamActive
    ? onlineTelemetry.getEspCamStreamUrl()
    : (onlineActive ? cloudCamUrl : hudFallbackSrc);

  return `
    ${sirenOn ? `
      <div class="glass" style="padding:12px 16px;display:flex;align-items:center;justify-content:space-between;border-color:var(--danger);background:var(--danger-soft);">
        <strong style="color:var(--danger);">Active Security / Hazard Alarm Triggered</strong>
        <button class="btn btn-danger btn-sm" data-action="silence-siren">Silence Siren</button>
      </div>
    ` : ''}

    <!-- 1. ONE-TAP SCENES STRIP (Apple Home / Savant + Auto Time Scheduler) -->
    <section>
      <div class="section-head" style="margin-bottom:10px;">
        <h2 class="section-title">${iconSvg('sparkle', 17)} Quick Scenes</h2>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12px;color:var(--text-muted);">${timeSlot.label}</span>
          <button class="filter-pill ${state.autoSceneByTime ? 'active' : ''}" data-action="toggle-auto-scene" title="Automatically switch scenes based on time of day">
            ${state.autoSceneByTime ? '● Auto by Time: ON' : '○ Auto by Time: OFF'}
          </button>
        </div>
      </div>
      <div class="scenes-strip">
        ${scenes.map((sc) => `
          <button class="scene-pill ${activeSceneId === sc.id ? 'active' : ''}" data-action="apply-scene" data-scene="${sc.id}">
            <span class="icon-badge ${sc.tint}">${iconSvg(sc.icon, 18)}</span>
            <div>
              <div class="scene-name">${sc.label}</div>
              <div class="scene-desc">${sc.desc}</div>
            </div>
          </button>
        `).join('')}
      </div>
    </section>

    <!-- 2. BENTO HERO: Desktop = 3-Col (Climate | Energy | Camera) | Mobile = Climate -> Camera -> Energy -->
    <section class="bento-hero">
      <!-- Compact Nest / Ecobee Radial Climate Dial + Vitals Under Steppers -->
      <div class="glass glass-card climate-card bento-climate mode-${activeMode}" style="padding:16px 18px;">
        <div class="section-head" style="width:100%;margin-bottom:4px;">
          <h3 class="section-title">${iconSvg('thermometer', 17)} Climate &amp; Vitals</h3>
          <span class="chip ${acOn ? 'chip-ok' : ''}">${acOn ? activeMode.toUpperCase() : 'STANDBY'}</span>
        </div>

        <div class="dial-wrap">
          ${renderThermostatDialSvg(state.targetTemp, activeMode)}
          <div class="dial-center">
            <span class="dial-mode-label">${acOn ? (activeMode === 'heat' ? 'Heating to' : activeMode === 'eco' ? 'Eco Target' : 'Cooling to') : 'Thermostat Off'}</span>
            <span class="dial-target mono">${state.targetTemp.toFixed(1)}°</span>
            <span class="dial-ambient">Inside ${t.temp.toFixed(1)}°C · ${t.hum.toFixed(0)}%</span>
          </div>
        </div>

        <div class="dial-steppers">
          <button class="dial-btn" data-action="temp-down" aria-label="Decrease target temperature">−</button>
          <div class="pill-row">
            ${[
              { id: 'cool', label: 'Cool' },
              { id: 'heat', label: 'Heat' },
              { id: 'eco', label: 'Eco' },
              { id: 'off', label: 'Off' }
            ].map((m) => `
              <button class="filter-pill ${activeMode === m.id ? 'active' : ''}" data-action="set-ac-mode" data-mode="${m.id}">
                ${m.label}
              </button>
            `).join('')}
          </div>
          <button class="dial-btn" data-action="temp-up" aria-label="Increase target temperature">+</button>
        </div>

        <!-- Sensor Details Integrated Under Climate Controls -->
        <div class="climate-vitals-grid">
          <button class="vital-mini" data-action="go-view" data-view="sensors">
            <span class="icon-badge ${t.gas > 350 ? 'rose' : 'emerald'}" style="width:26px;height:26px;">${iconSvg('wind', 13)}</span>
            <div>
              <div class="vital-mini-lbl">Air / Gas</div>
              <div class="vital-mini-val">${Math.round(t.gas)} ppm</div>
            </div>
          </button>
          <button class="vital-mini" data-action="go-view" data-view="cloud">
            <span class="icon-badge ${t.battPct < 25 ? 'amber' : 'cyan'}" style="width:26px;height:26px;">${iconSvg('activity', 13)}</span>
            <div>
              <div class="vital-mini-lbl">UPS</div>
              <div class="vital-mini-val">${Math.round(t.battPct)}%</div>
            </div>
          </button>
          <button class="vital-mini" data-action="toggle-actuator" data-id="nightGuard">
            <span class="icon-badge ${nightGuard ? 'indigo' : 'amber'}" style="width:26px;height:26px;">${iconSvg('shield', 13)}</span>
            <div>
              <div class="vital-mini-lbl">Guard</div>
              <div class="vital-mini-val">${sirenOn ? 'ALERT' : nightGuard ? 'Armed' : 'Off'}</div>
            </div>
          </button>
          <button class="vital-mini" data-action="go-view" data-view="cloud">
            <span class="icon-badge ${espLinked || t.sparkOnline || onlineActive ? 'emerald' : 'violet'}" style="width:26px;height:26px;">${iconSvg('cpu', 13)}</span>
            <div>
              <div class="vital-mini-lbl">ESP/Cloud</div>
              <div class="vital-mini-val">${t.sparkOnline ? 'Spark' : espLinked ? 'ESP' : onlineActive ? 'Cloud' : 'Link'}</div>
            </div>
          </button>
        </div>
      </div>

      <!-- Energy & Grid (2nd on Desktop, 3rd on Mobile) -->
      <div class="glass glass-card bento-energy" style="display:flex;flex-direction:column;justify-content:space-between;padding:16px 18px;">
        <div class="section-head" style="margin-bottom:4px;">
          <h3 class="section-title">${iconSvg('zap', 17)} Energy &amp; Grid</h3>
          <span class="chip ${t.voltage > 252 ? 'chip-danger' : 'chip-ok'}">${t.voltage > 252 ? 'SURGE' : 'STABLE'}</span>
        </div>

        <div class="energy-ring-wrap">
          ${renderEnergyRingSvg(t.power)}
          <div class="energy-stats">
            <div class="energy-stat-row">
              <span style="color:var(--text-secondary);">Mains AC</span>
              <strong class="mono">${t.voltage.toFixed(1)} V</strong>
            </div>
            <div class="energy-stat-row">
              <span style="color:var(--text-secondary);">Load Current</span>
              <strong class="mono">${t.current.toFixed(2)} A</strong>
            </div>
            <div class="energy-stat-row">
              <span style="color:var(--text-secondary);">Today Total</span>
              <strong class="mono">${t.energyKwh.toFixed(2)} kWh</strong>
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid var(--glass-border);">
          <span style="font-size:12px;color:var(--text-secondary);">
            ${t.power < 350 ? '14% below daily baseline' : 'Peak draw — Eco mode recommended'}
          </span>
          <button class="btn btn-sm btn-ok" data-action="optimize-eco">Optimize</button>
        </div>
      </div>

      <!-- ESP32-CAM Live + AI Vision Overlay (Motion Boxes + COCO-SSD + Timestamp HUD) -->
      <div class="glass glass-card bento-camera" style="display:flex;flex-direction:column;justify-content:space-between;padding:16px 18px;">
        <div class="section-head" style="margin-bottom:8px;">
          <h3 class="section-title">
            ${iconSvg('camera', 17)} ESP32-CAM AI
            <span id="camAiDetBadge" class="chip chip-ok" style="font-size:10px;padding:2px 7px;">0 det</span>
          </h3>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="btn btn-sm ${streamActive ? 'btn-ok' : ''}" data-action="espcam-toggle-stream" title="Start live ESP32-CAM MJPEG + Spark telemetry">
              ${streamActive ? '● Live' : 'Live'}
            </button>
            <button class="btn btn-sm ${state.connection.espCamFlashOn ? 'btn-warn' : ''}" data-action="espcam-toggle-flash">Flash</button>
            <button class="btn btn-primary btn-sm" data-action="capture-snapshot">Snap</button>
          </div>
        </div>

        <div class="cam-frame">
          <img id="camLiveImg" crossorigin="anonymous" src="${liveCamSrc}" alt="Live ESP32-CAM Feed" onerror="this.onerror=null;this.src='${hudFallbackSrc}';" />
          <canvas id="camAiCanvas" width="320" height="180"></canvas>
        </div>

        <div class="cam-ai-bar">
          <label><input type="checkbox" ${state.cameraAi.motionBoxes ? 'checked' : ''} data-action="cam-ai-toggle" data-key="motionBoxes" /> Motion</label>
          <label><input type="checkbox" ${state.cameraAi.neuralObj ? 'checked' : ''} data-action="cam-ai-toggle" data-key="neuralObj" /> Neural AI</label>
          <label><input type="checkbox" ${state.cameraAi.autoSnap ? 'checked' : ''} data-action="cam-ai-toggle" data-key="autoSnap" /> Auto-Snap</label>
          <label><input type="checkbox" ${state.cameraAi.timestamp ? 'checked' : ''} data-action="cam-ai-toggle" data-key="timestamp" /> HUD</label>
          <span style="margin-left:auto;color:${t.sparkOnline ? 'var(--ok)' : 'var(--text-muted)'};">Spark: <strong>${t.sparkOnline ? 'LIVE' : 'Standby'}</strong></span>
        </div>
      </div>
    </section>

    <!-- 3. LIVE HARDWARE SENSORS BAR (Distance <20cm Alarm, PIR, LDR Light, Radar, Door Reed) -->
    <section>
      <div class="section-head" style="margin-bottom:10px;">
        <h2 class="section-title">${iconSvg('sensors', 17)} Live Hardware Sensors</h2>
        <span style="font-size:12px;color:var(--text-muted);">Source: <strong class="mono">${t.lastSource}</strong></span>
      </div>
      <div class="grid-4" style="grid-template-columns:repeat(auto-fit, minmax(175px, 1fr));">
        <!-- Ultrasonic Distance with <20cm Proximity Alarm -->
        <div class="glass" style="padding:14px 16px;border-radius:18px;border-color:${t.distance > 0 && t.distance < 20 ? 'var(--danger)' : 'var(--glass-border)'};background:${t.distance > 0 && t.distance < 20 ? 'var(--danger-soft)' : 'var(--glass-bg)'};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Distance (HC-SR04)</span>
            <span class="chip ${t.distance > 0 && t.distance < 20 ? 'chip-danger' : 'chip-ok'}">${t.distance > 0 && t.distance < 20 ? '<20cm ALARM' : 'SAFE'}</span>
          </div>
          <div class="mono" style="font-size:24px;font-weight:800;margin-top:6px;">${t.distance > 0 ? t.distance.toFixed(1) : '--'} <span style="font-size:12px;font-weight:600;">cm</span></div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">Breach threshold: &lt; 20 cm</div>
        </div>

        <!-- PIR Motion Sensor -->
        <div class="glass" style="padding:14px 16px;border-radius:18px;border-color:${t.pir ? 'var(--danger)' : 'var(--glass-border)'};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">PIR Motion</span>
            <span class="chip ${t.pir ? 'chip-danger' : 'chip-ok'}">${t.pir ? 'MOTION' : 'CLEAR'}</span>
          </div>
          <div class="mono" style="font-size:22px;font-weight:800;margin-top:6px;color:${t.pir ? 'var(--danger)' : 'var(--text-primary)'};">${t.pir ? 'DETECTED' : 'CLEAR'}</div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">HC-SR501 IR · Pin D3</div>
        </div>

        <!-- LDR Ambient Light Sensor -->
        <div class="glass" style="padding:14px 16px;border-radius:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">LDR Light</span>
            <span class="chip">${t.lightPct > 0 ? 'AUTO DIM' : 'AMBIENT'}</span>
          </div>
          <div class="mono" style="font-size:24px;font-weight:800;margin-top:6px;">${t.lightPct > 0 ? `${t.lightPct}%` : (t.lightLux > 0 ? `${t.lightLux} lx` : '--')}</div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">Pin A7 · Light Dimmer A4</div>
        </div>

        <!-- Microwave Radar & Door Reed -->
        <div class="glass" style="padding:14px 16px;border-radius:18px;border-color:${t.radar || t.door ? 'var(--warn)' : 'var(--glass-border)'};">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Radar &amp; Door</span>
            <span class="chip ${t.radar || t.door ? 'chip-warn' : 'chip-ok'}">${t.radar ? 'RADAR' : t.door ? 'OPEN' : 'SECURE'}</span>
          </div>
          <div class="mono" style="font-size:20px;font-weight:800;margin-top:6px;">${t.radar ? 'ACTIVE' : 'QUIET'} · ${t.door ? 'OPEN' : 'SHUT'}</div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">RCWL-0516 A2 · Reed D5</div>
        </div>
      </div>
    </section>

    <!-- 4. SPATIAL ROOMS BENTO (Tap any room for Bubble-Card Popup Drawer!) -->
    <section>
      <div class="section-head" style="margin-bottom:10px;">
        <h2 class="section-title">${iconSvg('layers', 17)} ${model.shortName} Zones</h2>
        <span style="font-size:12px;color:var(--text-muted);">Tap any zone to open its quick-control drawer</span>
      </div>
      <div class="rooms-bento">
        ${zones.map((z) => {
          const zoneAlert = (t.gas > 350 && z.sensors.includes('mq2')) || (t.pir === 1 && (z.sensors.includes('hcsr501') || z.sensors.includes('rcwl0516')));
          const zActIds = z.actuators || [];
          const activeDevices = state.actuators.filter((a) => zActIds.includes(a.id) && a.state).length;
          return `
            <div class="room-tile ${zoneAlert ? 'alerting' : ''}" data-action="open-room-drawer" data-zone="${z.id}">
              <div class="room-tile-top">
                <span class="icon-badge ${z.tint || 'cyan'}">${iconSvg(z.icon || 'home', 19)}</span>
                <span class="chip ${zoneAlert ? 'chip-danger' : 'chip-ok'}">${zoneAlert ? 'ALERT' : z.clearance}</span>
              </div>
              <div>
                <h3 class="room-tile-name">${z.name}</h3>
                <div class="room-tile-meta">
                  ${z.sensors.includes('dht22') ? `${t.temp.toFixed(1)}°C · ` : ''}
                  ${z.sensors.includes('mq2') ? `${Math.round(t.gas)} ppm · ` : ''}
                  ${z.sensors.includes('zmpt101b') ? `${Math.round(t.power)}W · ` : ''}
                  ${activeDevices} active
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--text-muted);">
                <span>${z.sensors.length} sensors</span>
                <span style="display:inline-flex;align-items:center;gap:3px;color:var(--accent);font-weight:600;">
                  Controls ${iconSvg('chevronRight', 13)}
                </span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    <!-- 5. ILLUMINATING QUICK DEVICE TILES (Apple Home / Mushroom Style) -->
    <section>
      <div class="section-head" style="margin-bottom:10px;">
        <h2 class="section-title">${iconSvg('power', 17)} Quick Devices</h2>
        <button class="btn btn-sm" data-action="go-view" data-view="controls">All Automations &amp; Rules →</button>
      </div>
      <div class="device-tiles-grid">
        ${state.actuators.slice(0, 8).map((a) => `
          <button class="device-tile ${a.state ? 'is-on' : ''}" data-action="toggle-actuator" data-id="${a.id}">
            <span class="icon-badge ${a.tint || 'cyan'}">${iconSvg(a.icon || 'power', 18)}</span>
            <div>
              <div class="device-tile-name">${a.short || a.name}</div>
              <div class="device-tile-state">${a.state ? (a.onLabel || 'On') : (a.offLabel || 'Off')}</div>
            </div>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}
