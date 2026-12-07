/**
 * UNIVERSAL BOARD AUTO-MAPPER — Sanctuary OS v2.5
 * Automatically identifies USB boards (Arduino Uno/Mega, Spark Core, ESP32, STM32, Pico)
 * and maps ANY raw telemetry format (JSON, KEY:VAL, CSV, natural Serial.println, ThingSpeak field1..field8)
 * into standardized Sanctuary OS channels with zero manual configuration!
 */

import { SENSOR_TEMPLATES, serialOutputExaminer } from '../data/sensorCatalog.js';

const USB_BOARD_SIGNATURES = [
  { vid: 0x2341, name: 'Arduino Uno / Mega (Official)', defaultBaud: 9600, family: 'arduino' },
  { vid: 0x2A03, name: 'Arduino Uno / Mega (Org)', defaultBaud: 9600, family: 'arduino' },
  { vid: 0x1D50, name: 'Particle Spark Core (STM32)', defaultBaud: 115200, family: 'spark' },
  { vid: 0x2B04, name: 'Particle Photon / Argon', defaultBaud: 115200, family: 'spark' },
  { vid: 0x10C4, name: 'ESP32 / CP210x Bridge', defaultBaud: 115200, family: 'esp32' },
  { vid: 0x1A86, name: 'Arduino / ESP32 (CH340)', defaultBaud: 9600, family: 'arduino' },
  { vid: 0x303A, name: 'ESP32-S2 / S3 / C3 Native USB', defaultBaud: 115200, family: 'esp32' },
  { vid: 0x0483, name: 'STM32 Nucleo / Blue Pill', defaultBaud: 115200, family: 'stm32' },
  { vid: 0x2E8A, name: 'Raspberry Pi Pico (RP2040)', defaultBaud: 115200, family: 'pico' }
];

// Synonym dictionary for zero-config key mapping (includes 12-in-1 Uno Shield: DHT11, LM35, Rotary, IR, LDR)
const KEY_SYNONYMS = {
  temp: ['temp', 'temperature', 't', 'tmp', 'celsius', 'temp_c', 'dht_t', 'dht11', 'lm35', 'lm32', 'ambient', 'deg'],
  hum: ['hum', 'humidity', 'rh', 'h', 'dht_h', 'moisture', 'soil'],
  distance: ['dist', 'distance', 'cm', 'sonar', 'ultrasonic', 'hcsr04', 'range', 'level', 'tank'],
  pir: ['pir', 'motion', 'mov', 'movement', 'intrusion', 'human', 'occupancy', 'hcsr501', 'ir', 'ir_val', 'obstacle'],
  radar: ['radar', 'doppler', 'rcwl', 'microwave', 'rad'],
  gas: ['gas', 'smoke', 'mq2', 'mq', 'ppm', 'lpg', 'air', 'aqi', 'co2', 'voc'],
  voltage: ['volt', 'voltage', 'vac', 'v', 'ac_v', 'grid_v', 'mains', 'zmpt'],
  current: ['curr', 'current', 'amp', 'amps', 'i', 'acs', 'acs712', 'load_a'],
  power: ['power', 'watt', 'watts', 'w', 'p', 'load_w'],
  energy: ['energy', 'kwh', 'wh', 'e'],
  door: ['door', 'reed', 'contact', 'gate', 'entry', 'mc38', 'btn', 'button', 'sw'],
  lightLux: ['ldr', 'light', 'lux', 'lum', 'bright', 'brightness', 'photo', 'light_val'],
  lightPct: ['lightpct', 'dim', 'dimmer', 'pwm', 'lamp', 'rotary', 'pot', 'knob', 'rotation'],
  battV: ['battv', 'batt_v', 'vbat', 'battery_v'],
  battPct: ['batt', 'battpct', 'batt_pct', 'battery', 'ups', 'soc']
};

export class UniversalBoardMapper {
  constructor() {
    this.lastDetectedBoard = 'Auto-Detect';
    this.lastDetectedFormat = 'Waiting for data...';
    this.activeMap = {}; // { rawKey: canonicalKey }
    this.customAliases = {}; // user overrides
    this.predictedSensors = []; // [{ id, model, name, confidence, pin, source }]
  }

