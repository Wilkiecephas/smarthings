/**
 * Sanctuary OS v2.5 — Flagship Glassmorphic Smart Home & Premise Shell
 * Floating Glass Sidebar Rail, Friendly Greeting Header, Mobile Glass Dock,
 * One-Tap Scenes, Nest Dial, Energy Ring & Bubble-Card Room Drawers.
 */

import { THEMES, PREMISE_MODELS, TIME_SCENE_SCHEDULE, getTimeSlot, WHAT_IF_SCENARIOS } from './data/premiseModels.js';
import { store } from './services/stateStore.js';
import { onlineTelemetry } from './services/onlineTelemetry.js';
import { aiExpert } from './services/aiExpertEngine.js';
import { liveVisionOverlay } from './services/liveVisionOverlay.js';
import { patchSketchWithTelemetry } from './services/sketchPatcher.js';
import { iconSvg } from './utils/icons.js';
import { renderMonitorView } from './views/monitorView.js';
import { renderSensorsView } from './views/sensorsView.js';
import { renderControlsView } from './views/controlsView.js';
import { renderCloudView } from './views/cloudView.js';
import { renderAiExpertView } from './views/aiExpertView.js';
import { renderSitesView, mountRealEarthOrb, flyEarthToSite } from './views/sitesView.js';
import { renderHelpView } from './views/helpView.js';
import { renderGalleryView, renderAlarmsView, renderReportsView } from './views/operationsViews.js';
import { renderExaminerView, renderSetupView, EXAMINER_SAMPLES } from './views/hardwareViews.js';
import { renderRoomDrawerModal, renderConnectionModal, renderIdeModal, renderMobileMoreSheet, renderBoardOnboardingWizard } from './views/modals.js';

const PRIMARY_NAV = [
  { id: 'monitor', icon: 'home', label: 'Home' },
  { id: 'sites', icon: 'layers', label: 'My Sites' },
  { id: 'ai', icon: 'sparkle', label: 'AI Expert' },
  { id: 'sensors', icon: 'sensors', label: 'Sensors' },
  { id: 'controls', icon: 'sliders', label: 'Automations' },
  { id: 'gallery', icon: 'camera', label: 'Gallery' },
  { id: 'alarms', icon: 'bell', label: 'Alarms' }
];

const SYSTEM_NAV = [
  { id: 'setup', icon: 'cpu', label: 'Boards & Studio' },
  { id: 'cloud', icon: 'cloud', label: 'Cloud Servers' },
  { id: 'reports', icon: 'fileText', label: 'Reports' },
  { id: 'examiner', icon: 'sensors', label: '127 Sensors DB' },
  { id: 'help', icon: 'sparkle', label: 'Help & Tips' }
];

const ALL_NAV = [...PRIMARY_NAV, ...SYSTEM_NAV];

const ui = {
  sensorCat: 'all',
  reportPeriod: 'Daily',
  catalogCategory: 'all',
  catalogSearch: '',
  examinerInput: '{"temp": 24.6, "hum": 57.2, "sensor": "DHT22"}',
  fwBoard: 'esp32cam',
  pinBoard: 'esp32cam',
  activeSceneId: null,
  modal: null, // null | 'room' | 'connection' | 'ide'
  drawerZoneId: null,
  connTab: 'serial',
  ideSketch: 'online_http',
  hostPorts: [],
  flashStatus: '',
  aiTab: 'vision',
  patcherInput: null,
  patchedOutput: '',
  zoomedSiteId: null,
  draftLat: '',
  draftLng: ''
};

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

function showToast(msg, icon = '✨') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function applySceneById(sceneId, sourceLabel = 'Manual', silent = false) {
  const model = PREMISE_MODELS[store.state.premiseModel];
  const scene = model.scenes?.find((s) => s.id === sceneId);
  if (!scene) return;
  ui.activeSceneId = sceneId;
  store.state.activeSceneId = sceneId;
  if (scene.targetTemp) store.state.targetTemp = scene.targetTemp;
  Object.entries(scene.actuators || {}).forEach(([actId, val]) => {
    store.setActuator(actId, val, `${sourceLabel}: ${scene.label}`);
    onlineTelemetry.sendRemoteCommand(actId, val);
  });
  if (!silent) {
    showToast(`${sourceLabel === 'Auto-Time' ? '🕒 Auto-Scene: ' : '✨ Scene "'}${scene.label}${sourceLabel === 'Auto-Time' ? '' : '" activated'}`);
  }
  render();
}

function checkAutoTimeScene(force = false) {
  if (!store.state.autoSceneByTime) return;
  const slot = getTimeSlot();
  const modelSchedule = TIME_SCENE_SCHEDULE[store.state.premiseModel];
  const targetSceneId = modelSchedule?.[slot.id];
  if (!targetSceneId) return;
  if (force || store.state.lastAutoTimeSlot !== `${store.state.premiseModel}:${slot.id}`) {
    store.state.lastAutoTimeSlot = `${store.state.premiseModel}:${slot.id}`;
    applySceneById(targetSceneId, 'Auto-Time', !force);
  }
}

function triggerSiteZoom(siteId) {
  const site = store.state.sites.find((s) => s.id === siteId);
  if (!site) return;
  ui.flyingSiteName = site.name;
  showToast(`Zooming Earth to ${site.name}...`, '🌍');
  flyEarthToSite(site, () => {
    ui.flyingSiteName = '';
    ui.zoomedSiteId = site.id;
    render('sites');
  });
}

function renderActiveView(state) {
  switch (state.activeView) {
    case 'sites': return renderSitesView(state, ui);
    case 'help': return renderHelpView();
    case 'ai': return renderAiExpertView(state, ui);
    case 'sensors': return renderSensorsView(state, ui.sensorCat);
    case 'controls': return renderControlsView(state);
    case 'gallery': return renderGalleryView(state);
    case 'alarms': return renderAlarmsView(state);
    case 'reports': return renderReportsView(state, ui.reportPeriod);
    case 'cloud': return renderCloudView(state);
    case 'examiner': return renderExaminerView(state, ui);
    case 'setup': return renderSetupView(state, ui.pinBoard, ui);
    case 'monitor':
    default:
      return renderMonitorView(state, ui.activeSceneId);
  }
}

let shellMounted = false;

