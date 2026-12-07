/**
 * My Sites View — Real 3D Satellite Earth Orb (Globe.gl + NASA Blue Marble)
 * Clicking any project smoothly flies & zooms the 3D Earth into its GPS coordinates,
 * switches to Google Satellite view (t=k&z=17), and asks the user to open its Monitor!
 */

import { PREMISE_MODELS } from '../data/premiseModels.js';
import { BOARD_PROFILES } from '../data/boardProfiles.js';

let globeInstance = null;
let fallbackAnimId = null;
let globeScriptLoading = null;

function loadGlobeScript() {
  if (window.Globe) return Promise.resolve(true);
  if (globeScriptLoading) return globeScriptLoading;
  globeScriptLoading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/globe.gl@2.35.1/dist/globe.gl.min.js';
    s.async = true;
    const timer = setTimeout(() => resolve(false), 7000);
    s.onload = () => { clearTimeout(timer); resolve(Boolean(window.Globe)); };
    s.onerror = () => { clearTimeout(timer); resolve(false); };
    document.head.appendChild(s);
  });
  return globeScriptLoading;
}

export async function mountRealEarthOrb(sites = [], onPinClick = null) {
  const container = document.getElementById('realEarthContainer');
  if (!container) return;

  const ready = await loadGlobeScript();
  if (!document.getElementById('realEarthContainer')) return;

  if (ready && window.Globe) {
    container.innerHTML = '';
    const rectW = Math.floor(container.getBoundingClientRect().width || container.clientWidth || 320);
    const w = Math.max(260, Math.min(rectW, window.innerWidth - 44));
    const h = w < 380 ? 290 : 360;
    container.style.height = `${h}px`;

    const points = sites.map((s) => ({
      id: s.id,
      name: s.name,
      lat: Number(s.lat) || 0,
      lng: Number(s.lng) || 0,
      size: 0.45,
      color: '#34d399'
    }));

    globeInstance = window.Globe()(container)
      .width(w)
      .height(h)
      .backgroundColor('rgba(0,0,0,0)')
      .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
      .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
      .atmosphereColor('#38bdf8')
      .atmosphereAltitude(0.18)
      .pointsData(points)
      .pointAltitude(0.06)
      .pointRadius(0.65)
      .pointColor('color')
      .pointLabel((d) => `<div style="background:rgba(8,16,32,0.9);color:#fff;padding:5px 9px;border-radius:8px;font-size:12px;border:1px solid rgba(56,189,248,0.5);"><strong>${d.name}</strong><br/>${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}</div>`)
      .labelsData(points)
      .labelLat('lat')
      .labelLng('lng')
      .labelText('name')
      .labelSize(1.5)
      .labelDotRadius(0.45)
      .labelColor(() => '#f8fafc')
      .labelAltitude(0.07)
      .onPointClick((pt) => { if (onPinClick) onPinClick(pt.id); })
      .onLabelClick((pt) => { if (onPinClick) onPinClick(pt.id); });

    const controls = globeInstance.controls();
    if (controls) {
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.65;
      controls.enableZoom = true;
    }

    // Center initial camera over East Africa / first site with crisp zoom
    const first = points[0] || { lat: 0.3476, lng: 32.6285 };
    globeInstance.pointOfView({ lat: first.lat, lng: first.lng, altitude: 1.75 }, 0);
    return;
  }

  // Graceful offline fallback if CDN unreachable
  container.innerHTML = `<canvas id="earthFallbackCanvas" width="460" height="330" style="max-width:100%;height:auto;"></canvas>`;
  drawFallbackOrb(sites);
}

export function flyEarthToSite(site, onArrived) {
  if (globeInstance && site) {
    try {
      const controls = globeInstance.controls();
      if (controls) controls.autoRotate = false;
      globeInstance.pointOfView({ lat: Number(site.lat) || 0, lng: Number(site.lng) || 0, altitude: 0.28 }, 1150);
      setTimeout(() => { if (onArrived) onArrived(); }, 1200);
      return;
    } catch { /* fall through */ }
  }
  if (onArrived) onArrived();
}

