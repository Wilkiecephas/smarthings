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
    this.visionTimer = null;
    this.watchdogTimer = null;
    this.detections = []; // [{ category, label, score, ts, bbox }]
    this.diagnostics = []; // [{ component, status: 'OK'|'WARN'|'FAULT', detail, fixCmd }]
    this.decisions = [
      { ts: new Date().toLocaleTimeString(), kind: 'INIT', text: 'AI Expert Watchdog ready. Add a Gemini API key for live LLM reasoning, or use Vision AI & Sketch Patcher.' }
    ];
    this.chatLog = [
      { role: 'ai', text: 'Ready! Enter a Google Gemini API key above for real live LLM troubleshooting & code generation, or use the quick diagnostic buttons for instant local hardware audits.' }
    ];
    this.startWatchdog();
  }

  setGeminiKey(key) {
    this.geminiApiKey = String(key || '').trim();
    try { localStorage.setItem('sanctuary_gemini_key', this.geminiApiKey); } catch { /* noop */ }
    store.emit('ai');
  }

  logDecision(kind, text) {
    this.decisions.unshift({ ts: new Date().toLocaleTimeString(), kind, text });
    if (this.decisions.length > 40) this.decisions.pop();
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
  async askExpert(promptText) {
    const q = String(promptText || '').trim();
    if (!q) return;
    this.chatLog.push({ role: 'user', text: q });
    store.emit('ai');

    const s = store.state;
    const t = s.telemetry;

    // REAL LLM Path: Google Gemini API when key is configured
    if (this.geminiApiKey) {
      this.chatLog.push({ role: 'ai', text: 'Thinking via Gemini AI...' });
      store.emit('ai');
      try {
        const ctx = `Facility: ${s.facilityName} (${s.premiseModel}). Live Telemetry: Temp=${t.temp}C, Hum=${t.hum}%, Dist=${t.distance}cm, PIR=${t.pir}, Gas=${t.gas}ppm, Voltage=${t.voltage}V, Power=${t.power}W, UPS=${t.battPct}%, Source=${t.lastSource}. Vision Backend=${this.visionMetrics.backend}, Frames=${this.visionMetrics.framesAnalyzed}.`;
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(this.geminiApiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `You are Sanctuary OS IoT Hardware & Telemetry Expert. Be concise and practical.\nLive System Context: ${ctx}\nUser: ${q}` }] }]
          })
        });
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        this.chatLog.pop(); // remove "Thinking..."
        if (text) {
          this.chatLog.push({ role: 'ai', text });
          store.emit('ai');
          return;
        }
        throw new Error(data?.error?.message || `HTTP ${res.status}`);
      } catch (err) {
        this.chatLog.pop();
        this.chatLog.push({ role: 'ai', text: `Gemini API error (${err.message}) — falling back to local diagnostics.` });
      }
    }

    const low = q.toLowerCase();
    let reply = '';

    if (low.includes('audit') || low.includes('check') || low.includes('port') || low.includes('status')) {
      const diag = this.runFullAudit(false);
      const ok = diag.filter((d) => d.status === 'OK').length;
      const issues = diag.filter((d) => d.status !== 'OK').map((d) => `${d.component}: ${d.detail}`).join(' | ');
      reply = `[Local Audit] ${ok}/${diag.length} subsystems healthy. ${issues || 'All ports & sensors nominal!'}`;
    } else if (low.includes('heal') || low.includes('fix')) {
      this.runFullAudit(true);
      reply = '[Local Auto-Heal] Executed safety sweep: verified gas/grid/climate interlocks, sent CMD,PING to Spark Core, and synced Cloud Relay.';
    } else if (low.includes('esp') || low.includes('camera') || low.includes('wifi') || low.includes('spark')) {
      reply = `[Local Diagnostics] ESP32-CAM: ${s.connection.espCamConnected ? 'CONNECTED' : 'NOT LINKED'} (${onlineTelemetry.getEspCamBaseUrl()}). Spark Core: ${t.sparkOnline ? 'ONLINE' : 'STANDBY'}. Go to Studio & Boards to flash or connect USB.`;
    } else if (low.includes('energy') || low.includes('power') || low.includes('optimize')) {
      s.acMode = 'eco';
      s.targetTemp = 25.0;
      store.setActuator('floodlights', false, 'AI Optimize');
      reply = `[Local Optimizer] Set AC to Eco (25.0°C) & turned off floodlights. Current draw: ${Math.round(t.power)}W (${t.voltage.toFixed(1)}V).`;
    } else {
      reply = `[Local Rule Engine] Live: ${t.temp.toFixed(1)}°C, Dist ${t.distance.toFixed(1)}cm, Air ${Math.round(t.gas)}ppm, Grid ${t.voltage.toFixed(1)}V. Add a Google Gemini API Key above for full conversational AI & custom code generation.`;
    }

    this.chatLog.push({ role: 'ai', text: reply });
    if (this.chatLog.length > 24) this.chatLog.splice(0, 2);
    store.emit('ai');
  }
}

export const aiExpert = new AiExpertEngine();
