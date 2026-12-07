/**
 * Reactive Centralized State Store for Sanctuary OS v2
 * Persists facility settings, theme, premise model, custom zones, cloud configs,
 * actuators, rules, alarms, and gallery snapshots to localStorage.
 */

import { PREMISE_MODELS, DEFAULT_ACTUATORS, DEFAULT_RULES } from '../data/premiseModels.js';
import { captureHudSnapshot } from './snapshotCanvas.js';

const STORAGE_KEY = 'sanctuary_v25_state';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

class StateStore {
  constructor() {
    this.listeners = new Set();
    this.state = this.createInitialState();
    this.load();
    this.ensureGallerySeeded();
  }

  createInitialState() {
    return {
      facilityName: 'KyU Telemetry Lab 4',
      activeView: 'monitor',
      activeBoardId: 'arduino_uno',
      boardConfig: {
        configured: false,
        hasVision: true,
        radarTemplate: 'radar', // 'radar' | 'simple'
        confirmedSensors: ['climate', 'radar', 'light', 'energy'],
        customNotes: ''
      },
      activeSiteId: 'site_kyu',
      siteGps: { lat: 0.3476, lng: 32.6285, place: 'Kyambogo, Kampala' },
      sites: [
        { id: 'site_kyu', name: 'KyU Telemetry Lab 4', premiseModel: 'home', boardId: 'arduino_uno', lat: 0.3476, lng: 32.6285, place: 'Kyambogo, Kampala', notes: 'Main smart premise & Arduino 12-in-1 testbench' },
        { id: 'site_agri', name: 'Entebbe Smart Farm', premiseModel: 'greenhouse', boardId: 'esp32', lat: 0.0512, lng: 32.4637, place: 'Entebbe, Uganda', notes: 'Hydroponics & drip irrigation telemetry' },
        { id: 'site_mine', name: 'Kilembe Mine Shaft 2', premiseModel: 'mining', boardId: 'stm32', lat: 0.2073, lng: 30.0067, place: 'Kasese, Uganda', notes: 'Ventilation, methane & dewatering monitoring' }
      ],
      dismissedTip: false,
      premiseModel: 'home',
      theme: 'dark-neon',
      autoMatchTheme: true,
      autoSceneByTime: true,
      activeSceneId: null,
      lastAutoTimeSlot: null,
      simulatorEnabled: false, // Real hardware first! User can opt into Demo Sim anytime.
      selectedZoneId: 'living',
      dynamicChannels: {}, // Auto-built from live board packets: { key: { label, value, unit, status, updatedAt } }
      dailyTasks: {
        autonomous: [
          { ts: new Date().toLocaleTimeString(), text: 'Initialized time-based scene scheduler & hardware watchdog.' }
        ],
        human: []
      },
      cameraAi: {
        timestamp: true,
        motionBoxes: true,
        neuralObj: true,
        autoSnap: true,
        sensitivity: 42
      },
      fleet: {}, // Multi-colleague live boards: { deviceId: { deviceId, board, lastSeen, payload } }
      twinOverlays: {
        radar: true,
        sonar: true,
        pir: true,
        cam: true,
        interference: false
      },
      customZones: clone(
        Object.fromEntries(
          Object.entries(PREMISE_MODELS).map(([k, v]) => [k, v.zones])
        )
      ),
      telemetry: {
        temp: 0,
        hum: 0,
        gas: 0,
        voltage: 0,
        current: 0,
        power: 0,
        energyKwh: 0,
        distance: 0,
        pir: 0,
        radar: 0,
        door: 0,
        lightLux: 0,
        battV: 0,
        battPct: 0,
        lightPct: 0,
        sparkOnline: false,
        sparkPkts: 0,
        camReady: false,
        sdReady: false,
        espIp: '',
        lastSource: 'Awaiting Real Hardware',
        lastUpdated: Date.now()
      },
      targetTemp: 23.0,
      acMode: 'cool',
      history: {
        temp: [24.1, 24.2, 24.3, 24.4, 24.5, 24.3, 24.4, 24.4],
        hum: [55, 55.4, 56.0, 56.2, 55.8, 56.1, 56.3, 56.2],
        gas: [165, 168, 170, 174, 171, 169, 173, 172],
        voltage: [236.8, 237.1, 237.4, 237.0, 236.9, 237.6, 237.5, 237.4]
      },
      sensorOffsets: {
        temp: 0,
        hum: 0,
        gas: 0,
        voltage: 0
      },
      sensorEnabled: {
        temp: true,
        hum: true,
        gas: true,
        voltage: true,
        distance: true,
        pir: true,
        radar: true,
        door: true
      },
      actuators: clone(DEFAULT_ACTUATORS),
      rules: clone(DEFAULT_RULES),
      alarms: [
        { id: 'al_1', ts: new Date(Date.now() - 3600000).toLocaleTimeString(), category: 'Power', sensor: 'ZMPT101B Grid', detail: 'Minor voltage sag (214V) recovered', action: 'Logged & Stabilized', status: 'Resolved' },
        { id: 'al_2', ts: new Date(Date.now() - 1800000).toLocaleTimeString(), category: 'Climate', sensor: 'DHT22 Climate', detail: 'Ambient rose to 27.1°C', action: 'Inverter AC Engaged', status: 'Resolved' }
      ],
      gallery: [],
      firmwareStack: ['dht22', 'mq2', 'zmpt101b', 'acs712_20', 'hcsr501', 'relay_1ch'],
      connection: {
        hardwareMode: 'offline', // 'offline' | 'serial' | 'ble' | 'ws' | 'espcam'
        hardwareLabel: 'Awaiting Board',
        espCamConnected: false,
        espCamStreamActive: false,
        espCamFlashOn: false,
        onlineRelayActive: false,
        mqttConnected: false,
        rxCount: 0,
        txCount: 0
      },
      cloud: {
        espCamUrl: 'http://192.168.4.1',
        espCamAutoPoll: false,
        relayBaseUrl: '', // Empty = same origin (/api/telemetry); can also set https://iotmicrohub.vercel.app or any Vercel URL
        deviceId: 'lab4-node-01',
        relayPushEnabled: false,
        relayPollEnabled: false,
        mqttBroker: 'wss://broker.emqx.io:8084/mqtt',
        mqttTopic: 'sanctuary/lab4/telemetry',
        mqttCmdTopic: 'sanctuary/lab4/commands',
        thingspeakChannelId: '',
        thingspeakReadKey: '',
        thingspeakWriteKey: '',
        thingspeakAutoPoll: false,
        telegramLiveControl: false,
        particleDeviceId: '',
        particleToken: '',
        discordWebhook: '',
        telegramBotToken: '',
        telegramChatId: '',
        customWebhookUrl: ''
      },
      remoteClients: [
        {
          id: 'client_uno_1',
          name: 'Client 1 — Arduino Uno + ESP32-CAM Slave',
          boardType: 'Arduino Uno Master + ESP32-CAM Photo Slave',
          thingspeakChannelId: '',
          thingspeakReadKey: '',
          thingspeakWriteKey: '',
          telegramBotToken: '',
          telegramChatId: ''
        }
      ],
      activeClientId: 'client_uno_1',
      auditLogs: [
        { time: new Date().toLocaleTimeString(), tag: 'SYSTEM', msg: 'Sanctuary OS v2 initialized. Ready for local & online telemetry.' }
      ],
      terminalLines: [
        '[BOOT] Sanctuary OS v2 Hardware & Online Telemetry Workbench ready.',
        '[INFO] Connect via Web Serial, Web BLE, Wi-Fi WebSocket, MQTT, or HTTP Cloud Relay.'
      ]
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.facilityName) this.state.facilityName = saved.facilityName;
      if (saved.activeBoardId) this.state.activeBoardId = saved.activeBoardId;
      if (saved.boardConfig) this.state.boardConfig = { ...this.state.boardConfig, ...saved.boardConfig };
      if (saved.activeSiteId) this.state.activeSiteId = saved.activeSiteId;
      if (saved.siteGps) this.state.siteGps = saved.siteGps;
      if (Array.isArray(saved.sites) && saved.sites.length) this.state.sites = saved.sites;
      if (typeof saved.dismissedTip === 'boolean') this.state.dismissedTip = saved.dismissedTip;
      if (saved.premiseModel && PREMISE_MODELS[saved.premiseModel]) this.state.premiseModel = saved.premiseModel;
      if (saved.theme) this.state.theme = saved.theme;
      if (typeof saved.autoMatchTheme === 'boolean') this.state.autoMatchTheme = saved.autoMatchTheme;
      if (typeof saved.autoSceneByTime === 'boolean') this.state.autoSceneByTime = saved.autoSceneByTime;
      if (saved.customZones) this.state.customZones = { ...this.state.customZones, ...saved.customZones };
      if (saved.cloud) this.state.cloud = { ...this.state.cloud, ...saved.cloud };
      if (Array.isArray(saved.remoteClients) && saved.remoteClients.length > 0) this.state.remoteClients = saved.remoteClients;
      if (saved.activeClientId) this.state.activeClientId = saved.activeClientId;
      if (saved.firmwareStack) this.state.firmwareStack = saved.firmwareStack;
      if (saved.sensorOffsets) this.state.sensorOffsets = { ...this.state.sensorOffsets, ...saved.sensorOffsets };
    } catch {
      // ignore corrupted storage
    }
  }

  save() {
    try {
      const toPersist = {
        facilityName: this.state.facilityName,
        activeBoardId: this.state.activeBoardId,
        boardConfig: this.state.boardConfig,
        activeSiteId: this.state.activeSiteId,
        siteGps: this.state.siteGps,
        sites: this.state.sites,
        dismissedTip: this.state.dismissedTip,
        premiseModel: this.state.premiseModel,
        theme: this.state.theme,
        autoMatchTheme: this.state.autoMatchTheme,
        autoSceneByTime: this.state.autoSceneByTime,
        customZones: this.state.customZones,
        cloud: this.state.cloud,
        remoteClients: this.state.remoteClients,
        activeClientId: this.state.activeClientId,
        firmwareStack: this.state.firmwareStack,
        sensorOffsets: this.state.sensorOffsets
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toPersist));
    } catch {
      // ignore quota errors
    }
  }

  ensureGallerySeeded() {
    if (this.state.gallery.length === 0) {
      this.state.gallery = [
        {
          id: 'snap_seed_1',
          label: 'Perimeter Baseline Scan',
          ts: new Date(Date.now() - 2400000).toLocaleString(),
          src: captureHudSnapshot(this.state.telemetry, this.state.facilityName, 'Routine Baseline Scan')
        },
        {
          id: 'snap_seed_2',
          label: 'Thermal & Grid Check',
          ts: new Date(Date.now() - 900000).toLocaleString(),
          src: captureHudSnapshot({ ...this.state.telemetry, temp: 25.1, voltage: 238.2 }, this.state.facilityName, 'Scheduled Check')
        }
      ];
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(reason = 'update') {
    this.listeners.forEach((fn) => fn(this.state, reason));
  }

  setTheme(themeId) {
    this.state.theme = themeId;
    document.documentElement.setAttribute('data-theme', themeId);
    this.save();
    this.emit('theme');
  }

  setPremiseModel(modelId) {
    if (!PREMISE_MODELS[modelId]) return;
    this.state.premiseModel = modelId;
    const zones = this.state.customZones[modelId] || PREMISE_MODELS[modelId].zones;
    this.state.selectedZoneId = zones[0]?.id || null;
    if (this.state.autoMatchTheme) {
      this.setTheme(PREMISE_MODELS[modelId].recommendedTheme);
    } else {
      this.save();
      this.emit('premise');
    }
  }

  setView(viewId) {
    this.state.activeView = viewId;
    window.location.hash = viewId;
    this.emit('view');
  }

  addDailyTask(mode, text) {
    const bucket = mode === 'human' ? this.state.dailyTasks.human : this.state.dailyTasks.autonomous;
    bucket.unshift({ ts: new Date().toLocaleTimeString(), text });
    if (bucket.length > 40) bucket.pop();
  }

  addAuditLog(tag, msg) {
    this.state.auditLogs.unshift({
      time: new Date().toLocaleTimeString(),
      tag,
      msg
    });
    if (this.state.auditLogs.length > 60) this.state.auditLogs.pop();
    this.emit('audit');
  }

  addTerminalLine(line) {
    this.state.terminalLines.push(`[${new Date().toLocaleTimeString()}] ${line}`);
    if (this.state.terminalLines.length > 120) this.state.terminalLines.shift();
    this.emit('terminal');
  }

  addAlarm(category, sensor, detail, action, status = 'Active') {
    this.state.alarms.unshift({
      id: `al_${Date.now().toString(36)}`,
      ts: new Date().toLocaleTimeString(),
      category,
      sensor,
      detail,
      action,
      status
    });
    if (this.state.alarms.length > 50) this.state.alarms.pop();
  }

  captureSnapshot(label = 'Manual Snapshot') {
    const src = captureHudSnapshot(this.state.telemetry, this.state.facilityName, label);
    const snap = {
      id: `snap_${Date.now().toString(36)}`,
      label,
      ts: new Date().toLocaleString(),
      src
    };
    this.state.gallery.unshift(snap);
    if (this.state.gallery.length > 24) this.state.gallery.pop();
    this.addAuditLog('CAMERA', `Captured snapshot: ${label}`);
    this.emit('gallery');
    return snap;
  }

  setActuator(id, nextState, source = 'Manual') {
    const act = this.state.actuators.find((a) => a.id === id);
    if (!act) return;
    act.state = Boolean(nextState);
    this.addAuditLog('ACTUATOR', `${act.name} -> ${act.state ? (act.onLabel || 'ON') : (act.offLabel || 'OFF')} (${source})`);
    this.emit('actuators');
  }

  updateTelemetry(patch, source = 'Simulator') {
    const t = this.state.telemetry;
    const off = this.state.sensorOffsets;

    if (patch.temp !== undefined && this.state.sensorEnabled.temp) t.temp = Number(patch.temp) + (off.temp || 0);
    if (patch.hum !== undefined && this.state.sensorEnabled.hum) t.hum = Number(patch.hum) + (off.hum || 0);
    if (patch.gas !== undefined && this.state.sensorEnabled.gas) t.gas = Math.max(0, Number(patch.gas) + (off.gas || 0));
    if (patch.voltage !== undefined && this.state.sensorEnabled.voltage) t.voltage = Number(patch.voltage) + (off.voltage || 0);
    if (patch.volt !== undefined && this.state.sensorEnabled.voltage) t.voltage = Number(patch.volt) + (off.voltage || 0);
    if (patch.vac !== undefined && this.state.sensorEnabled.voltage) t.voltage = Number(patch.vac) + (off.voltage || 0);
    if (patch.current !== undefined) t.current = Number(patch.current);
    if (patch.distance !== undefined && this.state.sensorEnabled.distance) t.distance = Number(patch.distance);
    if (patch.dist !== undefined && this.state.sensorEnabled.distance) t.distance = Number(patch.dist);
    if (patch.pir !== undefined && this.state.sensorEnabled.pir) t.pir = Number(patch.pir) ? 1 : 0;
    if (patch.motion !== undefined && this.state.sensorEnabled.pir) t.pir = Number(patch.motion) ? 1 : 0;
    if (patch.radar !== undefined && this.state.sensorEnabled.radar) t.radar = Number(patch.radar) ? 1 : 0;
    if (patch.door !== undefined && this.state.sensorEnabled.door) t.door = Number(patch.door) ? 1 : 0;
    if (patch.reed !== undefined && this.state.sensorEnabled.door) t.door = Number(patch.reed) ? 1 : 0;
    if (patch.lightLux !== undefined) t.lightLux = Number(patch.lightLux);
    if (patch.battV !== undefined) t.battV = Number(patch.battV);
    if (patch.battPct !== undefined) t.battPct = Number(patch.battPct);
    if (patch.lightPct !== undefined) t.lightPct = Number(patch.lightPct);
    if (patch.sparkOnline !== undefined) t.sparkOnline = Boolean(patch.sparkOnline);
    if (patch.pkts !== undefined) t.sparkPkts = Number(patch.pkts);
    if (patch.cam !== undefined) t.camReady = Boolean(patch.cam);
    if (patch.sd !== undefined) t.sdReady = Boolean(patch.sd);
    if (patch.ip !== undefined) t.espIp = String(patch.ip);

    t.power = patch.power !== undefined ? Number(patch.power) : Number((t.voltage * t.current).toFixed(1));
    t.energyKwh = patch.energy !== undefined ? Number(patch.energy) : Number((t.energyKwh + (t.power / 1000) * (2.5 / 3600)).toFixed(4));
    t.lastSource = source;
    t.lastUpdated = Date.now();

    // Push rolling history
    const pushHist = (key, val) => {
      const arr = this.state.history[key];
      arr.push(Number(val.toFixed(1)));
      if (arr.length > 24) arr.shift();
    };
    pushHist('temp', t.temp);
    pushHist('hum', t.hum);
    pushHist('gas', t.gas);
    pushHist('voltage', t.voltage);

    // Populate dynamic sensor channels so Home automatically builds UI for ANY board's sensors!
    const META = {
      temp: { label: 'Temperature', unit: '°C' },
      lm35: { label: 'LM35 Temp', unit: '°C' },
      hum: { label: 'Humidity', unit: '% RH' },
      distance: { label: 'Distance', unit: 'cm', warn: (v) => v > 0 && v < 20 },
      dist: { label: 'Distance', unit: 'cm', warn: (v) => v > 0 && v < 20 },
      pir: { label: 'PIR Motion', unit: '', bool: true },
      ir: { label: 'IR Sensor', unit: '', bool: true },
      radar: { label: 'Radar', unit: '', bool: true },
      door: { label: 'Door Reed', unit: '', bool: true },
      ldr: { label: 'LDR Light', unit: 'ADC' },
      lightLux: { label: 'Light Level', unit: 'lx' },
      lightPct: { label: 'Light / Dim', unit: '%' },
      rotary: { label: 'Rotary Knob', unit: '%' },
      gas: { label: 'Gas / Air', unit: 'ppm', warn: (v) => v > 350 },
      voltage: { label: 'Grid Voltage', unit: 'V', warn: (v) => v > 252 },
      current: { label: 'Current', unit: 'A' },
      battPct: { label: 'Battery / UPS', unit: '%' }
    };
    Object.entries(patch || {}).forEach(([k, v]) => {
      if (typeof v !== 'number' || Number.isNaN(v)) return;
      if (['pkts', 'fan', 'muted'].includes(k)) return;
      const m = META[k] || { label: k.replace(/_/g, ' ').toUpperCase(), unit: '' };
      this.state.dynamicChannels[k] = {
        key: k,
        label: m.label,
        value: m.bool ? (v ? 'ACTIVE' : 'CLEAR') : (Number.isInteger(v) ? String(v) : v.toFixed(1)),
        unit: m.bool ? '' : m.unit,
        alert: m.bool ? Boolean(v) : (m.warn ? m.warn(v) : false),
        updatedAt: Date.now()
      };
    });

    this.evaluateRules();
    this.emit('telemetry');
  }

  evaluateRules() {
    const t = this.state.telemetry;
    const nightGuard = this.state.actuators.find((a) => a.id === 'nightGuard')?.state;

    // Proximity breach alarm (< 20 cm on HC-SR04)
    if (t.distance > 0 && t.distance < 20) {
      const already = this.state.alarms[0]?.category === 'Proximity' && this.state.alarms[0]?.status === 'Active';
      if (!already) {
        this.addAlarm('Proximity', 'HC-SR04 Ultrasonic', `Object within ${t.distance.toFixed(1)} cm (< 20 cm breach)`, 'Proximity Breach Alert Logged', 'Active');
      }
    }

    for (const rule of this.state.rules) {
      if (!rule.armed) continue;

      if (rule.id === 'r_gas' && t.gas > rule.threshold) {
        const fan = this.state.actuators.find((a) => a.id === 'exhaustFan');
        const valve = this.state.actuators.find((a) => a.id === 'gasValve');
        if (!fan.state || valve.state) {
          fan.state = true;
          valve.state = false;
          rule.triggers += 1;
          this.addAlarm('Gas Hazard', 'MQ-2 Smoke/LPG', `Gas reached ${Math.round(t.gas)} ppm`, 'Exhaust Fan ON + Gas Valve SHUTOFF', 'Active');
        }
      }

      if (rule.id === 'r_temp' && t.temp > rule.threshold) {
        const ac = this.state.actuators.find((a) => a.id === 'inverterAc');
        if (!ac.state) {
          ac.state = true;
          rule.triggers += 1;
          this.addAlarm('Climate', 'DHT22 Temp', `Temp ${t.temp.toFixed(1)}°C exceeded ${rule.threshold}°C`, 'Inverter AC Cooling Engaged', 'Active');
        }
      }

      if (rule.id === 'r_intrusion' && t.pir === 1 && nightGuard) {
        const siren = this.state.actuators.find((a) => a.id === 'alarmSiren');
        const flood = this.state.actuators.find((a) => a.id === 'floodlights');
        if (!siren.state) {
          siren.state = true;
          flood.state = true;
          rule.triggers += 1;
          this.addAlarm('Security', 'PIR / Radar', 'Motion breach detected while Night Guard armed', 'Siren ON + Floodlights + Snapshot', 'Active');
          this.captureSnapshot('Intrusion Auto-Capture');
        }
      }

      if (rule.id === 'r_surge' && t.voltage > rule.threshold) {
        const breaker = this.state.actuators.find((a) => a.id === 'mainsBreaker');
        if (breaker.state) {
          breaker.state = false;
          rule.triggers += 1;
          this.addAlarm('Grid Power', 'ZMPT101B AC', `Overvoltage surge (${t.voltage.toFixed(1)}V)`, 'Mains AC Breaker Tripped', 'Active');
        }
      }

      if (rule.id === 'r_tank' && t.distance > rule.threshold) {
        const pump = this.state.actuators.find((a) => a.id === 'sumpPump');
        if (!pump.state) {
          pump.state = true;
          rule.triggers += 1;
          this.addAlarm('Liquid', 'HC-SR04 Level', `Reservoir low (${Math.round(t.distance)} cm)`, 'Refill / Sump Pump Engaged', 'Warning');
        }
      }
    }
  }
}

export const store = new StateStore();