function drawFallbackOrb(sites) {
  if (fallbackAnimId) cancelAnimationFrame(fallbackAnimId);
  const canvas = document.getElementById('earthFallbackCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let rot = 0.55;
  function frame() {
    if (!document.getElementById('earthFallbackCanvas')) return;
    const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.42;
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#0ea5e9'); g.addColorStop(0.6, '#0369a1'); g.addColorStop(1, '#082f49');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`Earth Orb (Offline Fallback · ${sites.length} Sites)`, cx, cy);
    rot += 0.005;
    fallbackAnimId = requestAnimationFrame(frame);
  }
  fallbackAnimId = requestAnimationFrame(frame);
}

export function renderSitesView(state, sitesUi = {}) {
  const sites = state.sites || [];
  const zoomedSite = sitesUi.zoomedSiteId ? sites.find((s) => s.id === sitesUi.zoomedSiteId) : null;
  const isFlying = Boolean(sitesUi.flyingSiteName);

  return `
    <section class="split-wide">
      <!-- LEFT: REAL 3D SATELLITE EARTH ORB -> ZOOMS TO GOOGLE SATELLITE & ASKS TO OPEN MONITOR -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h2 class="section-title">🌍 My Sites — Live 3D Satellite Earth</h2>
            <p class="section-sub">
              ${isFlying
                ? `Flying to <strong>${sitesUi.flyingSiteName}</strong>...`
                : zoomedSite
                  ? `Zoomed to <strong>${zoomedSite.name}</strong> (${Number(zoomedSite.lat).toFixed(4)}, ${Number(zoomedSite.lng).toFixed(4)})`
                  : 'Drag to spin the 3D Earth orb — click any site pin or card to zoom in'}
            </p>
          </div>
          ${zoomedSite ? `
            <button class="btn btn-sm" data-action="site-back-globe">🌍 Back to Earth Orb</button>
          ` : `<span class="chip chip-ok">${sites.length} Hosted Sites</span>`}
        </div>

        ${zoomedSite ? `
          <div style="position:relative;border-radius:18px;overflow:hidden;border:1px solid var(--glass-border);height:360px;background:#071224;animation:popUp 280ms ease;">
            <iframe
              title="Google Satellite Location for ${zoomedSite.name}"
              width="100%"
              height="100%"
              style="border:0;"
              loading="lazy"
              referrerpolicy="no-referrer-when-downgrade"
              src="https://maps.google.com/maps?q=${encodeURIComponent(`${zoomedSite.lat},${zoomedSite.lng}`)}&t=k&z=17&output=embed"
            ></iframe>

            <!-- Floating Confirmation Prompt Asking User to Open Site Monitor -->
            <div class="glass-strong" style="position:absolute;left:14px;right:14px;bottom:14px;padding:12px 15px;border-radius:16px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div>
                <div style="font-weight:800;font-size:13.5px;">Open "${zoomedSite.name}" Monitor?</div>
                <div class="mono" style="font-size:11px;color:var(--text-secondary);">📍 ${zoomedSite.place || 'GPS Pin'} · ${Number(zoomedSite.lat).toFixed(5)}, ${Number(zoomedSite.lng).toFixed(5)}</div>
              </div>
              <div style="display:flex;gap:7px;">
                <button class="btn btn-sm" data-action="site-back-globe">Stay on Earth</button>
                <button class="btn btn-primary btn-sm" data-action="site-launch-monitor" data-id="${zoomedSite.id}">🚀 Open Monitor</button>
              </div>
            </div>
          </div>
        ` : `
          <div id="realEarthContainer" style="width:100%;height:360px;border-radius:18px;overflow:hidden;display:grid;place-items:center;background:radial-gradient(circle at center, rgba(14,165,233,0.16), rgba(2,6,23,0.65));cursor:grab;">
            <span style="font-size:12.5px;color:var(--text-secondary);">Loading 3D Satellite Earth Orb...</span>
          </div>
        `}
      </div>

      <!-- RIGHT: HOSTED PROJECTS LIST + CREATE NEW PROJECT -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="glass glass-card">
          <div class="section-head" style="margin-bottom:10px;">
            <h3 class="section-title">📍 Your Hosted Projects</h3>
            <span style="font-size:11.5px;color:var(--text-muted);">Click any project to zoom in</span>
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
                  <button class="btn btn-primary btn-sm" data-action="site-zoom" data-id="${s.id}">Zoom →</button>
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