function mountShellOnce() {
  if (shellMounted) return;
  const state = store.state;
  const model = PREMISE_MODELS[state.premiseModel];
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <!-- FLOATING GLASS LEFT SIDEBAR RAIL -->
    <aside class="glass sidebar-rail" aria-label="Primary Navigation">
      <div class="rail-brand">
        <div class="rail-logo" id="railLogo">${iconSvg(model.svgIcon || 'home', 20)}</div>
        <div style="min-width:0;">
          <div class="rail-title">Sanctuary OS</div>
          <div class="rail-sub" id="railPremiseSub">${model.shortName}</div>
        </div>
      </div>

      <div class="rail-nav">
        <div class="rail-section-label">Living &amp; Ops</div>
        ${PRIMARY_NAV.map((item) => `
          <button class="rail-item" data-nav-id="${item.id}" data-action="go-view" data-view="${item.id}">
            ${iconSvg(item.icon, 17)}
            <span>${item.label}</span>
            ${item.id === 'alarms' ? `<span class="rail-badge" id="railAlarmBadge" style="display:none;">0</span>` : ''}
          </button>
        `).join('')}

        <div class="rail-section-label" style="margin-top:8px;">Online &amp; Hardware</div>
        ${SYSTEM_NAV.map((item) => `
          <button class="rail-item" data-nav-id="${item.id}" data-action="go-view" data-view="${item.id}">
            ${iconSvg(item.icon, 17)}
            <span>${item.label}</span>
          </button>
        `).join('')}
      </div>

      <div class="rail-footer">
        <button class="rail-item" data-action="open-connection" style="background:var(--glass-bg-soft);border-color:var(--glass-border);">
          <span class="status-dot" id="railStatusDot"></span>
          <span id="railStatusLabel" style="font-size:12.5px;">Awaiting Board</span>
        </button>
        <button class="btn btn-primary btn-sm" style="width:100%;" data-action="open-ide">
          ${iconSvg('code', 15)} Hardware IDE
        </button>
      </div>
    </aside>

    <!-- MAIN BENTO CANVAS -->
    <div class="main-canvas">
      <header class="home-header">
        <div>
          <h1 class="greeting-title" id="headerGreeting">${getGreeting()}, ${state.facilityName}</h1>
          <p class="greeting-sub">
            <span id="headerModelName">${model.name}</span>
            <span>&bull;</span>
            <span id="headerUpdatedTs">Updated ${new Date(state.telemetry.lastUpdated).toLocaleTimeString()}</span>
            <button class="btn btn-icon btn-sm" data-action="rename-facility" title="Rename Facility" style="padding:4px 6px;">${iconSvg('edit', 13)}</button>
          </p>
        </div>

        <div class="header-controls">
          <select id="selectPremiseEl" class="glass-select" data-action="select-premise" title="Switch Business Premise">
            ${Object.values(PREMISE_MODELS).map((m) => `
              <option value="${m.id}">${m.icon} ${m.shortName}</option>
            `).join('')}
          </select>

          <select id="selectThemeEl" class="glass-select" data-action="select-theme" title="Switch Friendly Theme">
            <optgroup label="Liquid Glass">
              ${THEMES.filter((t) => t.group === 'Core').map((t) => `
                <option value="${t.id}">${t.icon} ${t.label}</option>
              `).join('')}
            </optgroup>
            <optgroup label="Business Themes">
              ${THEMES.filter((t) => t.group === 'Business').map((t) => `
                <option value="${t.id}">${t.icon} ${t.label}</option>
              `).join('')}
            </optgroup>
          </select>

          <button id="btnSimToggle" class="btn btn-sm" data-action="toggle-simulator" title="Toggle optional Demo Simulator">
            ○ Real HW Mode
          </button>
        </div>
      </header>

      <main id="viewRoot" style="display:flex;flex-direction:column;gap:18px;"></main>
    </div>

    <!-- FLOATING GLASS MOBILE BOTTOM NAV DOCK -->
    <nav class="glass-strong mobile-dock" aria-label="Mobile Bottom Navigation">
      ${[
        { id: 'monitor', icon: 'home', label: 'Home' },
        { id: 'sensors', icon: 'sensors', label: 'Sensors' },
        { id: 'controls', icon: 'sliders', label: 'Controls' },
        { id: 'cloud', icon: 'cloud', label: 'Online' }
      ].map((m) => `
        <button class="dock-btn" data-dock-id="${m.id}" data-action="go-view" data-view="${m.id}">
          ${iconSvg(m.icon, 19)}
          <span>${m.label}</span>
        </button>
      `).join('')}
      <button class="dock-btn" id="dockMoreBtn" data-action="open-mobile-more">
        ${iconSvg('grid', 19)}
        <span>More</span>
        <span class="dock-dot" id="dockAlarmDot" style="display:none;"></span>
      </button>
    </nav>
  `;
  shellMounted = true;
}

function syncShellChrome(state) {
  const model = PREMISE_MODELS[state.premiseModel];
  const activeAlarms = state.alarms.filter((a) => a.status === 'Active').length;
  const onlineLive = state.connection.mqttConnected || state.connection.onlineRelayActive || state.connection.hardwareMode !== 'offline';

  document.documentElement.setAttribute('data-theme', state.theme);

  const railLogo = document.getElementById('railLogo');
  if (railLogo) railLogo.innerHTML = iconSvg(model.svgIcon || 'home', 20);
  const railSub = document.getElementById('railPremiseSub');
  if (railSub) railSub.textContent = model.shortName;
  const greeting = document.getElementById('headerGreeting');
  if (greeting) greeting.textContent = `${getGreeting()}, ${state.facilityName}`;
  const modelName = document.getElementById('headerModelName');
  if (modelName) modelName.textContent = model.name;
  const tsEl = document.getElementById('headerUpdatedTs');
  if (tsEl) tsEl.textContent = `Updated ${new Date(state.telemetry.lastUpdated).toLocaleTimeString()}`;

  const premSel = document.getElementById('selectPremiseEl');
  if (premSel && premSel.value !== state.premiseModel) premSel.value = state.premiseModel;
  const themeSel = document.getElementById('selectThemeEl');
  if (themeSel && themeSel.value !== state.theme) themeSel.value = state.theme;

  const simBtn = document.getElementById('btnSimToggle');
  if (simBtn) {
    simBtn.className = `btn btn-sm ${state.simulatorEnabled ? 'btn-warn' : ''}`;
    simBtn.textContent = state.simulatorEnabled ? '● Demo Sim: ON' : '○ Real HW Mode';
  }

  const statusDot = document.getElementById('railStatusDot');
  if (statusDot) statusDot.className = `status-dot ${onlineLive ? 'live' : ''}`;
  const statusLabel = document.getElementById('railStatusLabel');
  if (statusLabel) {
    statusLabel.textContent = state.connection.mqttConnected ? 'MQTT Live' : state.connection.onlineRelayActive ? 'Cloud Relay' : state.connection.hardwareLabel;
  }

  const alarmBadge = document.getElementById('railAlarmBadge');
  if (alarmBadge) {
    alarmBadge.style.display = activeAlarms > 0 ? '' : 'none';
    alarmBadge.textContent = String(activeAlarms);
  }
  const dockDot = document.getElementById('dockAlarmDot');
  if (dockDot) dockDot.style.display = activeAlarms > 0 ? '' : 'none';

  document.querySelectorAll('[data-nav-id]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-nav-id') === state.activeView);
  });
  document.querySelectorAll('[data-dock-id]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-dock-id') === state.activeView);
  });
  const dockMore = document.getElementById('dockMoreBtn');
  if (dockMore) {
    dockMore.classList.toggle('active', ['ai', 'gallery', 'alarms', 'reports', 'examiner', 'setup'].includes(state.activeView));
  }
}

function render(reason = 'full') {
  const state = store.state;
  mountShellOnce();
  syncShellChrome(state);

  // Instant zero-DOM-rebuild path for theme switch!
  if (reason === 'theme') return;

  // Skip irrelevant background ticks when user is on a different tab (prevents blinking!)
  if (reason === 'audit' && state.activeView !== 'cloud') return;
  if (reason === 'ai' && state.activeView !== 'ai') return;
  if (reason === 'terminal' && ui.modal !== 'ide') return;

  // CRITICAL FIX: Never re-render open modals/wizards OR configuration/form pages during live 1.5s board telemetry ticks!
  if (reason === 'telemetry') {
    if (ui.modal !== null) return;
    if (!['monitor', 'sensors'].includes(state.activeView)) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  }

  const viewRoot = document.getElementById('viewRoot');
  if (!viewRoot) return;

  const activeEl = document.activeElement;
  const activeField = activeEl?.getAttribute?.('data-cloud-field') || (activeEl?.getAttribute?.('data-action') === 'catalog-search' ? '__search' : (activeEl?.id === 'aiChatInput' ? '__aiChat' : null));
  const selStart = activeEl?.selectionStart ?? null;

  // Preserve live .cam-frame DOM node across updates so MJPEG video & AI canvas NEVER blink or reset!
  const existingCamFrame = viewRoot.querySelector('.cam-frame');
  const keepLiveCam = state.activeView === 'monitor' && existingCamFrame && state.connection.espCamStreamActive;
  if (keepLiveCam) existingCamFrame.remove();

  viewRoot.innerHTML = renderActiveView(state);

  if (keepLiveCam) {
    const placeholder = viewRoot.querySelector('.cam-frame');
    if (placeholder) placeholder.replaceWith(existingCamFrame);
  }

  // Mount real 3D Satellite Earth Orb (Globe.gl) whenever on My Sites without zoomed map
  if (state.activeView === 'sites' && !ui.zoomedSiteId) {
    mountRealEarthOrb(state.sites, (clickedSiteId) => triggerSiteZoom(clickedSiteId));
  }

  // Render Modal / Bubble Drawer / Mobile Sheet Root ONLY when needed
  const modalRoot = document.getElementById('modalRoot');
  if (modalRoot) {
    if (ui.modal === 'board_wizard') {
      modalRoot.innerHTML = renderBoardOnboardingWizard(state);
    } else if (ui.modal === 'room') {
      modalRoot.innerHTML = renderRoomDrawerModal(state, ui.drawerZoneId);
    } else if (ui.modal === 'more') {
      modalRoot.innerHTML = renderMobileMoreSheet(state);
    } else if (ui.modal === 'connection') {
      modalRoot.innerHTML = renderConnectionModal(state, ui.connTab);
    } else if (ui.modal === 'ide') {
      modalRoot.innerHTML = renderIdeModal(state, ui.ideSketch);
    } else if (modalRoot.innerHTML !== '') {
      modalRoot.innerHTML = '';
    }
  }

  if (activeField) {
    const selector = activeField === '__search'
      ? '[data-action="catalog-search"]'
      : activeField === '__aiChat'
        ? '#aiChatInput'
        : `[data-cloud-field="${activeField}"]`;
    const nextEl = document.querySelector(selector);
    if (nextEl) {
      nextEl.focus();
      if (selStart !== null && nextEl.setSelectionRange) {
        try { nextEl.setSelectionRange(selStart, selStart); } catch { /* noop */ }
      }
    }
  }
}

/* ============================================================================
 * GLOBAL EVENT DELEGATION
 * ============================================================================ */
document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.getAttribute('data-action');

  if (action === 'go-view') {
    store.setView(btn.getAttribute('data-view'));
  } else if (action === 'go-view-close') {
    ui.modal = null;
    store.setView(btn.getAttribute('data-view'));
  } else if (action === 'rename-facility') {
    const next = window.prompt('Rename Facility:', store.state.facilityName);
    if (next && next.trim()) {
      store.state.facilityName = next.trim();
      store.save();
      store.emit('rename');
      showToast(`Renamed to ${store.state.facilityName}`);
    }
  } else if (action === 'open-room-drawer') {
    ui.drawerZoneId = btn.getAttribute('data-zone');
    ui.modal = 'room';
    render();
  } else if (action === 'open-mobile-more') {
    ui.modal = 'more';
    render();
  } else if (action === 'open-connection') {
    ui.modal = 'connection';
    render();
  } else if (action === 'open-ide') {
    ui.modal = 'ide';
    render();
  } else if (action === 'close-modal') {
    ui.modal = null;
    render();
  } else if (action === 'close-modal-backdrop') {
    if (ev.target === btn) {
      ui.modal = null;
      render();
    }
  } else if (action === 'conn-tab') {
    ui.connTab = btn.getAttribute('data-tab');
    render();
  } else if (action === 'ide-sketch') {
    ui.ideSketch = btn.getAttribute('data-sketch');
    render();
  } else if (action === 'apply-scene') {
    const sceneId = btn.getAttribute('data-scene');
    applySceneById(sceneId, 'Scene', false);
  } else if (action === 'toggle-auto-scene') {
    store.state.autoSceneByTime = !store.state.autoSceneByTime;
    store.save();
    if (store.state.autoSceneByTime) {
      checkAutoTimeScene(true);
    } else {
      showToast('Auto-Scene by Time paused — manual scene mode', '🕒');
      render();
    }
  } else if (action === 'espcam-toggle-link') {
    onlineTelemetry.setEspCamAutoPoll(!store.state.cloud.espCamAutoPoll);
    showToast(store.state.cloud.espCamAutoPoll ? `Linking ESP32-CAM (${onlineTelemetry.getEspCamBaseUrl()})...` : 'ESP32-CAM live link paused', '📷');
  } else if (action === 'espcam-poll-now') {
    const res = await onlineTelemetry.pollEspCam();
    showToast(res.ok ? 'ESP32-CAM & Spark Core synced!' : `ESP32-CAM: ${res.error}`, res.ok ? '📷' : '⚠️');
  } else if (action === 'espcam-toggle-stream') {
    store.state.connection.espCamStreamActive = !store.state.connection.espCamStreamActive;
    if (store.state.connection.espCamStreamActive && !store.state.cloud.espCamAutoPoll) {
      // Automatically link live ESP32-CAM + Spark Core telemetry when starting camera!
      onlineTelemetry.setEspCamAutoPoll(true);
    }
    showToast(store.state.connection.espCamStreamActive ? `Live MJPEG + AI Vision active: ${onlineTelemetry.getEspCamStreamUrl()}` : 'Camera stream paused', '🎥');
    render();
  } else if (action === 'focus-fleet-device') {
    const devId = btn.getAttribute('data-id');
    const dev = store.state.fleet[devId];
    if (dev) {
      store.state.cloud.deviceId = devId;
      store.save();
      store.updateTelemetry(dev.payload, `Board:${devId}`);
      showToast(`Focused dashboard on ${devId} (${dev.board})`, '📡');
    }
  } else if (action === 'espcam-toggle-flash') {
    store.state.connection.espCamFlashOn = !store.state.connection.espCamFlashOn;
    await onlineTelemetry.sendEspCamCmd(store.state.connection.espCamFlashOn ? 'FLASH_ON' : 'FLASH_OFF');
    showToast(`ESP32-CAM Flash ${store.state.connection.espCamFlashOn ? 'ON' : 'OFF'}`, '💡');
    render();
  } else if (action === 'espcam-ping-spark') {
    const res = await onlineTelemetry.sendEspCamCmd('PING');
    showToast(res.ok ? 'Sent CMD,PING to Spark Core!' : 'Connect ESP32-CAM or USB Serial first', '📡');
  } else if (action === 'set-ac-mode') {
    const mode = btn.getAttribute('data-mode');
    store.state.acMode = mode;
    if (mode === 'off') {
      store.setActuator('inverterAc', false, 'Thermostat');
      onlineTelemetry.sendRemoteCommand('inverterAc', false);
    } else {
      store.setActuator('inverterAc', true, `Thermostat (${mode})`);
      onlineTelemetry.sendRemoteCommand('inverterAc', true);
      if (mode === 'eco') store.state.targetTemp = 25.0;
    }
    showToast(`Climate set to ${mode.toUpperCase()}`);
    render();
  } else if (action === 'optimize-eco') {
    store.state.acMode = 'eco';
    store.state.targetTemp = 25.0;
    store.setActuator('floodlights', false, 'Eco Optimize');
    store.setActuator('exhaustFan', false, 'Eco Optimize');
    showToast('Eco Energy optimization applied', '🌿');
    render();
  } else if (action === 'toggle-simulator') {
    store.state.simulatorEnabled = !store.state.simulatorEnabled;
    showToast(`Live Simulator ${store.state.simulatorEnabled ? 'Enabled' : 'Paused'}`);
    store.emit('sim');
  } else if (action === 'capture-snapshot') {
    const realSnap = liveVisionOverlay.captureCurrentCameraFrame('Live ESP32-CAM Snapshot');
    if (!realSnap) store.captureSnapshot('Manual HUD Snapshot');
    showToast(realSnap ? 'Real ESP32-CAM photo saved to Gallery!' : 'HUD Snapshot saved to Gallery', '📸');
    store.emit('gallery');
  } else if (action === 'trigger-test-subject') {
    store.updateTelemetry({ pir: 1, radar: 1, distance: 16 }, 'Test Subject');
    showToast('Motion breach simulated & captured!', '🚨');
  } else if (action === 'delete-snap') {
    const id = btn.getAttribute('data-id');
    store.state.gallery = store.state.gallery.filter((g) => g.id !== id);
    store.emit('gallery');
  } else if (action === 'temp-up') {
    store.state.targetTemp = Math.min(30, store.state.targetTemp + 0.5);
    store.emit('temp');
  } else if (action === 'temp-down') {
    store.state.targetTemp = Math.max(16, store.state.targetTemp - 0.5);
    store.emit('temp');
  } else if (action === 'toggle-actuator' && btn.tagName === 'BUTTON') {
    const id = btn.getAttribute('data-id');
    const act = store.state.actuators.find((a) => a.id === id);
    if (act) {
      const next = !act.state;
      store.setActuator(id, next, 'Dashboard');
      onlineTelemetry.sendRemoteCommand(id, next);
      showToast(`${act.short || act.name}: ${next ? (act.onLabel || 'On') : (act.offLabel || 'Off')}`);
    }
  } else if (action === 'silence-siren') {
    store.setActuator('alarmSiren', false, 'Silence All');
    store.state.telemetry.pir = 0;
    store.state.telemetry.radar = 0;
    onlineTelemetry.sendRemoteCommand('alarmSiren', false);
    showToast('All sirens silenced', '🔇');
  } else if (action === 'sensor-cat') {
    ui.sensorCat = btn.getAttribute('data-cat');
    render();
  } else if (action === 'toggle-binary-sensor') {
    const key = btn.getAttribute('data-key');
    const next = store.state.telemetry[key] ? 0 : 1;
    store.updateTelemetry({ [key]: next }, 'Manual Sensor');
  } else if (action === 'run-whatif') {
    const id = btn.getAttribute('data-id');
    const sc = WHAT_IF_SCENARIOS.find((s) => s.id === id);
    if (sc) {
      store.updateTelemetry(sc.patch, `What-If: ${sc.label}`);
      showToast(`${sc.icon} Scenario applied: ${sc.label}`);
    }
  } else if (action === 'ack-all-alarms') {
    store.state.alarms.forEach((a) => { a.status = 'Resolved'; });
    store.emit('alarms');
    showToast('All alarms acknowledged', '✅');
  } else if (action === 'report-period') {
    ui.reportPeriod = btn.getAttribute('data-period');
    render();
  } else if (action === 'print-report') {
    window.print();
  } else if (action === 'export-json') {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanctuary-${store.state.premiseModel}-backup.json`;
    a.click();
    showToast('Facility JSON exported', '⬇️');
  } else if (action === 'relay-push-now') {
    const res = await onlineTelemetry.pushTelemetryToRelay();
    showToast(res.ok ? 'Pushed live telemetry to HTTP Relay!' : `Relay push: ${res.error}`, res.ok ? '🌐' : '⚠️');
  } else if (action === 'relay-poll-now') {
    const res = await onlineTelemetry.pollTelemetryFromRelay();
    showToast(res.ok ? 'Synced live reading from HTTP Relay!' : `Relay poll: ${res.error}`, res.ok ? '⬇️' : 'ℹ️');
  } else if (action === 'relay-toggle-push') {
    onlineTelemetry.setRelayAutoPush(!store.state.cloud.relayPushEnabled);
  } else if (action === 'relay-toggle-poll') {
    onlineTelemetry.setRelayAutoPoll(!store.state.cloud.relayPollEnabled);
  } else if (action === 'mqtt-connect') {
    onlineTelemetry.connectMqtt();
    showToast('Connecting to Live MQTT Broker...', '⚡');
  } else if (action === 'mqtt-disconnect') {
    onlineTelemetry.disconnectMqtt();
    showToast('Disconnected from MQTT');
  } else if (action === 'mqtt-publish') {
    const ok = onlineTelemetry.publishMqttTelemetry();
    showToast(ok ? 'Published live frame to MQTT!' : 'Connect to MQTT first', ok ? '📤' : '⚠️');
  } else if (action === 'ts-pull') {
    const res = await onlineTelemetry.fetchThingSpeak();
    showToast(res.ok ? 'ThingSpeak Channel auto-mapped!' : res.error);
  } else if (action === 'ts-toggle-autopoll') {
    onlineTelemetry.setThingSpeakAutoPoll(!store.state.cloud.thingspeakAutoPoll);
    showToast(store.state.cloud.thingspeakAutoPoll ? 'ThingSpeak 15s live polling active!' : 'ThingSpeak auto-poll paused', '☁️');
  } else if (action === 'tg-toggle-live-ctrl') {
    store.state.cloud.telegramLiveControl = !store.state.cloud.telegramLiveControl;
    store.save();
    showToast(store.state.cloud.telegramLiveControl ? 'Telegram Live Control ON — dashboard switches now control remote boards!' : 'Telegram Live Control OFF', '✈️');
    render('cloud');
  } else if (action === 'tg-send-cmd') {
    const cmd = btn.getAttribute('data-cmd');
    const res = await onlineTelemetry.sendTelegramControlCmd(cmd);
    showToast(res.ok ? `Sent "${cmd}" to remote board via Telegram!` : res.error, '✈️');
  } else if (action === 'add-remote-client') {
    const name = window.prompt('Client / Site Name:', 'Client 2 — Arduino Uno + ESP32-CAM');
    if (name && name.trim()) {
      const id = `client_${Date.now().toString(36)}`;
      store.state.remoteClients.push({
        id,
        name: name.trim(),
        boardType: 'Arduino Uno Master + ESP32-CAM Slave',
        thingspeakChannelId: store.state.cloud.thingspeakChannelId || '',
        thingspeakReadKey: store.state.cloud.thingspeakReadKey || '',
        thingspeakWriteKey: store.state.cloud.thingspeakWriteKey || '',
        telegramBotToken: store.state.cloud.telegramBotToken || '',
        telegramChatId: store.state.cloud.telegramChatId || ''
      });
      store.state.activeClientId = id;
      store.save();
      showToast(`Saved Remote Client: ${name.trim()}`, '🌍');
      render('cloud');
    }
  } else if (action === 'select-remote-client') {
    const id = btn.getAttribute('data-id');
    const cl = store.state.remoteClients.find((x) => x.id === id);
    if (cl) {
      store.state.activeClientId = id;
      store.state.facilityName = cl.name;
      if (cl.thingspeakChannelId) store.state.cloud.thingspeakChannelId = cl.thingspeakChannelId;
      if (cl.thingspeakReadKey) store.state.cloud.thingspeakReadKey = cl.thingspeakReadKey;
      if (cl.thingspeakWriteKey) store.state.cloud.thingspeakWriteKey = cl.thingspeakWriteKey;
      if (cl.telegramBotToken) store.state.cloud.telegramBotToken = cl.telegramBotToken;
      if (cl.telegramChatId) store.state.cloud.telegramChatId = cl.telegramChatId;
      store.save();
      showToast(`Switched to Remote Client: ${cl.name}`, '🌍');
      render('cloud');
    }
  } else if (action === 'open-board-wizard') {
    ui.modal = 'board_wizard';
    render('wizard');
  } else if (action === 'set-radar-template') {
    store.state.boardConfig.radarTemplate = btn.getAttribute('data-mode') || 'radar';
    store.save();
    render('radar');
  } else if (action === 'board-test-beep') {
    await onlineTelemetry.sendEspCamCmd('TEST_BEEP');
    showToast('Sent CMD,TEST_BEEP to board buzzer!', '🔔');
  } else if (action === 'do-connect-serial-auto') {
    const res = await onlineTelemetry.connectSerial('auto');
    if (res.ok) {
      showToast('Board linked! Confirm auto-gathered sensors to build your Home UI.', '🧭');
      ui.modal = 'board_wizard';
      render('wizard');
    } else {
      showToast(res.error, '⚠️');
    }
  } else if (action === 'ts-push') {
    const res = await onlineTelemetry.pushThingSpeak();
    showToast(res.ok ? `Uploaded to ThingSpeak (#${res.entryId})` : res.error);
  } else if (action === 'dispatch-webhook') {
    const kind = btn.getAttribute('data-kind');
    const res = await onlineTelemetry.dispatchWebhook(kind);
    showToast(res.ok ? `${kind.toUpperCase()} dispatched!` : `${kind.toUpperCase()}: ${res.error}`);
  } else if (action === 'clear-audit') {
    store.state.auditLogs = [];
    store.emit('audit');
  } else if (action === 'copy-text') {
    const text = btn.getAttribute('data-text') || '';
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard', '📋');
    } catch {
      showToast('Copy failed', '⚠️');
    }
  } else if (action === 'examiner-sample') {
    const idx = Number(btn.getAttribute('data-idx'));
    ui.examinerInput = EXAMINER_SAMPLES[idx]?.text || '';
    render();
  } else if (action === 'run-examiner') {
    const ta = document.getElementById('examinerTextarea');
    ui.examinerInput = ta ? ta.value : ui.examinerInput;
    render();
  } else if (action === 'inject-examiner') {
    const ta = document.getElementById('examinerTextarea');
    const raw = ta ? ta.value : ui.examinerInput;
    const ok = onlineTelemetry.ingestFrame(raw, 'Examiner');
    showToast(ok ? 'Frame injected into Live Hub!' : 'Could not parse numeric fields', ok ? '⚡' : '⚠️');
  } else if (action === 'catalog-cat') {
    ui.catalogCategory = btn.getAttribute('data-cat');
    render();
  } else if (action === 'toggle-fw-stack') {
    const id = btn.getAttribute('data-id');
    if (store.state.firmwareStack.includes(id)) {
      store.state.firmwareStack = store.state.firmwareStack.filter((x) => x !== id);
    } else {
      store.state.firmwareStack.push(id);
    }
    store.save();
    store.emit('fw');
  } else if (action === 'add-sensor-to-zone') {
    const id = btn.getAttribute('data-id');
    const zones = store.state.customZones[store.state.premiseModel];
    if (zones && zones[0] && !zones[0].sensors.includes(id)) {
      zones[0].sensors.push(id);
      store.save();
      showToast(`Added ${id.toUpperCase()} to ${zones[0].name}`);
      store.emit('zones');
    }
  } else if (action === 'add-custom-zone') {
    const name = window.prompt('New Zone Name:', 'Server Annex');
    if (name && name.trim()) {
      const zones = store.state.customZones[store.state.premiseModel];
      zones.push({ id: `z_${Date.now().toString(36)}`, name: name.trim(), icon: 'home', tint: 'cyan', clearance: 'General', sensors: ['dht22'], actuators: ['inverterAc'] });
      store.save();
      store.emit('zones');
      showToast(`Added zone: ${name.trim()}`);
    }
  } else if (action === 'remove-zone-sensor') {
    const zid = btn.getAttribute('data-zone');
    const sid = btn.getAttribute('data-sensor');
    const z = store.state.customZones[store.state.premiseModel]?.find((x) => x.id === zid);
    if (z) {
      z.sensors = z.sensors.filter((s) => s !== sid);
      store.save();
      store.emit('zones');
    }
  } else if (action === 'select-pin-board') {
    ui.pinBoard = btn.getAttribute('data-board');
    render();
  } else if (action === 'do-connect-serial') {
    const baud = document.getElementById('modalBaudSelect')?.value || 115200;
    const res = await onlineTelemetry.connectSerial(baud);
    showToast(res.ok ? `Connected USB Serial (${baud})` : res.error);
  } else if (action === 'do-connect-ble') {
    const res = await onlineTelemetry.connectBle();
    showToast(res.ok ? 'BLE Connected!' : res.error);
  } else if (action === 'do-connect-ws') {
    const url = document.getElementById('modalWsUrl')?.value || 'ws://192.168.4.1:81';
    onlineTelemetry.connectWebSocket(url);
    showToast(`Connecting to ${url}...`);
  } else if (action === 'do-disconnect-hw') {
    await onlineTelemetry.disconnectHardware();
    onlineTelemetry.disconnectMqtt();
    showToast('Disconnected hardware & MQTT');
  } else if (action === 'inject-test-frame') {
    onlineTelemetry.ingestFrame('{"board":"STM32","temp":25.3,"hum":54.8,"gas":188,"voltage":238.1,"current":1.05,"pir":0}', 'IDE Test');
    showToast('Test JSON frame injected', '⚡');
  } else if (action === 'ai-toggle-autocontrol') {
    aiExpert.config.autoControl = !aiExpert.config.autoControl;
    showToast(`AI Auto-Control ${aiExpert.config.autoControl ? 'Enabled' : 'Paused'}`, '🤖');
    store.emit('ai');
  } else if (action === 'ai-toggle-autoheal') {
    aiExpert.config.autoHeal = !aiExpert.config.autoHeal;
    showToast(`AI Auto-Healing ${aiExpert.config.autoHeal ? 'Enabled' : 'Paused'}`, '🩺');
    store.emit('ai');
  } else if (action === 'ai-toggle-vision') {
    await aiExpert.toggleVision(!aiExpert.config.visionEnabled);
    showToast(aiExpert.config.visionEnabled ? 'AI Neural Vision Activated' : 'AI Vision Paused', '👁️');
  } else if (action === 'ai-sim-detect') {
    const label = btn.getAttribute('data-label') || 'person';
    const det = aiExpert.handleDetection(label, 0.94);
    showToast(`AI Classified: ${det.category.toUpperCase()} (${det.label} ${det.score}%)`, '👁️');
  } else if (action === 'ai-run-audit') {
    aiExpert.runFullAudit(false);
    showToast('Full port & sensor audit completed', '🩺');
  } else if (action === 'ai-heal-all') {
    aiExpert.runFullAudit(true);
    showToast('AI Auto-Heal sweep completed!', '✨');
  } else if (action === 'ai-tab') {
    ui.aiTab = btn.getAttribute('data-tab') || 'vision';
    render('ai');
  } else if (action === 'ai-save-key') {
    const inp = document.getElementById('geminiKeyInput');
    aiExpert.setGeminiKey(inp ? inp.value : '');
    showToast(aiExpert.geminiApiKey ? `Saved API key for ${aiExpert.llmModel}!` : 'API Key cleared', '🧠');
    render('ai');
  } else if (action === 'ai-attach-docs') {
    const doc = window.prompt('Paste board datasheet, pinout, or service API documentation for AI Expert:', aiExpert.attachedDocs || '');
    if (doc !== null) {
      aiExpert.setAttachedDocs(doc);
      showToast(doc.trim() ? 'Documentation attached to AI Expert!' : 'Documentation cleared', '📎');
    }
  } else if (action === 'ai-patch-sketch') {
    const ta = document.getElementById('sketchPatcherInput');
    ui.patcherInput = ta ? ta.value : (ui.patcherInput || '');
    const res = patchSketchWithTelemetry(ui.patcherInput);
    ui.patchedOutput = res.patchedCode;
    showToast(`Detected ${res.analysis.pins.length} pins (${res.analysis.board}) & injected Telemetry Engine!`, '🧬');
    render('ai');
  } else if (action === 'dismiss-tip') {
    store.state.dismissedTip = true;
    store.save();
    render('tip');
  } else if (action === 'site-zoom') {
    ev.stopPropagation();
    triggerSiteZoom(btn.getAttribute('data-id'));
  } else if (action === 'site-back-globe') {
    ui.zoomedSiteId = null;
    ui.flyingSiteName = '';
    render('sites');
  } else if (action === 'site-launch-monitor') {
    ev.stopPropagation();
    const id = btn.getAttribute('data-id');
    const site = store.state.sites.find((s) => s.id === id);
    if (site) {
      store.state.activeSiteId = site.id;
      store.state.facilityName = site.name;
      store.state.activeBoardId = site.boardId || store.state.activeBoardId;
      store.state.siteGps = { lat: Number(site.lat), lng: Number(site.lng), place: site.place || site.name };
      store.setPremiseModel(site.premiseModel || 'home');
      store.addDailyTask('human', `Launched site "${site.name}" (${site.lat}, ${site.lng}).`);
      showToast(`Launched ${site.name} (${site.place || 'GPS'})`, '🚀');
      store.setView('monitor');
    }
  } else if (action === 'site-use-my-gps') {
    if (!navigator.geolocation) {
      showToast('Browser Geolocation not supported', '⚠️');
    } else {
      showToast('Fetching your live GPS coordinates...', '📍');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          ui.draftLat = pos.coords.latitude.toFixed(5);
          ui.draftLng = pos.coords.longitude.toFixed(5);
          store.state.siteGps = { lat: pos.coords.latitude, lng: pos.coords.longitude, place: 'Live GPS' };
          store.save();
          showToast(`GPS captured: ${ui.draftLat}, ${ui.draftLng}`, '📍');
          render('sites');
        },
        (err) => showToast(`GPS error: ${err.message}`, '⚠️'),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  } else if (action === 'ai-quick-ask') {
    aiExpert.askExpert(btn.getAttribute('data-q'));
  } else if (action === 'ai-scan-ports') {
    ui.flashStatus = 'Scanning USB serial ports...';
    render('setup');
    try {
      const r = await fetch('/api/ports');
      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('cloud_mode');
      }
      const d = await r.json();
      ui.hostPorts = d.ports || [];
      ui.flashStatus = ui.hostPorts.length
        ? `Found ${ui.hostPorts.length} host port(s): ${ui.hostPorts.map((p) => `${p.DeviceID} (${p.Name})`).join(', ')}`
        : 'No USB COM ports detected on host PC.';
    } catch {
      // Fallback for deployed Vercel / HTTPS: inspect browser-granted Web Serial ports!
      if ('serial' in navigator) {
        const granted = await navigator.serial.getPorts();
        ui.hostPorts = granted.map((p, idx) => {
          const info = p.getInfo?.() || {};
          return {
            DeviceID: `USB-${idx + 1}`,
            Name: info.usbVendorId ? `VID:0x${info.usbVendorId.toString(16).toUpperCase()}` : 'Granted Web Serial Board'
          };
        });
        ui.flashStatus = granted.length
          ? `Browser Web Serial found ${granted.length} authorized board(s). Click "Connect USB Serial" to open or add another.`
          : 'Cloud/Browser Mode: Click "Connect USB Serial" above to pick your Arduino / ESP32 / STM32 COM port directly from Chrome/Edge.';
      } else {
        ui.flashStatus = 'Use Chrome or Edge desktop to access USB Serial COM ports.';
      }
    }
    render('setup');
  } else if (action === 'ai-flash-board') {
    const board = btn.getAttribute('data-board') || 'uno_12in1';
    const defaultPort = ui.hostPorts.find((p) => /Arduino|CH340/i.test(p.Name))?.DeviceID || 'COM4';
    const port = window.prompt(`Enter COM Port for ${board} (close Serial Monitor first):`, defaultPort);
    if (port && port.trim()) {
      ui.flashStatus = `Compiling & flashing ${board} on ${port.trim()}... (please wait 15–60s)`;
      render('setup');
      try {
        const r = await fetch('/api/flash-board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ board, port: port.trim() })
        });
        const d = await r.json();
        ui.flashStatus = `${d.ok ? '✅ FLASH SUCCEEDED!' : '⚠️ FLASH FAILED:'}\n${d.output || d.error || ''}`;
        showToast(d.ok ? `Auto-flashed ${board} on ${port.trim()}!` : 'Flash failed — see console output', d.ok ? '⚡' : '⚠️');
      } catch (e) {
        ui.flashStatus = `Flash error: ${e.message}`;
      }
      render('setup');
    }
  } else if (action === 'ai-test-predict-sensors') {
    await onlineTelemetry.sendEspCamCmd('SCAN');
    const sampleUno = '{"board":"Arduino Uno 12-in-1","temp":25.2,"lm35":25.0,"hum":56.0,"ldr":620,"rotary":48,"ir":0,"gas":175}';
    const currentLine = store.state.terminalLines[store.state.terminalLines.length - 1] || '';
    const lineToTest = currentLine.includes('{') || currentLine.includes('TEMP') ? currentLine : sampleUno;
    onlineTelemetry.ingestFrame(lineToTest, 'Sensor Test');
    showToast('Active sensor test & 127-DB prediction complete!', '🧪');
    render('setup');
  }
});

