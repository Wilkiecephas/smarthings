/**
 * AI Expert View — Cleanly Organized into 3 Focused Sub-Tabs:
 *  1. Vision AI (Real TensorFlow.js COCO-SSD Proof Metrics + Human/Animal/Bird Rules)
 *  2. Code Patcher & Pin Detector (Paste ANY .ino/.cpp -> Auto-Extract Pins -> Inject Telemetry Engine)
 *  3. AI Assistant (Real Google Gemini LLM API + Hardware Health Audit)
 */

import { aiExpert } from '../services/aiExpertEngine.js';
import { analyzeSketchPins } from '../services/sketchPatcher.js';
import { iconSvg } from '../utils/icons.js';

const SAMPLE_UNO_SKETCH = `#define PIN_POT A0
#define PIN_LDR A1
#define PIN_LM35 A2
#define PIN_DHT 4
#define PIN_IR 6
#define PIN_RELAY 12

void setup() {
  pinMode(PIN_IR, INPUT_PULLUP);
  pinMode(PIN_RELAY, OUTPUT);
}

void loop() {
  int lightVal = analogRead(PIN_LDR);
  int tempRaw  = analogRead(PIN_LM35);
  int irHit    = digitalRead(PIN_IR);
  delay(500);
}`;

export function renderAiExpertView(state, aiUi = {}) {
  const tab = aiUi.aiTab || 'vision';
  const cfg = aiExpert.config;
  const vm = aiExpert.visionMetrics;
  const diag = aiExpert.diagnostics;
  const okCount = diag.filter((d) => d.status === 'OK').length;

  return `
    <!-- Clean Sub-Tab Header -->
    <section class="glass glass-card" style="padding:14px 18px;">
      <div class="section-head" style="margin-bottom:0;">
        <div>
          <h2 class="section-title">${iconSvg('sparkle', 18)} AI Expert</h2>
          <p class="section-sub">Real Neural Vision · Sketch Telemetry Patcher · Live Gemini Assistant</p>
        </div>
        <div class="pill-row">
          <button class="filter-pill ${tab === 'vision' ? 'active' : ''}" data-action="ai-tab" data-tab="vision">👁️ Vision AI</button>
          <button class="filter-pill ${tab === 'patcher' ? 'active' : ''}" data-action="ai-tab" data-tab="patcher">🧬 Sketch Patcher &amp; Pins</button>
          <button class="filter-pill ${tab === 'chat' ? 'active' : ''}" data-action="ai-tab" data-tab="chat">🧠 AI Assistant</button>
        </div>
      </div>
    </section>

    ${tab === 'vision' ? renderVisionTab(cfg, vm) : tab === 'patcher' ? renderPatcherTab(aiUi) : renderChatTab(diag, okCount)}
  `;
}