  /**
   * Predict & classify attached sensors against the ENTIRE 127-sensor catalog (SENSOR_TEMPLATES)
   * using both regex signatures (serialOutputExaminer) and numeric range heuristics!
   */
  predictSensorsFromLine(rawText, patch = {}) {
    const found = new Map();

    // 1. Run full 127-sensor regex examiner
    try {
      const exam = serialOutputExaminer.examine(rawText || '');
      (exam?.matches || []).slice(0, 8).forEach((m) => {
        found.set(m.template.id, {
          id: m.template.id,
          model: m.template.model,
          name: m.template.name,
          confidence: m.confidence,
          pin: (m.template.pins || []).slice(0, 2).join(' / '),
          source: '127-Sensor DB Match'
        });
      });
    } catch { /* noop */ }

    // 2. Range & Shield-aware prediction (e.g. Arduino Uno 12-in-1 Shield: DHT11, LM35, LDR, Rotary, IR)
    const addByModel = (query, conf, pinHint) => {
      const tpl = SENSOR_TEMPLATES.find((s) => s.id === query || s.model.toLowerCase().includes(query));
      if (tpl && !found.has(tpl.id)) {
        found.set(tpl.id, {
          id: tpl.id,
          model: tpl.model,
          name: tpl.name,
          confidence: conf,
          pin: pinHint || (tpl.pins || [])[0] || 'Auto',
          source: 'Signal Prediction'
        });
      }
    };

    if (patch.temp !== undefined && patch.hum !== undefined) addByModel('dht11', 94, 'D4 / D2');
    if (/lm35|lm32/i.test(rawText || '')) addByModel('lm35', 96, 'A2 Analog');
    if (patch.lightLux !== undefined || /ldr/i.test(rawText || '')) addByModel('ldr', 93, 'A1 / A7 ADC');
    if (/rotary|pot|rotation/i.test(rawText || '') || patch.lightPct !== undefined) {
      found.set('rotary_pot', { id: 'rotary_pot', model: 'Rotary Potentiometer', name: '10k Analog Rotation Knob (12-in-1 Shield)', confidence: 95, pin: 'A0 ADC', source: 'Shield Prediction' });
    }
    if (/\"ir\"|ir_receiver|ir:/i.test(rawText || '')) {
      found.set('ir_rx', { id: 'ir_rx', model: 'VS1838B IR', name: 'Infrared Receiver / Obstacle (12-in-1 Shield)', confidence: 92, pin: 'D6 Digital', source: 'Shield Prediction' });
    }
    if (patch.distance !== undefined && patch.distance > 0) addByModel('hcsr04', 95, 'Trig/Echo');
    if (patch.gas !== undefined && patch.gas > 0) addByModel('mq2', 91, 'A3 / GPIO36');
    if (patch.voltage !== undefined && patch.voltage > 50) addByModel('zmpt101b', 95, 'A0 / GPIO39');
    if (patch.current !== undefined && patch.current > 0) addByModel('acs712_20', 92, 'A1 / GPIO34');
    if (patch.pir !== undefined) addByModel('hcsr501', 88, 'D3 / GPIO12');

    if (found.size > 0) {
      this.predictedSensors = [...found.values()].sort((a, b) => b.confidence - a.confidence);
    }
    return this.predictedSensors;
  }

  identifyUsbPort(port) {
    try {
      const info = port?.getInfo?.() || {};
      const match = USB_BOARD_SIGNATURES.find((s) => s.vid === info.usbVendorId);
      if (match) {
        this.lastDetectedBoard = match.name;
        return match;
      }
      if (info.usbVendorId) {
        const hex = `0x${info.usbVendorId.toString(16).toUpperCase()}`;
        this.lastDetectedBoard = `USB Serial (${hex})`;
        return { name: this.lastDetectedBoard, defaultBaud: 115200, family: 'generic' };
      }
    } catch { /* noop */ }
    return { name: 'Universal Serial Board', defaultBaud: 115200, family: 'generic' };
  }