document.addEventListener('submit', (ev) => {
  if (ev.target?.id === 'aiChatForm') {
    ev.preventDefault();
    const input = document.getElementById('aiChatInput');
    if (input && input.value.trim()) {
      aiExpert.askExpert(input.value.trim());
    }
  } else if (ev.target?.id === 'boardWizardForm') {
    ev.preventDefault();
    const hasVision = Boolean(document.getElementById('wizHasVision')?.checked);
    const radarTemplate = document.getElementById('wizRadarMode')?.value || 'radar';
    const checkedMods = [...document.querySelectorAll('input[name="wizMod"]:checked')].map((x) => x.value);
    const customNotes = document.getElementById('wizCustomNotes')?.value?.trim() || '';
    store.state.boardConfig = {
      configured: true,
      hasVision,
      radarTemplate,
      confirmedSensors: checkedMods.length ? checkedMods : ['climate', 'light'],
      customNotes
    };
    if (customNotes) aiExpert.setAttachedDocs(customNotes);
    store.save();
    store.addDailyTask('human', `Configured board UI (${checkedMods.join(', ')} | Vision: ${hasVision ? 'ON' : 'OFF'} | Radar: ${radarTemplate}).`);
    ui.modal = null;
    showToast('Custom Board Home UI built!', '✨');
    store.setView('monitor');
  } else if (ev.target?.id === 'newSiteForm') {
    ev.preventDefault();
    const name = document.getElementById('newSiteName')?.value?.trim();
    const premiseModel = document.getElementById('newSiteModel')?.value || 'home';
    const boardId = document.getElementById('newSiteBoard')?.value || 'arduino_uno';
    const lat = parseFloat(document.getElementById('newSiteLat')?.value || '0');
    const lng = parseFloat(document.getElementById('newSiteLng')?.value || '0');
    const place = document.getElementById('newSitePlace')?.value?.trim() || 'Custom Location';
    if (!name || Number.isNaN(lat) || Number.isNaN(lng)) {
      showToast('Enter a valid name and GPS lat/lng', '⚠️');
      return;
    }
    const id = `site_${Date.now().toString(36)}`;
    store.state.sites.push({ id, name, premiseModel, boardId, lat, lng, place });
    store.state.activeSiteId = id;
    store.save();
    store.addDailyTask('human', `Created new site "${name}" at GPS (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
    ui.zoomedSiteId = id;
    showToast(`Pinned "${name}" to Earth!`, '🌍');
    render('sites');
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  const action = el.getAttribute?.('data-action');

  if (action === 'select-premise') {
    ui.activeSceneId = null;
    store.setPremiseModel(el.value);
    showToast(`Switched to ${PREMISE_MODELS[el.value].name}`, PREMISE_MODELS[el.value].icon);
    if (store.state.autoSceneByTime) checkAutoTimeScene(true);
  } else if (action === 'select-theme') {
    store.setTheme(el.value);
    showToast(`Theme: ${THEMES.find((t) => t.id === el.value)?.label || el.value}`, '🎨');
  } else if (action === 'toggle-rule') {
    const id = el.getAttribute('data-id');
    const r = store.state.rules.find((x) => x.id === id);
    if (r) {
      r.armed = el.checked;
      store.emit('rules');
    }
  } else if (action === 'toggle-sensor-enabled') {
    const key = el.getAttribute('data-key');
    store.state.sensorEnabled[key] = el.checked;
    store.emit('sensors');
  } else if (action === 'cam-ai-toggle') {
    const key = el.getAttribute('data-key');
    if (key in store.state.cameraAi) {
      store.state.cameraAi[key] = el.checked;
      showToast(`Camera AI ${key}: ${el.checked ? 'ON' : 'OFF'}`, '👁️');
    }
  } else if (action === 'select-active-board') {
    store.state.activeBoardId = el.value || null;
    store.save();
    store.addDailyTask('human', el.value ? `Selected active board: ${el.value}` : 'Cleared active board selection.');
    showToast(el.value ? `Active board: ${el.options[el.selectedIndex]?.text || el.value}` : 'Cleared board selection', '🔌');
    render('setup');
  } else if (action === 'ai-select-model') {
    aiExpert.setLlmModel(el.value);
    showToast(`AI Model: ${el.value}`, '🧠');
  } else if (action === 'ai-toggle-rule') {
    const key = el.getAttribute('data-key');
    if (aiExpert.config.rules[key]) {
      aiExpert.config.rules[key].enabled = el.checked;
      store.emit('ai');
    }
  } else if (action === 'fw-board-select') {
    ui.fwBoard = el.value;
    render();
  }
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  const action = el.getAttribute?.('data-action');
  const cloudField = el.getAttribute?.('data-cloud-field');

  if (action === 'slide-sensor') {
    const key = el.getAttribute('data-key');
    store.updateTelemetry({ [key]: parseFloat(el.value) }, 'Manual Slider');
  } else if (action === 'catalog-search') {
    ui.catalogSearch = el.value;
    render();
  } else if (cloudField) {
    store.state.cloud[cloudField] = el.value;
    // Also persist into active Remote Client profile!
    const activeCl = store.state.remoteClients?.find((x) => x.id === store.state.activeClientId);
    if (activeCl && ['thingspeakChannelId', 'thingspeakReadKey', 'thingspeakWriteKey', 'telegramBotToken', 'telegramChatId'].includes(cloudField)) {
      activeCl[cloudField] = el.value;
    }
    store.save();
  }
});

// HTML5 Drag & Drop for Studio
let draggedSensorId = null;
document.addEventListener('dragstart', (ev) => {
  const chip = ev.target.closest?.('[data-drag-sensor]');
  if (chip) {
    draggedSensorId = chip.getAttribute('data-drag-sensor');
    ev.dataTransfer?.setData('text/plain', draggedSensorId);
  }
});
document.addEventListener('dragover', (ev) => {
  const dz = ev.target.closest?.('[data-drop-zone]');
  if (dz) {
    ev.preventDefault();
    dz.classList.add('drag-over');
  }
});
document.addEventListener('dragleave', (ev) => {
  const dz = ev.target.closest?.('[data-drop-zone]');
  if (dz) dz.classList.remove('drag-over');
});
document.addEventListener('drop', (ev) => {
  const dz = ev.target.closest?.('[data-drop-zone]');
  if (!dz) return;
  ev.preventDefault();
  dz.classList.remove('drag-over');
  const zid = dz.getAttribute('data-drop-zone');
  const sid = draggedSensorId || ev.dataTransfer?.getData('text/plain');
  if (!sid) return;
  const z = store.state.customZones[store.state.premiseModel]?.find((x) => x.id === zid);
  if (z && !z.sensors.includes(sid)) {
    z.sensors.push(sid);
    store.save();
    store.emit('zones');
    showToast(`Dropped ${sid.toUpperCase()} into ${z.name}`);
  }
});

/* ============================================================================
 * INIT & LIVE HEARTBEAT
 * ============================================================================ */
const initialHash = window.location.hash.replace('#', '');
if (ALL_NAV.some((n) => n.id === initialHash)) {
  store.state.activeView = initialHash;
}

store.subscribe((_state, reason) => render(reason));
render('full');

// Start Live Camera AI Vision Overlay (Motion Boxes + COCO-SSD + HUD)
liveVisionOverlay.start();

// Auto-discover all Colleague Boards (ESP32, Arduino, STM32, Spark) every 4s
onlineTelemetry.pollFleet();
setInterval(() => onlineTelemetry.pollFleet(), 4000);

// Run Time-Based Auto-Scene Scheduler on boot & every 60s
checkAutoTimeScene(false);
setInterval(() => checkAutoTimeScene(false), 60000);

setInterval(() => {
  if (!store.state.simulatorEnabled) return;
  const t = store.state.telemetry;
  const drift = (n, delta, min, max) => Math.max(min, Math.min(max, n + (Math.random() - 0.5) * delta));
  store.updateTelemetry({
    temp: drift(t.temp, 0.25, 18, 34),
    hum: drift(t.hum, 0.8, 30, 85),
    gas: drift(t.gas, 8, 120, 260),
    voltage: drift(t.voltage, 1.1, 224, 245),
    current: drift(t.current, 0.08, 0.4, 3.2),
    distance: drift(t.distance, 3, 25, 70)
  }, 'Simulator');
}, 3200);
