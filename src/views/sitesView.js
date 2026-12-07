/**
 * My Sites View — Interactive Round Earth Globe + Multi-Project Hosting + Live GPS Zoom
 * Starts with a rotating 3D-style Round Earth with live site pins; clicking any project
 * smoothly zooms into its real Google Maps GPS coordinates and launches its Monitor!
 */

import { PREMISE_MODELS } from '../data/premiseModels.js';
import { BOARD_PROFILES } from '../data/boardProfiles.js';
import { iconSvg } from '../utils/icons.js';

let globeAnimId = null;
let globeRot = 0.55; // radians centered near East Africa by default

export function startEarthGlobeAnimation(sites = [], focusedSite = null) {
  if (globeAnimId) cancelAnimationFrame(globeAnimId);
  const canvas = document.getElementById('earthGlobeCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function project(latDeg, lngDeg, rot, cx, cy, r) {
    const lat = (latDeg * Math.PI) / 180;
    const lng = (lngDeg * Math.PI) / 180 - rot;
    const cosLat = Math.cos(lat);
    const x = Math.sin(lng) * cosLat;
    const y = -Math.sin(lat);
    const z = Math.cos(lng) * cosLat;
    return { sx: cx + x * r, sy: cy + y * r, visible: z > -0.05, z };
  }

  function draw() {
    if (!document.getElementById('earthGlobeCanvas')) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.42;

    ctx.clearRect(0, 0, w, h);

    // Subtle atmospheric outer halo
    const halo = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.18);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Ocean sphere gradient
    const ocean = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    ocean.addColorStop(0, '#0ea5e9');
    ocean.addColorStop(0.55, '#0369a1');
    ocean.addColorStop(1, '#082f49');
    ctx.fillStyle = ocean;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Clip to sphere for lat/lng graticule & landmass blobs
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Latitude & Longitude grid lines
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.lineWidth = 1;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lng = -180; lng <= 180; lng += 8) {
        const p = project(lat, lng, globeRot, cx, cy, r);
        if (p.visible) {
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
    for (let lng = -180; lng < 180; lng += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 8) {
        const p = project(lat, lng, globeRot, cx, cy, r);
        if (p.visible) {
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    // Stylized glowing continent clusters (Africa, Europe, Asia, Americas, Australia)
    const continents = [
      { lat: 5, lng: 22, rx: 32, ry: 42 },   // Africa
      { lat: 48, lng: 15, rx: 24, ry: 16 },  // Europe
      { lat: 34, lng: 92, rx: 46, ry: 30 },  // Asia
      { lat: 38, lng: -98, rx: 36, ry: 26 }, // N America
      { lat: -16, lng: -58, rx: 22, ry: 32 },// S America
      { lat: -25, lng: 134, rx: 20, ry: 15 } // Australia
    ];
    continents.forEach((c) => {
      const p = project(c.lat, c.lng, globeRot, cx, cy, r);
      if (p.visible) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.34)';
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, c.rx * (0.55 + p.z * 0.45), c.ry * (0.55 + p.z * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    ctx.restore();

    // Specular rim
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Plot live project pins on the Round Earth
    const pulse = (Math.sin(Date.now() / 320) + 1) * 0.5;
    sites.forEach((s) => {
      const p = project(Number(s.lat) || 0, Number(s.lng) || 0, globeRot, cx, cy, r);
      if (!p.visible) return;
      const isFocused = focusedSite && focusedSite.id === s.id;
      ctx.strokeStyle = isFocused ? '#f59e0b' : '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 6 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isFocused ? '#fbbf24' : '#10b981';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(s.name, p.sx + 9, p.sy + 4);
    });

    // Smooth spin or gently ease toward focused site's longitude
    if (focusedSite) {
      const targetRot = ((Number(focusedSite.lng) || 0) * Math.PI) / 180;
      globeRot += (targetRot - globeRot) * 0.08;
    } else {
      globeRot += 0.0045;
    }

    globeAnimId = requestAnimationFrame(draw);
  }

  globeAnimId = requestAnimationFrame(draw);
}

export function renderSitesView(state, sitesUi = {}) {
  const sites = state.sites || [];
  const zoomedSite = sitesUi.zoomedSiteId ? sites.find((s) => s.id === sitesUi.zoomedSiteId) : null;

  return `
    <section class="grid-2" style="grid-template-columns: 1.15fr 1fr; align-items: start;">
      <!-- LEFT: ROUND EARTH GLOBE -> ZOOMS INTO GOOGLE MAPS ON SITE CLICK -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h2 class="section-title">🌍 My Sites — Live Global Telemetry Map</h2>
            <p class="section-sub">
              ${zoomedSite
                ? `Zoomed to <strong>${zoomedSite.name}</strong> (${Number(zoomedSite.lat).toFixed(4)}, ${Number(zoomedSite.lng).toFixed(4)})`
                : 'Spinning Earth overview — click any project to zoom into its GPS location & launch Monitor'}
            </p>
          </div>
          ${zoomedSite ? `
            <div style="display:flex;gap:7px;">
              <button class="btn btn-sm" data-action="site-back-globe">🌍 Back to Earth</button>
              <button class="btn btn-primary btn-sm" data-action="site-launch-monitor" data-id="${zoomedSite.id}">🚀 Launch Monitor</button>
            </div>
          ` : `<span class="chip chip-ok">${sites.length} Hosted Sites</span>`}
        </div>

        ${zoomedSite ? `
          <div style="border-radius:18px;overflow:hidden;border:1px solid var(--glass-border);height:340px;background:#071224;animation:popUp 300ms ease;">
            <iframe
              title="Google Map Location for ${zoomedSite.name}"
              width="100%"
              height="100%"
              style="border:0;"
              loading="lazy"
              referrerpolicy="no-referrer-when-downgrade"
              src="https://maps.google.com/maps?q=${encodeURIComponent(`${zoomedSite.lat},${zoomedSite.lng}`)}&z=16&output=embed"
            ></iframe>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--text-secondary);">
            <span>📍 <strong>${zoomedSite.place || 'GPS Pin'}</strong> · <span class="mono">${Number(zoomedSite.lat).toFixed(5)}, ${Number(zoomedSite.lng).toFixed(5)}</span></span>
            <a class="btn btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${zoomedSite.lat},${zoomedSite.lng}">Open in Google Maps ↗</a>
          </div>
        ` : `
          <div style="display:grid;place-items:center;padding:8px 0;background:radial-gradient(circle at center, rgba(14,165,233,0.12), transparent 70%);border-radius:18px;">
            <canvas id="earthGlobeCanvas" width="460" height="330" style="max-width:100%;height:auto;"></canvas>
          </div>
        `}
      </div>

      <!-- RIGHT: HOSTED PROJECTS LIST + CREATE NEW PROJECT -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="glass glass-card">
          <div class="section-head" style="margin-bottom:10px;">
            <h3 class="section-title">📍 Your Hosted Projects</h3>
            <span style="font-size:11.5px;color:var(--text-muted);">Click to zoom &amp; open</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            ${sites.map((s) => {
              const m = PREMISE_MODELS[s.premiseModel] || PREMISE_MODELS.home;
              const isActive = state.activeSiteId === s.id;
              return `
                <div class="glass" style="padding:12px 14px;border-radius:16px;border-color:${isActive ? 'var(--accent)' : 'var(--glass-border)'};display:flex;justify-content:space-between;align-items:center;gap:10px;cursor:pointer;" data-action="site-zoom" data-id="${s.id}">
                  <div>
                    <div style="font-weight:700;font-size:14px;">${m.icon} ${s.name} ${isActive ? '<span class="chip chip-ok" style="margin-left:5px;">ACTIVE</span>' : ''}</div>
                    <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${m.shortName} &bull; ${s.place || 'Custom GPS'}</div>
                    <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:2px;">GPS: ${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}</div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-primary btn-sm" data-action="site-launch-monitor" data-id="${s.id}">Open</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Create New Project / Site Form -->
        <div class="glass glass-card">
          <div class="section-head" style="margin-bottom:10px;">
            <h3 class="section-title">➕ Create New Site / Project</h3>
            <button class="btn btn-sm btn-ok" data-action="site-use-my-gps">📍 Use Live GPS</button>
          </div>
          <form id="newSiteForm" style="display:flex;flex-direction:column;gap:9px;">
            <input id="newSiteName" class="glass-input" placeholder="Project / Site Name (e.g. Jinja Solar Farm)" required />
            <div class="grid-2" style="gap:8px;">
              <select id="newSiteModel" class="glass-select">
                ${Object.values(PREMISE_MODELS).map((m) => `<option value="${m.id}">${m.icon} ${m.shortName}</option>`).join('')}
              </select>
              <select id="newSiteBoard" class="glass-select">
                ${BOARD_PROFILES.map((b) => `<option value="${b.id}">${b.name.split(' ')[0]} (${b.family})</option>`).join('')}
              </select>
            </div>
            <div class="grid-2" style="gap:8px;">
              <input id="newSiteLat" class="glass-input" placeholder="Latitude (e.g. 0.3476)" value="${sitesUi.draftLat ?? ''}" required />
              <input id="newSiteLng" class="glass-input" placeholder="Longitude (e.g. 32.6285)" value="${sitesUi.draftLng ?? ''}" required />
            </div>
            <input id="newSitePlace" class="glass-input" placeholder="City / Location label (e.g. Kampala, Uganda)" />
            <button type="submit" class="btn btn-primary">Create &amp; Pin to Earth</button>
          </form>
        </div>
      </div>
    </section>
  `;
}
