/**
 * Operations Views — Evidence Gallery, Alarm History & Engineering Reports
 */

import { PREMISE_MODELS } from '../data/premiseModels.js';

export function renderGalleryView(state) {
  return `
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🖼️ Evidence Snapshot Gallery</h2>
          <p class="section-sub">Timestamped optical + telemetry HUD captures from ESP32-CAM and intrusion interlocks</p>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-primary" data-action="capture-snapshot">📸 Capture New Snapshot</button>
          <button class="btn btn-warn" data-action="trigger-test-subject">👤 Simulate Intruder Capture</button>
        </div>
      </div>

      ${state.gallery.length === 0 ? `
        <p style="color:var(--text-secondary);text-align:center;padding:36px 0;">No snapshots yet. Click "Capture New Snapshot" above.</p>
      ` : `
        <div class="grid-3">
          ${state.gallery.map((g) => `
            <div class="glass" style="overflow:hidden;border-radius:16px;">
              <div class="cam-frame" style="border:none;border-radius:0;">
                <img src="${g.src}" alt="${g.label}" />
              </div>
              <div style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div>
                  <div style="font-weight:700;font-size:13px;">${g.label}</div>
                  <div class="mono" style="font-size:11px;color:var(--text-muted);">${g.ts}</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <a class="btn btn-sm" href="${g.src}" download="${g.id}.png">⬇️ PNG</a>
                  <button class="btn btn-sm btn-danger" data-action="delete-snap" data-id="${g.id}">✕</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </section>
  `;
}

export function renderAlarmsView(state) {
  const activeCount = state.alarms.filter((a) => a.status === 'Active').length;
  return `
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🚨 System Alarm & Event History</h2>
          <p class="section-sub">${activeCount} active alert(s) &bull; Automated rule triggers, power sags & cloud notifications</p>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-ok" data-action="ack-all-alarms">✅ Acknowledge All</button>
          <button class="btn btn-danger" data-action="silence-siren">🔇 Silence Siren</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="glass-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Category</th>
              <th>Sensor</th>
              <th>Detail</th>
              <th>Action Taken</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${state.alarms.map((a) => `
              <tr>
                <td class="mono">${a.ts}</td>
                <td><strong>${a.category}</strong></td>
                <td>${a.sensor}</td>
                <td style="color:var(--text-secondary);">${a.detail}</td>
                <td>${a.action}</td>
                <td>
                  <span class="chip ${a.status === 'Active' ? 'chip-danger' : a.status === 'Warning' ? 'chip-warn' : 'chip-ok'}">
                    ${a.status}
                  </span>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

export function renderReportsView(state, period = 'Daily') {
  const model = PREMISE_MODELS[state.premiseModel];
  const t = state.telemetry;
  const zones = state.customZones[state.premiseModel] || model.zones;

  return `
    <section class="glass glass-card no-print">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">📄 Automated Engineering Reports & Backup</h2>
          <p class="section-sub">Print-ready PDF engineering brief & full JSON configuration export/import</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['Daily', 'Weekly', 'Monthly'].map((p) => `
            <button class="filter-pill ${period === p ? 'active' : ''}" data-action="report-period" data-period="${p}">${p}</button>
          `).join('')}
          <button class="btn btn-primary" data-action="print-report">🖨️ Print / Save PDF</button>
          <button class="btn" data-action="export-json">⬇️ Export JSON</button>
        </div>
      </div>
    </section>

    <section class="report-paper">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #e2e8f0;padding-bottom:14px;margin-bottom:18px;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#4f46e5;text-transform:uppercase;">SANCTUARY OS v2 — OFFICIAL TELEMETRY BRIEF</div>
          <h2 style="margin-top:4px;">${state.facilityName} — ${period} Engineering Report</h2>
          <p style="margin:0;">Premise Profile: <strong>${model.name}</strong> &bull; Generated: ${new Date().toLocaleString()}</p>
        </div>
        <div style="text-align:right;font-family:monospace;font-size:12px;color:#475569;">
          <div>Device ID: ${state.cloud.deviceId}</div>
          <div>Source: ${t.lastSource}</div>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:18px;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">AMBIENT TEMP</div>
          <div style="font-size:20px;font-weight:800;font-family:monospace;">${t.temp.toFixed(1)} °C</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">HUMIDITY</div>
          <div style="font-size:20px;font-weight:800;font-family:monospace;">${t.hum.toFixed(1)} %</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">GAS / AIR</div>
          <div style="font-size:20px;font-weight:800;font-family:monospace;">${Math.round(t.gas)} ppm</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">GRID POWER</div>
          <div style="font-size:20px;font-weight:800;font-family:monospace;">${t.voltage.toFixed(1)} V · ${t.power.toFixed(0)} W</div>
        </div>
      </div>

      <h3>Configured Premise Zones (${zones.length})</h3>
      <ul>
        ${zones.map((z) => `<li><strong>${z.name}</strong> (${z.clearance}) — Channels: ${z.sensors.join(', ')}</li>`).join('')}
      </ul>

      <h3 style="margin-top:16px;">Recent Alarms & Interlocks (${state.alarms.length})</h3>
      <ul>
        ${state.alarms.slice(0, 6).map((a) => `<li>[${a.ts}] <strong>${a.category}</strong> (${a.sensor}): ${a.detail} → <em>${a.action}</em> (${a.status})</li>`).join('')}
      </ul>
    </section>
  `;
}