  resolveCanonicalKey(rawKey) {
    const clean = String(rawKey || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!clean) return null;
    if (this.customAliases[clean]) return this.customAliases[clean];

    for (const [canonical, synonyms] of Object.entries(KEY_SYNONYMS)) {
      if (synonyms.includes(clean)) return canonical;
    }
    // Partial substring fallback (e.g. "room_temperature_c" -> "temp")
    for (const [canonical, synonyms] of Object.entries(KEY_SYNONYMS)) {
      if (synonyms.some((syn) => syn.length >= 3 && clean.includes(syn))) {
        return canonical;
      }
    }
    return null;
  }

  /**
   * Auto-map ANY raw serial / MQTT / HTTP string into canonical Sanctuary OS fields.
   * Returns { patch, board, format, mappedKeys } or null.
   */
  autoMapRawLine(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;

    const mappedKeys = {};
    const patch = {};
    let board = this.lastDetectedBoard;
    let format = 'Unknown';

    // 1. Spark Core 16-field CSV: TEMP,t,h,dist,motion,volt,curr,power,energy,gas,door,radar,battV,battPct,fan,lightPct,muted
    if (text.startsWith('TEMP,')) {
      const parts = text.slice(5).split(',').map((n) => parseFloat(n.trim()));
      if (parts.length >= 10 && !Number.isNaN(parts[0])) {
        format = 'Spark Core 16-Field CSV';
        board = 'Spark Core (STM32)';
        Object.assign(patch, {
          temp: parts[0], hum: parts[1], distance: parts[2], pir: parts[3],
          voltage: parts[4], current: parts[5], power: parts[6], energy: parts[7],
          gas: parts[8] > 1 ? parts[8] : (parts[8] ? 420 : 165), door: parts[9],
          sparkOnline: true
        });
        if (parts.length >= 16) {
          patch.radar = parts[10];
          patch.battV = parts[11];
          patch.battPct = parts[12];
          patch.fan = parts[13];
          patch.lightPct = parts[14];
        }
        this.lastDetectedBoard = board;
        this.lastDetectedFormat = format;
        this.activeMap = { 'col[0]': 'temp', 'col[1]': 'hum', 'col[2]': 'distance', 'col[3]': 'pir', 'col[4]': 'voltage', 'col[5]': 'current', 'col[8]': 'gas', 'col[9]': 'door', 'col[12]': 'battPct' };
        return { patch, board, format, mappedKeys: this.activeMap };
      }
    }

    // 2. JSON object anywhere on the line
    const jStart = text.indexOf('{');
    const jEnd = text.lastIndexOf('}');
    if (jStart !== -1 && jEnd > jStart) {
      try {
        const obj = JSON.parse(text.slice(jStart, jEnd + 1));
        format = 'JSON Telemetry';
        if (obj.board) board = String(obj.board);
        Object.entries(obj).forEach(([k, v]) => {
          const num = typeof v === 'boolean' ? (v ? 1 : 0) : parseFloat(v);
          const canon = this.resolveCanonicalKey(k);
          if (canon && !Number.isNaN(num)) {
            patch[canon] = num;
            mappedKeys[k] = canon;
          }
        });
        if (Object.keys(patch).length > 0) {
          this.lastDetectedBoard = board;
          this.lastDetectedFormat = format;
          this.activeMap = { ...this.activeMap, ...mappedKeys };
          this.predictSensorsFromLine(text, patch);
          return { patch, board, format, mappedKeys };
        }
      } catch { /* fall through to key:val */ }
    }

    // 3. KEY:VAL or KEY=VAL or natural Arduino Serial.println ("Temp: 24.5 C, Dist: 18 cm, LDR: 620")
    const pairRegex = /([A-Za-z][A-Za-z0-9_ ]{0,18}?)\s*[:=]\s*([-+]?\d+(?:\.\d+)?)/g;
    let m;
    while ((m = pairRegex.exec(text)) !== null) {
      const rawKey = m[1].trim();
      const val = parseFloat(m[2]);
      const canon = this.resolveCanonicalKey(rawKey);
      if (canon && !Number.isNaN(val)) {
        patch[canon] = val;
        mappedKeys[rawKey] = canon;
      }
    }

    // Keyword boolean detection for natural Arduino prints ("Motion Detected!", "Gas Alert", "Door Open")
    if (/motion\s*detect|pir\s*high|intruder/i.test(text)) { patch.pir = 1; mappedKeys['text'] = 'pir'; }
    if (/door\s*open|reed\s*open/i.test(text)) { patch.door = 1; mappedKeys['text'] = 'door'; }
    if (/gas\s*alert|smoke\s*detect/i.test(text)) { patch.gas = 460; mappedKeys['text'] = 'gas'; }

    if (Object.keys(patch).length > 0) {
      format = 'Key-Value / Arduino Serial';
      if (board === 'Auto-Detect') board = 'Arduino / Universal MCU';
      this.lastDetectedBoard = board;
      this.lastDetectedFormat = format;
      this.activeMap = { ...this.activeMap, ...mappedKeys };
      this.predictSensorsFromLine(text, patch);
      return { patch, board, format, mappedKeys };
    }

    // 4. Plain numeric CSV fallback (e.g. "24.5, 56.0, 18.2, 0, 512")
    const rawNums = text.split(/[,\s;|]+/).map((x) => parseFloat(x)).filter((n) => !Number.isNaN(n));
    if (rawNums.length >= 2 && rawNums.length <= 10 && /^[\d.,\s;|-]+$/.test(text)) {
      format = `Auto-Heuristic CSV (${rawNums.length} cols)`;
      const defaultOrder = ['temp', 'hum', 'distance', 'pir', 'lightLux', 'gas', 'voltage', 'current'];
      rawNums.forEach((n, idx) => {
        const key = defaultOrder[idx];
        if (key) {
          patch[key] = n;
          mappedKeys[`col_${idx + 1}`] = key;
        }
      });
      this.lastDetectedBoard = board === 'Auto-Detect' ? 'Arduino CSV Node' : board;
      this.lastDetectedFormat = format;
      this.activeMap = { ...this.activeMap, ...mappedKeys };
      return { patch, board: this.lastDetectedBoard, format, mappedKeys };
    }

    return null;
  }