function renderVisionTab(cfg, vm) {
  return `
    <section class="grid-2">
      <!-- Real Neural Network Proof & Controls -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h3 class="section-title">👁️ Real TensorFlow.js Neural Engine</h3>
            <p class="section-sub">Live runtime proof — auto-runs continuously while camera is ON</p>
          </div>
          <button class="btn btn-sm ${aiExpert.cocoModel ? 'btn-ok' : 'btn-primary'}" data-action="ai-toggle-vision">
            ${aiExpert.cocoModel ? '● COCO-SSD LIVE' : 'Load COCO-SSD'}
          </button>
        </div>

        <!-- Real Proof Telemetry Grid -->
        <div class="grid-2" style="gap:8px;">
          <div style="padding:10px 12px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:10px;color:var(--text-muted);font-weight:700;">TFJS BACKEND</div>
            <div class="mono" style="font-size:14px;font-weight:800;margin-top:2px;">${vm.backend}</div>
          </div>
          <div style="padding:10px 12px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:10px;color:var(--text-muted);font-weight:700;">INFERENCE TIME</div>
            <div class="mono" style="font-size:14px;font-weight:800;margin-top:2px;">${vm.lastInferenceMs} ms (${vm.framesAnalyzed} frames)</div>
          </div>
        </div>

        <div style="font-size:12px;color:var(--text-secondary);">
          Status: <strong class="mono">${cfg.modelStatus}</strong> &bull; Last Class: <strong class="mono">${vm.lastTopClass}</strong>
        </div>

        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn btn-sm ${cfg.autoControl ? 'btn-ok' : ''}" data-action="ai-toggle-autocontrol">
            ${cfg.autoControl ? '● Auto-Control: ON' : '○ Auto-Control: OFF'}
          </button>
          <button class="btn btn-sm ${cfg.autoHeal ? 'btn-ok' : ''}" data-action="ai-toggle-autoheal">
            ${cfg.autoHeal ? '● Auto-Heal: ON' : '○ Auto-Heal: OFF'}
          </button>
          <button class="btn btn-sm btn-danger" data-action="ai-sim-detect" data-label="person">Test Human</button>
          <button class="btn btn-sm btn-warn" data-action="ai-sim-detect" data-label="dog">Test Animal</button>
          <button class="btn btn-sm btn-ok" data-action="ai-sim-detect" data-label="bird">Test Bird</button>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${aiExpert.detections.slice(0, 6).map((d) => `
            <span class="chip ${d.category === 'human' ? 'chip-danger' : d.category === 'animal' ? 'chip-warn' : 'chip-ok'}">
              ${d.category.toUpperCase()}: ${d.label} (${d.score}%) · ${d.ts}
            </span>
          `).join('') || '<span style="font-size:11.5px;color:var(--text-muted);">Turn on ESP32-CAM Live on Home to classify real frames, or click a test button above.</span>'}
        </div>
      </div>

      <!-- Human / Animal / Bird Rules -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:10px;">
        <h3 class="section-title">🛡️ Classification Action Rules</h3>
        ${Object.entries(cfg.rules).map(([key, rule]) => `
          <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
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
    </section>
  `;
}

function renderPatcherTab(aiUi) {
  const inputCode = aiUi.patcherInput ?? SAMPLE_UNO_SKETCH;
  const analysis = analyzeSketchPins(inputCode);
  const patchedCode = aiUi.patchedOutput || '';

  return `
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h3 class="section-title">🧬 Sketch Pin Extractor &amp; Telemetry Engine Patcher</h3>
          <p class="section-sub">Paste ANY existing Arduino / ESP32 / STM32 / Spark <span class="mono">.ino</span> sketch — automatically detects every pin and injects Sanctuary OS JSON telemetry</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" data-action="ai-patch-sketch">⚡ Detect Pins &amp; Inject Telemetry</button>
          ${patchedCode ? `<button class="btn btn-ok btn-sm" data-action="copy-text" data-text="${patchedCode.replace(/"/g, '&quot;')}">📋 Copy Patched .ino</button>` : ''}
        </div>
      </div>

      <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:12px;padding:9px 12px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
        <strong>Note on pulling code from boards:</strong> Microcontrollers store compiled machine binary in flash, not original <span class="mono">.ino</span> source. Paste your existing sketch below (or use our turnkey 12-in-1 Uno sketch in <strong>Studio &amp; Boards</strong>) and Sanctuary OS will auto-detect all pins and upgrade it with live telemetry!
      </div>

      <div class="grid-2">
        <div>
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">1. Original Board Sketch (.ino / .cpp) — Detected: <span class="chip chip-ok">${analysis.board}</span></div>
          <textarea id="sketchPatcherInput" class="glass-textarea" rows="13">${inputCode.replace(/</g, '&lt;')}</textarea>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:12px;font-weight:700;">2. Auto-Detected Pins (${analysis.pins.length})</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${analysis.pins.map((p) => `
              <span class="chip chip-ok">${p.pin}: ${p.guess} (${p.mode})</span>
            `).join('') || '<span style="font-size:12px;color:var(--text-muted);">No pins detected yet.</span>'}
          </div>

          <div style="font-size:12px;font-weight:700;margin-top:4px;">3. Upgraded Sketch with Telemetry Engine</div>
          <div class="terminal-box" style="flex:1;max-height:240px;">
            <pre class="code-pre">${(patchedCode || '// Click "Detect Pins & Inject Telemetry" above to generate upgraded sketch.').replace(/</g, '&lt;')}</pre>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderChatTab(diag, okCount) {
  const hasKey = Boolean(aiExpert.geminiApiKey);
  return `
    <section class="grid-2">
      <!-- Real Gemini AI Assistant -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:10px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h3 class="section-title">🧠 AI Expert Assistant</h3>
            <p class="section-sub">Mode: <span class="chip ${hasKey ? 'chip-ok' : 'chip-warn'}">${hasKey ? '● LIVE GEMINI 2.0 AI' : 'Local Rule Engine (Add API Key for Real LLM)'}</span></p>
          </div>
        </div>

        <div style="display:flex;gap:8px;">
          <input id="geminiKeyInput" type="password" class="glass-input" style="flex:1;" value="${aiExpert.geminiApiKey}" placeholder="Optional: Paste Google Gemini API Key (AIza...) for real LLM" />
          <button class="btn btn-sm btn-primary" data-action="ai-save-key">Save Key</button>
        </div>

        <div class="pill-row">
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Run full port and sensor audit">Full Audit</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Heal all faults now">Heal All</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Optimize energy consumption">Optimize Energy</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
          ${aiExpert.chatLog.map((m) => `
            <div style="padding:10px 12px;border-radius:14px;font-size:12.5px;line-height:1.45;align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};max-width:92%;background:${m.role === 'user' ? 'var(--accent)' : 'var(--glass-bg-soft)'};color:${m.role === 'user' ? '#fff' : 'var(--text-primary)'};border:1px solid var(--glass-border);">
              ${m.text}
            </div>
          `).join('')}
        </div>

        <form id="aiChatForm" style="display:flex;gap:8px;">
          <input id="aiChatInput" class="glass-input" style="flex:1;" placeholder="Ask about your sensors, pins, or wiring..." />
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </form>
      </div>

      <!-- Subsystem Health Watchdog -->
      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">🩺 Subsystem Health (${okCount}/${diag.length} OK)</h3>
            <p class="section-sub">Live status of links &amp; sensors</p>
          </div>
          <button class="btn btn-sm btn-primary" data-action="ai-heal-all">Run Audit &amp; Heal</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${diag.map((item) => `
            <div style="padding:9px 12px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:700;font-size:12.5px;">${item.component}</div>
                <div style="font-size:11px;color:var(--text-secondary);">${item.detail}</div>
              </div>
              <span class="chip ${item.status === 'OK' ? 'chip-ok' : item.status === 'FAULT' ? 'chip-danger' : 'chip-warn'}">${item.status}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </section>
  `;
}
