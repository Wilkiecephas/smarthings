/**
 * Controls & Automation View — Illuminating Mushroom Actuator Tiles,
 * IF/ELSE Automation Rules Engine & WHAT-IF Stress Sandbox
 */

import { WHAT_IF_SCENARIOS } from '../data/premiseModels.js';
import { iconSvg } from '../utils/icons.js';

export function renderControlsView(state) {
  return `
    <!-- Illuminating Mushroom Actuators Grid -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">${iconSvg('sliders', 18)} Devices &amp; Actuators</h2>
          <p class="section-sub">Tap any tile to toggle instantly — dispatches live commands over HTTP Relay, MQTT &amp; WebSocket</p>
        </div>
        <button class="btn btn-danger btn-sm" data-action="silence-siren">Silence All Alarms</button>
      </div>

      <div class="device-tiles-grid">
        ${state.actuators.map((a) => `
          <button class="device-tile ${a.state ? 'is-on' : ''}" data-action="toggle-actuator" data-id="${a.id}">
            <span class="icon-badge ${a.tint || 'cyan'}">${iconSvg(a.icon || 'power', 19)}</span>
            <div style="min-width:0;">
              <div class="device-tile-name">${a.name}</div>
              <div class="device-tile-state">${a.state ? (a.onLabel || 'On') : (a.offLabel || 'Off')} · ${a.protocol}</div>
            </div>
          </button>
        `).join('')}
      </div>
    </section>

    <!-- IF/ELSE Rules + WHAT-IF Sandbox -->
    <section class="grid-2">
      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">${iconSvg('activity', 17)} IF / ELSE Automation Rules</h3>
            <p class="section-sub">Evaluated automatically on every live or simulated telemetry packet</p>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${state.rules.map((r) => `
            <div style="padding:13px 15px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <div>
                <div style="font-weight:700;font-size:13.5px;">${r.name}</div>
                <div class="mono" style="font-size:11px;color:var(--accent-text);margin-top:3px;">IF ${r.condition} → ${r.action}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Triggers this session: ${r.triggers}</div>
              </div>
              <label class="switch">
                <input type="checkbox" ${r.armed ? 'checked' : ''} data-action="toggle-rule" data-id="${r.id}" />
                <span class="switch-slider"></span>
              </label>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">${iconSvg('sparkle', 17)} WHAT-IF Stress Sandbox</h3>
            <p class="section-sub">Simulate emergencies to verify interlocks, alarms &amp; cloud alerts</p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          ${WHAT_IF_SCENARIOS.map((sc) => `
            <button class="btn btn-sm ${sc.id === 'nominal' ? 'btn-ok' : 'btn-warn'}" data-action="run-whatif" data-id="${sc.id}">
              ${sc.icon} ${sc.label}
            </button>
          `).join('')}
        </div>
        <div class="table-wrap">
          <table class="glass-table">
            <thead>
              <tr><th>Scenario</th><th>Automated Response</th></tr>
            </thead>
            <tbody>
              ${WHAT_IF_SCENARIOS.map((sc) => `
                <tr>
                  <td><strong>${sc.icon} ${sc.label}</strong></td>
                  <td style="color:var(--text-secondary);">${sc.consequence}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}
