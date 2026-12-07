/**
 * AI Expert Assistant View — Sanctuary OS v2.5
 * Object Detection & Classification (Human / Animal / Bird),
 * Port & Sensor Watchdog Troubleshooter, Auto-Healing, Auto-Control & Expert Chat.
 */

import { aiExpert } from '../services/aiExpertEngine.js';
import { universalMapper } from '../services/universalMapper.js';
import { SENSOR_TEMPLATES } from '../data/sensorCatalog.js';
import { iconSvg } from '../utils/icons.js';

export function renderAiExpertView(state, aiUi = {}) {
  const cfg = aiExpert.config;
  const diag = aiExpert.diagnostics;
  const okCount = diag.filter((d) => d.status === 'OK').length;
  const hostPorts = aiUi.hostPorts || [];
  const predicted = universalMapper.predictedSensors || [];
  const flashStatus = aiUi.flashStatus || '';

  return `
    <!-- 1. AI EXPERT CONTROL HERO -->
    <section class="glass glass-card">
      <div class="section-head" style="margin-bottom:12px;">
        <div>
          <h2 class="section-title">${iconSvg('sparkle', 19)} AI Expert Assistant &amp; Autonomous Guardian</h2>
          <p class="section-sub">Real-time object classification (Human / Animal / Bird), full port &amp; sensor troubleshooting, auto-healing &amp; autonomous control</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm ${cfg.autoControl ? 'btn-ok' : ''}" data-action="ai-toggle-autocontrol">
            ${cfg.autoControl ? '● Auto-Control: ON' : '○ Auto-Control: OFF'}
          </button>
          <button class="btn btn-sm ${cfg.autoHeal ? 'btn-ok' : ''}" data-action="ai-toggle-autoheal">
            ${cfg.autoHeal ? '● Auto-Heal: ON' : '○ Auto-Heal: OFF'}
          </button>
          <button class="btn btn-primary btn-sm" data-action="ai-heal-all">🩺 Run Audit &amp; Auto-Heal</button>
        </div>
      </div>

      <!-- Vision Object Detection & Classification Bar -->
      <div class="grid-2">
        <div style="padding:14px 16px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:14px;">👁️ Neural Vision Classifier (COCO-SSD)</strong>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Status: <span class="mono">${cfg.modelStatus}</span></div>
            </div>
            <button class="btn btn-sm ${cfg.visionEnabled ? 'btn-ok' : 'btn-primary'}" data-action="ai-toggle-vision">
              ${cfg.visionEnabled ? '● Vision Active' : 'Enable Neural Vision'}
            </button>
          </div>

          <div style="font-size:11.5px;color:var(--text-secondary);font-weight:600;">Test Classification Rules Instantly:</div>
          <div style="display:flex;flex-wrap:wrap;gap:7px;">
            <button class="btn btn-sm btn-danger" data-action="ai-sim-detect" data-label="person">🚶 Detect Human</button>
            <button class="btn btn-sm btn-warn" data-action="ai-sim-detect" data-label="dog">🐕 Detect Animal</button>
            <button class="btn btn-sm btn-ok" data-action="ai-sim-detect" data-label="bird">🐦 Detect Bird</button>
            <button class="btn btn-sm" data-action="ai-sim-detect" data-label="car">🚗 Detect Vehicle</button>
          </div>

          <!-- Recent Detections -->
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;">
            ${aiExpert.detections.slice(0, 6).map((d) => `
              <span class="chip ${d.category === 'human' ? 'chip-danger' : d.category === 'animal' ? 'chip-warn' : 'chip-ok'}">
                ${d.category.toUpperCase()}: ${d.label} (${d.score}%) · ${d.ts}
              </span>
            `).join('') || '<span style="font-size:11.5px;color:var(--text-muted);">No objects classified yet. Enable Neural Vision or click a test detection above.</span>'}
          </div>
        </div>

        <!-- Classification Rules (Human / Animal / Bird) -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${Object.entries(cfg.rules).map(([key, rule]) => `
            <div style="padding:11px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:700;font-size:13px;">
                  ${key === 'human' ? '🚶' : key === 'animal' ? '🐕' : '🐦'} IF ${rule.label}
                  <span class="chip" style="margin-left:6px;">${rule.triggers}x</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">→ ${rule.action}</div>
              </div>
              <label class="switch">
                <input type="checkbox" ${rule.enabled ? 'checked' : ''} data-action="ai-toggle-rule" data-key="${key}" />
                <span class="switch-slider"></span>
              </label>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <!-- 1B. AI AUTO-FLASH, BOARD RECONFIGURATION & 127-SENSOR PREDICTION LAB -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">${iconSvg('cpu', 17)} AI Auto-Flash &amp; ${SENSOR_TEMPLATES.length}-Sensor Predictive Mapper</h3>
          <p class="section-sub">Auto-detects connected USB boards, flashes universal 12-in-1 / ESP32-CAM / Spark firmware, tests pins &amp; predicts attached sensors</p>
        </div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn btn-sm" data-action="ai-scan-ports">🔍 Scan Host Ports</button>
          <button class="btn btn-primary btn-sm" data-action="ai-flash-board" data-board="uno_12in1">⚡ Auto-Flash Uno (12-in-1 Shield)</button>
          <button class="btn btn-sm" data-action="ai-flash-board" data-board="esp32cam">📷 Flash ESP32-CAM</button>
          <button class="btn btn-ok btn-sm" data-action="ai-test-predict-sensors">🧪 Run Sensor Test &amp; Predict</button>
        </div>
      </div>

      <div class="grid-2">
        <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
          <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Detected USB Ports &amp; Flash Console</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            ${hostPorts.length
              ? hostPorts.map((p) => `<span class="chip chip-ok">${p.DeviceID}: ${p.Name}</span>`).join('')
              : '<span style="font-size:11.5px;color:var(--text-muted);">Click "Scan Host Ports" to list connected Arduino Uno / Spark Core / STM32 ports.</span>'}
          </div>
          ${flashStatus ? `<div class="terminal-box" style="max-height:110px;"><pre class="code-pre" style="white-space:pre-wrap;">${flashStatus.replace(/</g, '&lt;')}</pre></div>` : ''}
          <div style="font-size:11.5px;color:var(--text-secondary);margin-top:8px;">
            <strong>ESP32-CAM Zero-Config Images:</strong> Power ESP32-CAM → join open Wi-Fi <span class="mono">PremiseHub-Setup</span> → open <span class="mono">http://192.168.4.1/wifi</span> → pick router &amp; Hub URL. Images auto-stream to <span class="mono">/api/camera</span> + local <span class="mono">:81/stream</span> + Telegram <span class="mono">/photo</span>!
          </div>
        </div>

        <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;">Predicted Sensors (${predicted.length} / ${SENSOR_TEMPLATES.length} DB)</strong>
            <span class="chip">${universalMapper.lastDetectedBoard}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:150px;overflow-y:auto;">
            ${predicted.length
              ? predicted.map((s) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 8px;border-radius:10px;background:var(--glass-bg);">
                    <div><strong>${s.model}</strong> <span style="color:var(--text-muted);">(${s.pin})</span></div>
                    <span class="chip chip-ok">${s.confidence}% · ${s.source}</span>
                  </div>
                `).join('')
              : '<span style="font-size:11.5px;color:var(--text-muted);">Connect any board via USB Serial or click "Run Sensor Test &amp; Predict" to auto-identify DHT11, LM35, LDR, Rotary, IR, HC-SR04, MQ-2 &amp; more.</span>'}
          </div>
        </div>
      </div>
    </section>

    <!-- 2. PORT & SENSOR WATCHDOG TROUBLESHOOTER + INTERACTIVE AI EXPERT CHAT -->
    <section class="grid-2">
      <!-- Hardware & Port Watchdog -->
      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">${iconSvg('activity', 17)} All Ports &amp; Sensors Troubleshooter</h3>
            <p class="section-sub">${okCount}/${diag.length} subsystems healthy · Auto-scanned every 8 seconds</p>
          </div>
          <button class="btn btn-sm" data-action="ai-run-audit">🔄 Re-Scan</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${diag.map((item) => `
            <div style="padding:10px 12px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:700;font-size:13px;">${item.component}</div>
                <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${item.detail}</div>
              </div>
              <span class="chip ${item.status === 'OK' ? 'chip-ok' : item.status === 'FAULT' ? 'chip-danger' : 'chip-warn'}">
                ${item.status}
              </span>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Interactive AI Expert Chat & Decision Log -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h3 class="section-title">${iconSvg('cpu', 17)} Ask AI Expert</h3>
            <p class="section-sub">Troubleshoot ESP32-CAM, Spark Core COM6, sensors, or energy</p>
          </div>
        </div>

        <div class="pill-row">
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Run full port and sensor audit">Full Audit</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Heal all faults now">Heal All</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Check ESP32-CAM and Spark Core connection">ESP / Spark Help</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Optimize energy consumption">Optimize Energy</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;padding-right:4px;">
          ${aiExpert.chatLog.map((m) => `
            <div style="padding:10px 12px;border-radius:14px;font-size:12.5px;line-height:1.45;align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};max-width:92%;background:${m.role === 'user' ? 'var(--accent)' : 'var(--glass-bg-soft)'};color:${m.role === 'user' ? '#fff' : 'var(--text-primary)'};border:1px solid var(--glass-border);">
              ${m.text}
            </div>
          `).join('')}
        </div>

        <form id="aiChatForm" style="display:flex;gap:8px;">
          <input id="aiChatInput" class="glass-input" style="flex:1;" placeholder="Ask AI Expert (e.g. 'check all ports', 'heal faults', 'vision rules')..." />
          <button type="submit" class="btn btn-primary btn-sm">Ask</button>
        </form>

        <!-- Autonomous Decisions Log -->
        <div>
          <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;">Autonomous AI Decision Log</div>
          <div class="terminal-box" style="max-height:130px;">
            ${aiExpert.decisions.slice(0, 12).map((d) => `<div><span style="color:#64748b;">[${d.ts}]</span> <strong style="color:#a78bfa;">[${d.kind}]</strong> ${d.text}</div>`).join('')}
          </div>
        </div>
      </div>
    </section>
  `;
}