  /**
   * Auto-map a ThingSpeak API response ({ channel: { field1: "Temp", ... }, feeds: [{ field1: "25.4", ... }] })
   * Uses ThingSpeak's OWN channel field labels so ANY client's channel maps automatically!
   */
  autoMapThingSpeak(tsResponse) {
    const channel = tsResponse?.channel || {};
    const feed = Array.isArray(tsResponse?.feeds) ? tsResponse.feeds[tsResponse.feeds.length - 1] : tsResponse;
    if (!feed) return null;

    const patch = {};
    const mappedKeys = {};
    const fallbackOrder = ['temp', 'hum', 'distance', 'pir', 'current', 'voltage', 'power', 'gas'];

    for (let i = 1; i <= 8; i++) {
      const fKey = `field${i}`;
      const rawVal = feed[fKey];
      if (rawVal === undefined || rawVal === null || rawVal === '') continue;
      const num = parseFloat(rawVal);
      if (Number.isNaN(num)) continue;

      const label = channel[fKey] || '';
      const canon = this.resolveCanonicalKey(label) || fallbackOrder[i - 1];
      if (canon) {
        patch[canon] = num;
        mappedKeys[label ? `${fKey} (${label})` : fKey] = canon;
      }
    }

    if (Object.keys(patch).length > 0) {
      this.lastDetectedBoard = channel.name || `ThingSpeak #${channel.id || 'Cloud'}`;
      this.lastDetectedFormat = 'ThingSpeak Cloud Auto-Map';
      this.activeMap = mappedKeys;
      return { patch, board: this.lastDetectedBoard, format: this.lastDetectedFormat, mappedKeys, entryId: feed.entry_id, createdAt: feed.created_at };
    }
    return null;
  }
}

export const universalMapper = new UniversalBoardMapper();
