/**
 * PREDESIGNED GROUPED SENSOR UI TEMPLATES — Sanctuary OS v2.5
 * Modular, visually rich glassmorphic UI cards that dynamically compose Home
 * based on the active board's confirmed sensors:
 *  1. Grouped Climate & Temperature Comparison (DHT11 + DHT22 + LM35 + Humidity in ONE card)
 *  2. Radar, Distance & Motion Spatial Card (Animated Polar Radar Sweep OR Simple Compact mode)
 *  3. Animated Day/Night Ambient Light Card (LDR / BH1750 reacting to brightness & time of day)
 *  4. Rotary Knob, IR & Buzzer Add-On Card (for multifunction shields & manual inputs)
 */

import { iconSvg } from '../utils/icons.js';

/** 1. GROUPED CLIMATE & TEMPERATURE COMPARISON CARD */
export function renderGroupedClimateComparisonCard(state) {
  const t = state.telemetry;
  const dyn = state.dynamicChannels || {};
  const hasLm35 = dyn.lm35 !== undefined;
  const hasDht = t.hum > 0 || dyn.hum !== undefined || (state.boardConfig?.confirmedSensors || []).some((s) => /dht/i.test(s));

  const lmVal = hasLm35 ? Number(dyn.lm35.value) : null;
  const lmValid = lmVal !== null && !Number.isNaN(lmVal) && lmVal > -10 && lmVal <= 55;

  const sensors = [
    { name: 'Digital (DHT)', val: t.temp > 0 ? `${t.temp.toFixed(1)}°C` : '--', sub: t.hum > 0 ? `${t.hum.toFixed(0)}% RH` : '1-Wire Probe', active: t.temp > 0 && t.temp <= 55 },
    { name: 'Analog (LM35)', val: lmValid ? `${lmVal.toFixed(1)}°C` : '--', sub: lmVal !== null && !lmValid ? 'Check Pin / Floating' : '10mV / °C', active: lmValid },
    { name: 'Humidity', val: t.hum > 0 ? `${t.hum.toFixed(1)}%` : '--', sub: t.hum > 70 ? 'Humid' : t.hum > 0 ? 'Comfort' : 'Awaiting', active: hasDht && t.hum > 0 }
  ];

  return `
    <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h3 class="section-title">${iconSvg('thermometer', 17)} Temperature &amp; Humidity</h3>
          <p class="section-sub">Side-by-side thermal sensor readings</p>
        </div>
        <span class="chip chip-ok">CLIMATE</span>
      </div>
      <div class="grid-3" style="gap:10px;">
        ${sensors.map((s) => `
          <div style="padding:12px 13px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid ${s.active ? 'var(--accent)' : 'var(--glass-border)'};">
            <div style="font-size:10.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">${s.name}</div>
            <div class="mono" style="font-size:21px;font-weight:800;margin-top:4px;">${s.val}</div>
            <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${s.sub}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/** 2. RADAR, DISTANCE & MOTION CARD (Polar Radar Template OR Simple Template) */
export function renderRadarSpatialCard(state) {
  const t = state.telemetry;
  const mode = state.boardConfig?.radarTemplate || 'radar'; // 'radar' | 'simple'
  const breach = t.distance > 0 && t.distance < 20;
  const hasMotion = Boolean(t.pir || t.radar);
  // Map distance (0..200cm) into radar radius (14..68px)
  const distNorm = t.distance > 0 ? Math.min(1, t.distance / 200) : 0.6;
  const blipR = 14 + distNorm * 54;
  const angleDeg = t.pir && t.radar ? -35 : t.pir ? -58 : t.radar ? -15 : -90;
  const rad = (angleDeg * Math.PI) / 180;
  const bx = 85 + Math.cos(rad) * blipR;
  const by = 85 + Math.sin(rad) * blipR;
  const dirLabel = t.pir && t.radar ? 'FRONT-NE (Dual Lock)' : t.pir ? 'FRONT-NW (PIR IR)' : t.radar ? 'EAST-WIDE (Doppler)' : 'CENTER (Clear)';

  return `
    <div class="glass glass-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;border-color:${breach ? 'var(--danger)' : 'var(--glass-border)'};">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h3 class="section-title">${iconSvg('sensors', 17)} Proximity, PIR &amp; Radar</h3>
          <p class="section-sub">${mode === 'radar' ? `Direction: ${dirLabel}` : 'Compact numeric template'}</p>
        </div>
        <div style="display:flex;gap:5px;">
          <button class="filter-pill ${mode === 'radar' ? 'active' : ''}" data-action="set-radar-template" data-mode="radar">Radar</button>
          <button class="filter-pill ${mode === 'simple' ? 'active' : ''}" data-action="set-radar-template" data-mode="simple">Simple</button>
        </div>
      </div>

      ${mode === 'radar' ? `
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
          <!-- Animated Polar Radar Scope -->
          <div class="radar-scope ${breach || hasMotion ? 'alert' : ''}">
            <svg width="170" height="170" viewBox="0 0 170 170">
              <circle cx="85" cy="85" r="72" fill="rgba(6, 182, 212, 0.08)" stroke="rgba(6, 182, 212, 0.3)" stroke-width="1" />
              <circle cx="85" cy="85" r="48" fill="none" stroke="rgba(6, 182, 212, 0.25)" stroke-dasharray="3 3" />
              <circle cx="85" cy="85" r="24" fill="none" stroke="${breach ? '#f43f5e' : 'rgba(6, 182, 212, 0.35)'}" stroke-width="1.2" />
              <line x1="85" y1="13" x2="85" y2="157" stroke="rgba(6, 182, 212, 0.18)" />
              <line x1="13" y1="85" x2="157" y2="85" stroke="rgba(6, 182, 212, 0.18)" />
              <!-- Direction Sector Wedge -->
              <path d="M85,85 L${bx.toFixed(1)},${by.toFixed(1)}" stroke="${breach || hasMotion ? '#f43f5e' : '#10b981'}" stroke-width="2" stroke-dasharray="3 2" />
              <!-- Target Blip -->
              <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${breach || hasMotion ? 6.5 : 4.5}" fill="${breach || hasMotion ? '#f43f5e' : '#10b981'}" />
            </svg>
            <div class="radar-sweep"></div>
          </div>

          <div style="flex:1;min-width:140px;display:flex;flex-direction:column;gap:8px;">
            <div style="padding:10px 12px;border-radius:14px;background:${breach ? 'var(--danger-soft)' : 'var(--glass-bg-soft)'};border:1px solid ${breach ? 'var(--danger)' : 'var(--glass-border)'};">
              <div style="font-size:10px;font-weight:700;color:var(--text-muted);">DISTANCE (HC-SR04)</div>
              <div class="mono" style="font-size:22px;font-weight:800;">${t.distance > 0 ? `${t.distance.toFixed(1)} cm` : '-- cm'}</div>
              <div style="font-size:10.5px;color:${breach ? 'var(--danger)' : 'var(--ok)'};font-weight:700;">${breach ? '⚠ BREACH (<20cm)' : 'Safe Zone (>20cm)'}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="chip ${t.pir ? 'chip-danger' : 'chip-ok'}">PIR: ${t.pir ? 'MOTION' : 'CLEAR'}</span>
              <span class="chip ${t.radar ? 'chip-warn' : 'chip-ok'}">Radar: ${t.radar ? 'ACTIVE' : 'QUIET'}</span>
              <span class="chip ${t.door ? 'chip-warn' : ''}">Door: ${t.door ? 'OPEN' : 'SHUT'}</span>
            </div>
          </div>
        </div>
      ` : `
        <div class="grid-2" style="gap:10px;">
          <div style="padding:12px 14px;border-radius:14px;background:${breach ? 'var(--danger-soft)' : 'var(--glass-bg-soft)'};border:1px solid var(--glass-border);">
            <div style="font-size:10.5px;color:var(--text-muted);font-weight:700;">DISTANCE</div>
            <div class="mono" style="font-size:22px;font-weight:800;">${t.distance > 0 ? `${t.distance.toFixed(1)} cm` : '--'}</div>
          </div>
          <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:10.5px;color:var(--text-muted);font-weight:700;">PIR / RADAR</div>
            <div class="mono" style="font-size:16px;font-weight:800;margin-top:4px;">${t.pir ? 'MOTION' : 'CLEAR'} · ${t.radar ? 'RADAR' : 'QUIET'}</div>
          </div>
        </div>
      `}
    </div>
  `;
}

/** 3. ANIMATED DAY / NIGHT AMBIENT LIGHT CARD (LDR / BH1750 + Time of Day) */
export function renderAmbientLightCard(state) {
  const t = state.telemetry;
  const dyn = state.dynamicChannels || {};
  const hr = new Date().getHours();
  const isDayClock = hr >= 6 && hr < 18;
  const ldrPct = t.lightPct > 0 ? t.lightPct : (dyn.ldr ? Math.min(100, Math.round((Number(dyn.ldr.value) / 1023) * 100)) : (isDayClock ? 72 : 18));
  const skyMode = ldrPct >= 55 ? 'day' : ldrPct >= 25 ? 'dusk' : 'night';
  const orbY = 78 - (ldrPct / 100) * 56; // Sun rises higher as brightness increases!

  return `
    <div class="glass glass-card light-sky-card sky-${skyMode}" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;position:relative;overflow:hidden;">
      <div class="section-head" style="margin-bottom:0;position:relative;z-index:2;">
        <div>
          <h3 class="section-title">${skyMode === 'night' ? iconSvg('moon', 17) : iconSvg('sun', 17)} Ambient Light &amp; Sky (LDR)</h3>
          <p class="section-sub">${skyMode === 'day' ? 'Bright Daylight' : skyMode === 'dusk' ? 'Twilight / Dim Indoor' : 'Night / Dark Room'}</p>
        </div>
        <span class="chip">${ldrPct}%</span>
      </div>

      <!-- Animated Sky Horizon with Sun / Moon Orb -->
      <div class="sky-stage sky-${skyMode}">
        <div class="sky-stars" style="opacity:${skyMode === 'night' ? 0.9 : skyMode === 'dusk' ? 0.35 : 0};"></div>
        <div class="sky-orb ${skyMode === 'night' ? 'moon' : 'sun'}" style="top:${orbY.toFixed(0)}%;left:${(18 + ldrPct * 0.62).toFixed(0)}%;"></div>
        <div class="sky-horizon">
          <span class="mono" style="font-size:18px;font-weight:800;color:#fff;">${ldrPct}% Brightness</span>
          <span class="mono" style="font-size:11px;color:rgba(255,255,255,0.8);">LDR Raw: ${dyn.ldr?.value ?? t.lightLux ?? '--'}</span>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--text-secondary);">
        <span>Clock: ${isDayClock ? 'Daytime' : 'Nighttime'} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
        <button class="btn btn-sm" data-action="toggle-actuator" data-id="floodlights">Toggle Room Light</button>
      </div>
    </div>
  `;
}

/** 4. ROTARY KNOB, IR & BUZZER ADD-ON CARD (Multifunction Shields) */
export function renderShieldControlsCard(state) {
  const dyn = state.dynamicChannels || {};
  const rotaryPct = Number(dyn.rotary?.value ?? state.telemetry.lightPct ?? 0);
  const irActive = dyn.ir?.alert || false;
  const c = 2 * Math.PI * 36;
  const off = c * (1 - Math.max(0, Math.min(100, rotaryPct)) / 100);

  return `
    <div class="glass glass-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h3 class="section-title">${iconSvg('sliders', 17)} Rotary Dial, IR &amp; Buzzer</h3>
          <p class="section-sub">Interactive shield controls &amp; tactile feedback</p>
        </div>
        <span class="chip ${irActive ? 'chip-warn' : 'chip-ok'}">IR: ${irActive ? 'SIGNAL' : 'IDLE'}</span>
      </div>

      <div style="display:flex;align-items:center;gap:16px;">
        <div style="position:relative;width:92px;height:92px;display:grid;place-items:center;flex-shrink:0;">
          <svg width="92" height="92" viewBox="0 0 92 92" style="transform:rotate(-90deg);">
            <circle cx="46" cy="46" r="36" fill="none" stroke="var(--glass-border-strong)" stroke-width="8" />
            <circle cx="46" cy="46" r="36" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" style="transition:stroke-dashoffset 220ms ease;" />
          </svg>
          <span class="mono" style="position:absolute;font-size:15px;font-weight:800;">${rotaryPct}%</span>
        </div>

        <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:12px;color:var(--text-secondary);">Twist your board's rotary knob to adjust live percentage, or test the onboard buzzer &amp; RGB LED:</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-action="board-test-beep">🔔 Test Buzzer</button>
            <button class="btn btn-sm" data-action="toggle-actuator" data-id="floodlights">💡 RGB Light</button>
            <button class="btn btn-sm" data-action="toggle-actuator" data-id="exhaustFan">🌀 Relay</button>
          </div>
        </div>
      </div>
    </div>
  `;
}
