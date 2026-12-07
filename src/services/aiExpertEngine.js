/**
 * AI Expert Assistant Engine — Sanctuary OS v2.5
 * 1. Real-time Vision Object Detection & Classification (Human / Animal / Bird / Vehicle)
 *    via optional TensorFlow.js COCO-SSD + instant simulation & rule triggers
 * 2. Continuous Port, Link & Sensor Health Troubleshooter
 * 3. Autonomous Auto-Healing & Auto-Control Engine
 * 4. Interactive Diagnostic Q&A Assistant
 */

import { store } from './stateStore.js';
import { onlineTelemetry } from './onlineTelemetry.js';
import { BOARD_PROFILES, getBoardProfile } from '../data/boardProfiles.js';
import { patchSketchWithTelemetry } from './sketchPatcher.js';

const ANIMAL_CLASSES = new Set(['dog', 'cat', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe']);
const VEHICLE_CLASSES = new Set(['car', 'motorcycle', 'bus', 'truck', 'bicycle']);

export const DEFAULT_AI_CONFIG = {
  autoControl: true,
  autoHeal: true,
  visionEnabled: false,
  modelStatus: 'Standby (Click Enable Neural Vision)',
  rules: {
    human: {
      enabled: true,
      label: 'Human Detected',
      action: 'Sound Siren (if Armed) + Floodlights ON + Capture Evidence Snapshot',
      triggers: 0
    },
    animal: {
      enabled: true,
      label: 'Animal Detected',
      action: 'Flash Perimeter Floodlights + Log Warning (No Loud Siren)',
      triggers: 0
    },
    bird: {
      enabled: true,
      label: 'Bird Detected',
      action: 'Log Only & Ignore False Intrusion Alarm (Eco-Friendly)',
      triggers: 0
    }
  }
};

class AiExpertEngine {
  constructor() {
    this.config = JSON.parse(JSON.stringify(DEFAULT_AI_CONFIG));
    this.cocoModel = null;
    this.loadingPromise = null;
    this.visionMetrics = {
      backend: 'Not Loaded',
      model: 'COCO-SSD (lite_mobilenet_v2)',
      lastInferenceMs: 0,
      framesAnalyzed: 0,
      lastTopClass: 'None',
      error: ''
    };
    this.geminiApiKey = (() => { try { return localStorage.getItem('sanctuary_gemini_key') || ''; } catch { return ''; } })();
    this.llmModel = (() => { try { return localStorage.getItem('sanctuary_llm_model') || 'gemini-2.0-flash'; } catch { return 'gemini-2.0-flash'; } })();
    this.attachedDocs = '';
    this.visionTimer = null;
    this.watchdogTimer = null;
    this.detections = [];
    this.diagnostics = [];
    this.decisions = [];
    this.chatLog = [
      {
        role: 'ai',
        text: 'Hello! I am your Agentic Sanctuary AI Expert (supports free Google Gemini 2.0 Flash & Gemma 3). Tell me what board you are using (mapped or unmapped), paste any datasheet/docs, or ask me to configure ThingSpeak, Telegram, MQTT, generate/patch firmware, build new sensor UI cards, or run diagnostics.'
      }
    ];
    this.startWatchdog();
  }

  setGeminiKey(key) {
    this.geminiApiKey = String(key || '').trim();
    try { localStorage.setItem('sanctuary_gemini_key', this.geminiApiKey); } catch { /* noop */ }
    store.addDailyTask('human', this.geminiApiKey ? `Configured ${this.llmModel} API key for Agentic AI.` : 'Cleared AI API key.');
    store.emit('ai');
  }

  setLlmModel(modelId) {
    this.llmModel = String(modelId || 'gemini-2.0-flash');
    try { localStorage.setItem('sanctuary_llm_model', this.llmModel); } catch { /* noop */ }
    store.emit('ai');
  }

  setAttachedDocs(text) {
    this.attachedDocs = String(text || '').trim();
    if (this.attachedDocs) {
      store.addDailyTask('human', `Attached board/service documentation (${this.attachedDocs.length} chars) for AI Agent.`);
    }
    store.emit('ai');
  }

  logDecision(kind, text) {
    this.decisions.unshift({ ts: new Date().toLocaleTimeString(), kind, text });
    if (this.decisions.length > 40) this.decisions.pop();
    store.addDailyTask('autonomous', `[${kind}] ${text}`);
    store.addAuditLog(`AI ${kind}`, text);
  }

  /* =========================================================================
   * 1. VISION OBJECT DETECTION & CLASSIFICATION (COCO-SSD + HEURISTIC)
   * ========================================================================= */
  async loadNeuralVision() {
    if (this.cocoModel) return true;
    if (this.loadingPromise) return this.loadingPromise;

    this.config.modelStatus = 'Loading TensorFlow.js + COCO-SSD (10s max)...';
    this.visionMetrics.error = '';
    store.emit('ai');

    const withTimeout = (promise, ms, label) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms))
    ]);

    this.loadingPromise = (async () => {
      try {
        await withTimeout(this.loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js'), 8000, 'TFJS CDN');
        await withTimeout(this.loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js'), 8000, 'COCO-SSD CDN');
        if (window.tf && window.cocoSsd) {
          try { await window.tf.ready(); } catch { /* noop */ }
          this.cocoModel = await withTimeout(window.cocoSsd.load({ base: 'lite_mobilenet_v2' }), 12000, 'Model Weights');
          this.visionMetrics.backend = window.tf?.getBackend?.() || 'cpu';
          this.config.modelStatus = `LIVE (${this.visionMetrics.backend.toUpperCase()} · COCO-SSD)`;
          this.logDecision('VISION', `Real TensorFlow.js COCO-SSD loaded on ${this.visionMetrics.backend.toUpperCase()} backend.`);
          store.emit('ai');
          return true;
        }
        throw new Error('TensorFlow global unavailable');
      } catch (err) {
        this.visionMetrics.backend = 'Offline (Motion Only)';
        this.visionMetrics.error = err.message;
        this.config.modelStatus = `Motion-Only Fallback (${err.message})`;
        this.logDecision('VISION', `Neural CDN unavailable (${err.message}) — running 100% offline Motion Squares.`);
        store.emit('ai');
        return false;
      } finally {
        this.loadingPromise = null;
      }
    })();

    return this.loadingPromise;
  }

  loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Network offline'));
      document.head.appendChild(s);
    });
  }

  async toggleVision(enable) {
    this.config.visionEnabled = Boolean(enable);
    if (this.visionTimer) clearInterval(this.visionTimer);
    if (this.config.visionEnabled) {
      await this.loadNeuralVision();
      this.visionTimer = setInterval(() => this.runVisionPass(), 3000);
    } else {
      this.config.modelStatus = 'Paused';
    }
    store.emit('ai');
  }

  async runVisionPass() {
    if (!this.config.visionEnabled || !this.cocoModel) return;
    const img = document.querySelector('.cam-frame img');
    if (!img || !img.complete || img.naturalWidth < 32) return;
    try {
      const preds = await this.cocoModel.detect(img);
      const valid = preds.filter((p) => p.score >= 0.45);
      if (valid.length > 0) {
        valid.forEach((p) => this.handleDetection(p.class, p.score, p.bbox));
      }
    } catch {
      // Cross-origin canvas/img without CORS header — gracefully skip
    }
  }

  classifyLabel(rawLabel) {
    const cls = String(rawLabel || '').toLowerCase();
    if (cls === 'person' || cls === 'human') return 'human';
    if (cls === 'bird') return 'bird';
    if (ANIMAL_CLASSES.has(cls) || cls === 'animal') return 'animal';
    if (VEHICLE_CLASSES.has(cls)) return 'vehicle';
    return 'object';
  }

  handleDetection(rawLabel, score = 0.92, bbox = null) {
    const category = this.classifyLabel(rawLabel);
    const det = {
      id: `det_${Date.now().toString(36)}`,
      category,
      label: rawLabel,
      score: Math.round(score * 100),
      ts: new Date().toLocaleTimeString(),
      bbox
    };
    this.detections.unshift(det);
    if (this.detections.length > 20) this.detections.pop();

    const nightGuard = store.state.actuators.find((a) => a.id === 'nightGuard')?.state;

    if (category === 'human' && this.config.rules.human.enabled) {
      this.config.rules.human.triggers += 1;
      store.captureSnapshot(`AI Human Detected (${det.score}%)`);
      if (this.config.autoControl) {
        store.setActuator('floodlights', true, 'AI Human Rule');
        onlineTelemetry.sendRemoteCommand('floodlights', true);
        if (nightGuard) {
          store.setActuator('alarmSiren', true, 'AI Human Rule');
          onlineTelemetry.sendRemoteCommand('alarmSiren', true);
          store.addAlarm('AI Vision', 'ESP32-CAM COCO-SSD', `Human detected (${det.score}% conf) while Guard armed`, 'Floodlights ON + Siren + Snapshot', 'Active');
        } else {
          store.addAlarm('AI Vision', 'ESP32-CAM COCO-SSD', `Human arrived (${det.score}% conf, Guard disarmed)`, 'Welcome Floodlights ON + Logged', 'Resolved');
        }
      }
      this.logDecision('HUMAN', `Classified HUMAN (${det.score}%). ${nightGuard ? 'Armed breach -> Siren, Floodlights & Snapshot.' : 'Disarmed -> Floodlights ON & Logged.'}`);
    } else if (category === 'animal' && this.config.rules.animal.enabled) {
      this.config.rules.animal.triggers += 1;
      store.captureSnapshot(`AI Animal (${rawLabel} ${det.score}%)`);
      if (this.config.autoControl) {
        store.setActuator('floodlights', true, 'AI Animal Deterrent');
        onlineTelemetry.sendRemoteCommand('floodlights', true);
        store.setActuator('alarmSiren', false, 'AI Animal Filter');
      }
      store.addAlarm('AI Vision', 'ESP32-CAM COCO-SSD', `Animal (${rawLabel}) detected (${det.score}% conf)`, 'Deterrent Floodlights ON · Siren Suppressed', 'Warning');
      this.logDecision('ANIMAL', `Classified ANIMAL (${rawLabel}, ${det.score}%). Flashed deterrent floodlights & suppressed false intrusion siren.`);
    } else if (category === 'bird' && this.config.rules.bird.enabled) {
      this.config.rules.bird.triggers += 1;
      if (this.config.autoControl) {
        store.setActuator('alarmSiren', false, 'AI Bird Filter');
      }
      this.logDecision('BIRD', `Classified BIRD (${det.score}%). Filtered out as non-threat — siren & alerts suppressed.`);
    } else {
      this.logDecision('VISION', `Detected ${rawLabel.toUpperCase()} (${det.score}%) — logged.`);
    }

    store.emit('ai');
    return det;
  }

  /* =========================================================================
   * 2. FULL PORT & SENSOR AUDIT + AUTO-HEALING ENGINE
   * ========================================================================= */
  runFullAudit(triggerHeal = false) {
    const s = store.state;
    const t = s.telemetry;
    const conn = s.connection;
    const results = [];

    // Port 1: ESP32-CAM HTTP Bridge
    if (conn.espCamConnected) {
      results.push({ component: 'ESP32-CAM HTTP Port', status: 'OK', detail: `Connected at ${onlineTelemetry.getEspCamBaseUrl()} (Cam: ${t.camReady ? 'Ready' : 'Init'})` });
    } else {
      results.push({ component: 'ESP32-CAM HTTP Port', status: 'WARN', detail: `Not linked (${onlineTelemetry.getEspCamBaseUrl()}). Connect to Wi-Fi or link in Online & Cloud.`, fixCmd: 'heal-espcam' });
    }

    // Port 2: Spark Core UART / USB Serial
    if (t.sparkOnline || conn.hardwareMode === 'serial') {
      results.push({ component: 'Spark Core Sensor Bus', status: 'OK', detail: `Streaming live (${t.sparkPkts} pkts received)` });
    } else {
      results.push({ component: 'Spark Core Sensor Bus', status: 'WARN', detail: 'Awaiting Spark Core UART/USB packets (COM6 @ 115200).', fixCmd: 'heal-spark' });
    }

    // Port 3: Online Cloud Relay / MQTT Redundancy
    if (conn.onlineRelayActive || conn.mqttConnected) {
      results.push({ component: 'Online Cloud Redundancy', status: 'OK', detail: `${conn.mqttConnected ? 'MQTT Live' : ''}${conn.mqttConnected && conn.onlineRelayActive ? ' + ' : ''}${conn.onlineRelayActive ? 'HTTP Relay Live' : ''}` });
    } else {
      results.push({ component: 'Online Cloud Redundancy', status: 'WARN', detail: 'Running local-only. Enable Auto-Push or MQTT for internet redundancy.', fixCmd: 'heal-cloud' });
    }

    // Sensor 1: DHT22 Climate
    if (Number.isNaN(t.temp) || t.temp < -10 || t.temp > 70) {
      results.push({ component: 'DHT22 Climate Sensor', status: 'FAULT', detail: `Invalid reading (${t.temp}°C) — check pull-up resistor on Pin D2/GPIO13.`, fixCmd: 'heal-sensors' });
    } else if (t.temp > 30) {
      results.push({ component: 'DHT22 Climate Sensor', status: 'WARN', detail: `High ambient temperature (${t.temp.toFixed(1)}°C).`, fixCmd: 'heal-climate' });
    } else {
      results.push({ component: 'DHT22 Climate Sensor', status: 'OK', detail: `Nominal (${t.temp.toFixed(1)}°C · ${t.hum.toFixed(0)}% RH)` });
    }

    // Sensor 2: MQ-2 Gas / Smoke
    if (t.gas > 350) {
      results.push({ component: 'MQ-2 Gas & Smoke', status: 'FAULT', detail: `Hazardous gas level (${Math.round(t.gas)} ppm)!`, fixCmd: 'heal-gas' });
    } else {
      results.push({ component: 'MQ-2 Gas & Smoke', status: 'OK', detail: `Air clean (${Math.round(t.gas)} ppm)` });
    }

    // Sensor 3: ZMPT101B + ACS712 AC Grid
    if (t.voltage > 252 || (t.voltage > 0 && t.voltage < 190)) {
      results.push({ component: 'AC Mains Grid (ZMPT101B)', status: 'FAULT', detail: `Grid anomaly (${t.voltage.toFixed(1)}V · ${t.power.toFixed(0)}W).`, fixCmd: 'heal-grid' });
    } else {
      results.push({ component: 'AC Mains Grid (ZMPT101B)', status: 'OK', detail: `Stable (${t.voltage.toFixed(1)}V · ${t.current.toFixed(2)}A · ${t.power.toFixed(0)}W)` });
    }

    // Sensor 4: UPS Battery Pack
    if (t.battPct < 25) {
      results.push({ component: 'UPS Battery Pack (Pin A3)', status: 'WARN', detail: `Low backup battery (${Math.round(t.battPct)}% · ${t.battV.toFixed(2)}V).`, fixCmd: 'heal-battery' });
    } else {
      results.push({ component: 'UPS Battery Pack (Pin A3)', status: 'OK', detail: `Healthy (${Math.round(t.battPct)}% · ${t.battV.toFixed(2)}V)` });
    }

    this.diagnostics = results;

    // Autonomous Auto-Healing Pass
    if (this.config.autoHeal || triggerHeal) {
      this.executeAutoHeal(results, triggerHeal);
    }

    store.emit('ai');
    return results;
  }

  executeAutoHeal(results, manual = false) {
    const t = store.state.telemetry;
    let healedCount = 0;

    // 1. Heal Gas Hazard
    if (t.gas > 350) {
      const fan = store.state.actuators.find((a) => a.id === 'exhaustFan');
      const valve = store.state.actuators.find((a) => a.id === 'gasValve');
      if (!fan?.state || valve?.state) {
        store.setActuator('exhaustFan', true, 'AI Auto-Heal');
        store.setActuator('gasValve', false, 'AI Auto-Heal');
        onlineTelemetry.sendRemoteCommand('exhaustFan', true);
        this.logDecision('HEAL', `Gas ${Math.round(t.gas)} ppm -> Forced Exhaust Fan ON & Gas Valve SHUTOFF.`);
        healedCount++;
      }
    }

    // 2. Heal High Temp
    if (t.temp > 30 && this.config.autoControl) {
      const ac = store.state.actuators.find((a) => a.id === 'inverterAc');
      if (!ac?.state) {
        store.state.acMode = 'cool';
        store.setActuator('inverterAc', true, 'AI Auto-Control');
        onlineTelemetry.sendRemoteCommand('inverterAc', true);
        this.logDecision('CONTROL', `Ambient ${t.temp.toFixed(1)}°C -> Engaged Inverter AC Cooling.`);
        healedCount++;
      }
    }

    // 3. Heal Grid Overvoltage
    if (t.voltage > 252) {
      const brk = store.state.actuators.find((a) => a.id === 'mainsBreaker');
      if (brk?.state) {
        store.setActuator('mainsBreaker', false, 'AI Auto-Heal');
        this.logDecision('HEAL', `Overvoltage ${t.voltage.toFixed(1)}V -> Tripped Mains Breaker to protect hardware.`);
        healedCount++;
      }
    }

    // 4. Heal Low Battery (Shed non-critical loads)
    if (t.battPct < 25 && this.config.autoControl) {
      store.setActuator('floodlights', false, 'AI Battery Save');
      store.state.acMode = 'eco';
      this.logDecision('HEAL', `Low UPS (${Math.round(t.battPct)}%) -> Shed floodlights & switched AC to Eco.`);
      healedCount++;
    }

    // 5. Manual Heal All: Ping Spark Core + Push Cloud Relay + Recover nominal fault alarms
    if (manual) {
      onlineTelemetry.sendEspCamCmd('PING');
      if (!store.state.connection.onlineRelayActive) {
        onlineTelemetry.pushTelemetryToRelay();
      }
      this.logDecision('HEAL', `Completed full self-healing sweep (${healedCount} automatic corrective action(s) + Spark PING + Cloud Sync).`);
    }
  }

  startWatchdog() {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.runFullAudit(false);
    this.watchdogTimer = setInterval(() => this.runFullAudit(false), 8000);
  }

  /* =========================================================================
   * 3. INTERACTIVE AI EXPERT DIAGNOSTIC ASSISTANT
   * ========================================================================= */
  async executeAgentAction(actionObj) {
    if (!actionObj || !actionObj.action) return '';
    const a = actionObj.action;
    if (a === 'select_board' && actionObj.boardId) {
      store.state.activeBoardId = actionObj.boardId;
      store.save();
      const b = getBoardProfile(actionObj.boardId);
      store.addDailyTask('human', `AI Agent switched active board to ${b.name}.`);
      return `Switched active board to **${b.name}** (${b.onlineFlasherName}).`;
    }
    if (a === 'build_ui' && Array.isArray(actionObj.sensors)) {
      const patch = {};
      actionObj.sensors.forEach((k) => { patch[k] = 0; });
      store.updateTelemetry(patch, 'AI Dynamic UI');
      store.addDailyTask('human', `AI Agent generated dynamic Home UI cards for: ${actionObj.sensors.join(', ')}.`);
      return `Created live Home sensor cards for: ${actionObj.sensors.join(', ')}.`;
    }
    if (a === 'pull_thingspeak') {
      const r = await onlineTelemetry.fetchThingSpeak();
      store.addDailyTask('autonomous', `Agent pulled ThingSpeak channel (${r.ok ? 'OK' : r.error}).`);
      return r.ok ? 'Pulled & auto-mapped ThingSpeak telemetry.' : `ThingSpeak: ${r.error}`;
    }
    if (a === 'send_telegram' && actionObj.cmd) {
      const r = await onlineTelemetry.sendTelegramControlCmd(actionObj.cmd);
      store.addDailyTask('human', `Agent sent Telegram command "${actionObj.cmd}".`);
      return r.ok ? `Sent Telegram command "${actionObj.cmd}".` : `Telegram: ${r.error}`;
    }
    if (a === 'control_actuator' && actionObj.id) {
      store.setActuator(actionObj.id, Boolean(actionObj.state), 'AI Agent');
      await onlineTelemetry.sendRemoteCommand(actionObj.id, Boolean(actionObj.state));
      store.addDailyTask('autonomous', `Agent set ${actionObj.id} -> ${actionObj.state ? 'ON' : 'OFF'}.`);
      return `Set ${actionObj.id} to ${actionObj.state ? 'ON' : 'OFF'}.`;
    }
    if (a === 'run_audit') {
      this.runFullAudit(true);
      return 'Ran full hardware/port audit & auto-heal sweep.';
    }
    return '';
  }

  async askExpert(promptText) {
    const q = String(promptText || '').trim();
    if (!q) return;
    this.chatLog.push({ role: 'user', text: q });
    store.addDailyTask('human', `Asked AI Expert: "${q.slice(0, 70)}"`);
    store.emit('ai');

    const s = store.state;
    const t = s.telemetry;
    const activeBoard = getBoardProfile(s.activeBoardId);

    // 1. REAL LLM Path (Free Google Gemini 2.0 Flash / Gemma 3 via Google AI Studio key)
    if (this.geminiApiKey) {
      this.chatLog.push({ role: 'ai', text: `Running ${this.llmModel}...` });
      store.emit('ai');
      try {
        const systemPrompt = `You are the Agentic AI Expert inside Sanctuary OS (a universal multi-board IoT telemetry hub).
Active Board: ${activeBoard.name} (${activeBoard.onlineFlasherName}).
Available Boards: ${BOARD_PROFILES.map((b) => b.id).join(', ')}.
Live Telemetry: Temp=${t.temp}C, Hum=${t.hum}%, Dist=${t.distance}cm, Gas=${t.gas}ppm, Voltage=${t.voltage}V, Power=${t.power}W, DynamicChannels=${Object.keys(s.dynamicChannels).join(',') || 'none'}.
Vision AI: ${this.visionMetrics.backend} (${this.visionMetrics.lastInferenceMs}ms, ${this.visionMetrics.framesAnalyzed} frames).
${this.attachedDocs ? `User-Provided Board/Service Documentation:\n${this.attachedDocs.slice(0, 3000)}\n` : ''}
If the user mentions an unmapped/new board or service without docs, ask them to paste its pinout/documentation so you can generate exact firmware and UI.
To execute an action in the app, include a JSON line formatted as:
[[ACTION:{"action":"select_board","boardId":"esp32"}]] or [[ACTION:{"action":"build_ui","sensors":["dht11","lm35","ldr","rotary"]}]] or [[ACTION:{"action":"pull_thingspeak"}]] or [[ACTION:{"action":"send_telegram","cmd":"/photo"}]] or [[ACTION:{"action":"control_actuator","id":"exhaustFan","state":true}]] or [[ACTION:{"action":"run_audit"}]].
Be concise, practical, and provide compiled-ready code + online flasher link when generating firmware.`;

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.llmModel)}:generateContent?key=${encodeURIComponent(this.geminiApiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\nUser: ${q}` }] }]
          })
        });
        const data = await res.json();
        let text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        this.chatLog.pop();
        if (text) {
          // Execute any [[ACTION:{...}]] tool calls emitted by Gemini/Gemma
          const actionMatches = [...text.matchAll(/\[\[ACTION:(\{.*?\})\]\]/g)];
          const execNotes = [];
          for (const m of actionMatches) {
            try {
              const note = await this.executeAgentAction(JSON.parse(m[1]));
              if (note) execNotes.push(`⚡ ${note}`);
            } catch { /* ignore malformed action */ }
          }
          text = text.replace(/\[\[ACTION:\{.*?\}\]\]/g, '').trim();
          if (execNotes.length) text += `\n\n${execNotes.join('\n')}`;
          this.chatLog.push({ role: 'ai', text });
          store.emit('ai');
          return;
        }
        throw new Error(data?.error?.message || `HTTP ${res.status}`);
      } catch (err) {
        this.chatLog.pop();
        this.chatLog.push({ role: 'ai', text: `Model error (${err.message}) — running local agentic fallback.` });
      }
    }

    // 2. Local Agentic Fallback (executes real tools + handles code patching & unmapped boards)
    const low = q.toLowerCase();
    let reply = '';

    if (q.includes('void setup') || q.includes('void loop') || q.includes('#define')) {
      const res = patchSketchWithTelemetry(q);
      const sensorKeys = res.analysis.pins.map((p) => p.symbol.toLowerCase().replace(/^pin_/, ''));
      if (sensorKeys.length) await this.executeAgentAction({ action: 'build_ui', sensors: sensorKeys });
      reply = `Detected **${res.analysis.board}** with ${res.analysis.pins.length} pins (${res.analysis.pins.map((p) => `${p.pin}:${p.guess}`).join(', ')}).\nI injected the Sanctuary OS JSON Telemetry Engine and created matching Home sensor cards!\n\n\`\`\`cpp\n${res.patchedCode}\n\`\`\``;
    } else if (low.includes('thingspeak')) {
      reply = await this.executeAgentAction({ action: 'pull_thingspeak' });
    } else if (low.includes('telegram') || low.includes('/photo')) {
      reply = await this.executeAgentAction({ action: 'send_telegram', cmd: low.includes('status') ? '/status' : '/photo' });
    } else if (low.includes('audit') || low.includes('heal') || low.includes('check')) {
      reply = await this.executeAgentAction({ action: 'run_audit' });
    } else if (low.includes('unmapped') || low.includes('new board') || low.includes('custom') || low.includes('esp') || low.includes('stm32') || low.includes('pico') || low.includes('uno')) {
      const target = low.includes('esp32') ? 'esp32' : low.includes('stm32') ? 'stm32' : low.includes('pico') ? 'rp2040' : low.includes('uno') ? 'arduino_uno' : 'custom';
      const note = await this.executeAgentAction({ action: 'select_board', boardId: target });
      const b = getBoardProfile(target);
      reply = `${note}\nOnline Flasher: **${b.onlineFlasherName}** ${b.onlineFlasherUrl ? `(${b.onlineFlasherUrl})` : ''}.\nPaste your board's pinout/documentation or existing .ino sketch right here (or click "Attach Docs") and I will generate the telemetry firmware and build the live sensor interface automatically!`;
    } else {
      reply = `Active Board: **${activeBoard.name}** | Vision: ${this.visionMetrics.backend} (${this.visionMetrics.lastInferenceMs}ms).\nAdd a free Google AI Studio key (Gemini 2.0 Flash or Gemma 3) above for full autonomous code generation & service orchestration, or paste any .ino sketch / board docs here to auto-map & build its UI!`;
    }

    this.chatLog.push({ role: 'ai', text: reply });
    if (this.chatLog.length > 30) this.chatLog.splice(0, 2);
    store.emit('ai');
  }
}

export const aiExpert = new AiExpertEngine();
