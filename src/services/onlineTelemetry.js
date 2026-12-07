/**
 * Online Telemetry & Hardware Connectivity Engine
 * Supports:
 * 1. Online HTTP Cloud Relay (/api/telemetry, /api/register, /api/command) — same-origin OR remote Vercel hub
 * 2. Live MQTT over WebSockets (mqtt.js) — real pub/sub JSON telemetry & remote actuator commands
 * 3. ThingSpeak Cloud REST API (live read & write)
 * 4. Particle / Spark Cloud REST API (live variable poll & function invoke)
 * 5. Discord / Telegram / Custom Webhook real HTTP dispatch
 * 6. Hardware Direct: Web Serial (USB UART), Web BLE (Nordic UART), Wi-Fi WebSocket
 */

import mqtt from 'mqtt';
import { store } from './stateStore.js';
import { universalMapper } from './universalMapper.js';

class OnlineTelemetryService {
  constructor() {
    this.mqttClient = null;
    this.relayPushTimer = null;
    this.relayPollTimer = null;
    this.espCamPollTimer = null;
    this.tsPollTimer = null;
    this.serialPort = null;
    this.serialReader = null;
    this.serialWriter = null;
    this.ws = null;
    this.bleDevice = null;
  }

  getEspCamBaseUrl() {
    const raw = (store.state.cloud.espCamUrl || 'http://192.168.4.1').trim().replace(/\/+$/, '');
    return raw.startsWith('http') ? raw : `http://${raw}`;
  }

  getEspCamStreamUrl() {
    const base = this.getEspCamBaseUrl();
    try {
      const u = new URL(base);
      return `${u.protocol}//${u.hostname}:81/stream`;
    } catch {
      return `${base}:81/stream`;
    }
  }

  getEspCamCaptureUrl() {
    return `${this.getEspCamBaseUrl()}/capture?t=${Date.now()}`;
  }

  getRelayUrl(path) {
    const base = (store.state.cloud.relayBaseUrl || '').trim().replace(/\/+$/, '');
    return `${base}${path}`;
  }

  registerFleetBoard(deviceId, boardType, payload) {
    const id = String(deviceId || 'node-01');
    store.state.fleet[id] = {
      deviceId: id,
      board: boardType || payload?.board || 'IoT Node',
      lastSeen: Date.now(),
      payload: payload || {}
    };
  }

  async pollFleet() {
    const url = this.getRelayUrl('/api/telemetry');
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (data.telemetry && typeof data.telemetry === 'object') {
        Object.entries(data.telemetry).forEach(([devId, entry]) => {
          if (entry && entry.payload) {
            this.registerFleetBoard(devId, entry.payload.board || 'Cloud Node', entry.payload);
            // If this is the active focused device, live-update telemetry!
            if (devId === (store.state.cloud.deviceId || 'lab4-node-01') && entry.ts > store.state.telemetry.lastUpdated) {
              store.state.connection.onlineRelayActive = true;
              store.updateTelemetry(entry.payload, `Cloud:${devId}`);
            }
          }
        });
      }
    } catch {
      // silent background fleet discovery
    }
  }

  /** Parse incoming JSON or KEY:VAL CSV frame from any source */
  ingestFrame(rawText, source = 'Stream') {
    const text = String(rawText || '').trim();
    if (!text) return false;

    store.state.connection.rxCount += 1;
    store.addTerminalLine(`[RX ${source}] ${text}`);

    // 1. Native Spark Core 16-field CSV protocol: TEMP,t,h,dist,motion,volt,curr,power,energy,gas,door,radar,battV,battPct,fan,lightPct,muted
    if (text.startsWith('TEMP,')) {
      const parts = text.slice(5).split(',').map((n) => parseFloat(n.trim()));
      if (parts.length >= 10 && !Number.isNaN(parts[0])) {
        const patch = {
          temp: parts[0],
          hum: parts[1],
          distance: parts[2],
          motion: parts[3],
          voltage: parts[4],
          current: parts[5],
          power: parts[6],
          energy: parts[7],
          gas: parts[8] > 1 ? parts[8] : (parts[8] ? 420 : 165),
          door: parts[9],
          sparkOnline: true,
          pkts: (store.state.telemetry.sparkPkts || 0) + 1
        };
        if (parts.length >= 16) {
          patch.radar = parts[10];
          patch.battV = parts[11];
          patch.battPct = parts[12];
          patch.lightPct = parts[14];
          const fanAct = store.state.actuators.find((a) => a.id === 'exhaustFan');
          if (fanAct) fanAct.state = Boolean(parts[13]);
          const lightAct = store.state.actuators.find((a) => a.id === 'floodlights');
          if (lightAct) lightAct.state = parts[14] > 0;
        }
        store.updateTelemetry(patch, source.includes('Serial') ? 'Spark Core USB' : source);
        return true;
      }
    }

    // 2. Native Spark Core Security Alert lines
    if (text.startsWith('SECURITY,')) {
      const kind = text.slice(9).trim().toUpperCase();
      if (kind === 'MOTION') store.updateTelemetry({ pir: 1 }, 'Spark Core');
      else if (kind === 'DOOR') store.updateTelemetry({ door: 1 }, 'Spark Core');
      else if (kind === 'GAS') store.updateTelemetry({ gas: 460 }, 'Spark Core');
      else if (kind === 'CLEAR') store.updateTelemetry({ pir: 0, radar: 0, door: 0 }, 'Spark Core');
      return true;
    }

    // 3. Universal Board Auto-Mapper (JSON, KEY:VAL, Arduino Serial.println, raw CSV)
    const mapped = universalMapper.autoMapRawLine(text);
    if (mapped && mapped.patch && Object.keys(mapped.patch).length > 0) {
      const devId = mapped.patch.device || store.state.cloud.deviceId || mapped.board.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      this.registerFleetBoard(devId, mapped.board, mapped.patch);
      store.updateTelemetry(mapped.patch, `${mapped.board} (${source})`);
      return true;
    }
    return false;
  }

  /* =========================================================================
   * 0. DIRECT ESP32-CAM MASTER + SPARK CORE BRIDGE (/api/telemetry & /api/cmd)
   * ========================================================================= */
  async pollEspCam() {
    const url = `${this.getEspCamBaseUrl()}/api/telemetry`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();

      store.state.connection.espCamConnected = true;
      store.state.connection.hardwareMode = 'espcam';
      store.state.connection.hardwareLabel = d.sparkOnline ? 'ESP32-CAM + Spark' : 'ESP32-CAM Live';
      store.state.simulatorEnabled = false;
      store.state.connection.rxCount += 1;

      const fanAct = store.state.actuators.find((a) => a.id === 'exhaustFan');
      if (fanAct && d.fan !== undefined) fanAct.state = Boolean(d.fan);
      const lightAct = store.state.actuators.find((a) => a.id === 'floodlights');
      if (lightAct && d.lightPct !== undefined) lightAct.state = d.lightPct > 0;

      this.registerFleetBoard(store.state.cloud.deviceId || 'esp32-cam-01', d.sparkOnline ? 'ESP32-CAM + Spark' : 'ESP32-CAM', d);

      store.updateTelemetry({
        temp: d.temp,
        hum: d.hum,
        dist: d.dist,
        motion: d.motion,
        radar: d.radar,
        voltage: d.voltage,
        current: d.current,
        power: d.power,
        energy: d.energy,
        gas: d.gas > 1 ? d.gas : (d.gas ? 420 : 165),
        door: d.door,
        battV: d.battV,
        battPct: d.battPct,
        lightPct: d.lightPct,
        sparkOnline: d.sparkOnline,
        pkts: d.pkts,
        cam: d.cam,
        sd: d.sd,
        ip: d.ip
      }, d.sparkOnline ? 'ESP32-CAM + Spark' : 'ESP32-CAM');

      return { ok: true, data: d };
    } catch (err) {
      store.state.connection.espCamConnected = false;
      store.addAuditLog('ESP32-CAM', `Poll ${url} failed: ${err.name === 'AbortError' ? 'Timeout (check Wi-Fi/IP)' : err.message}`);
      store.emit('connection');
      return { ok: false, error: err.name === 'AbortError' ? 'Timeout — check ESP32-CAM IP & Wi-Fi' : err.message };
    }
  }

  setEspCamAutoPoll(enabled) {
    store.state.cloud.espCamAutoPoll = enabled;
    store.save();
    if (this.espCamPollTimer) clearInterval(this.espCamPollTimer);
    if (enabled) {
      this.pollEspCam();
      this.espCamPollTimer = setInterval(() => this.pollEspCam(), 2500);
      store.addAuditLog('ESP32-CAM', `Linked live polling to ${this.getEspCamBaseUrl()}/api/telemetry (2.5s)`);
    } else {
      store.state.connection.espCamConnected = false;
      store.state.connection.espCamStreamActive = false;
      if (store.state.connection.hardwareMode === 'espcam') {
        store.state.connection.hardwareMode = 'offline';
        store.state.connection.hardwareLabel = 'Awaiting Board';
      }
      store.addAuditLog('ESP32-CAM', 'Unlinked ESP32-CAM live polling.');
    }
    store.emit('connection');
  }

  async sendEspCamCmd(cmd) {
    const clean = String(cmd || '').toUpperCase().trim();
    if (!clean) return { ok: false };

    // Also write directly over USB Web Serial if Spark Core is plugged in via COM
    if (this.serialWriter) {
      try {
        await this.serialWriter.write(`CMD,${clean}\n`);
        store.addTerminalLine(`[TX SPARK USB] CMD,${clean}`);
      } catch { /* ignore */ }
    }

    if (!store.state.connection.espCamConnected && !store.state.cloud.espCamAutoPoll) {
      return { ok: false, skipped: true };
    }

    const url = `${this.getEspCamBaseUrl()}/api/cmd?c=${encodeURIComponent(clean)}`;
    try {
      const res = await fetch(url);
      store.state.connection.txCount += 1;
      store.addAuditLog('ESP32-CAM', `CMD "${clean}" -> HTTP ${res.status}`);
      return { ok: res.ok };
    } catch (err) {
      store.addAuditLog('ESP32-CAM', `CMD "${clean}" failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  mapActuatorToEspCmd(command, value) {
    const on = Boolean(value);
    if (command === 'exhaustFan') return on ? 'FAN_ON' : 'FAN_OFF';
    if (command === 'floodlights') return on ? 'LIGHT_ON' : 'LIGHT_OFF';
    if (command === 'alarmSiren') return on ? 'TEST_BEEP' : 'BUZZER_OFF';
    if (command === 'nightGuard') return on ? 'ARM_ON' : 'ARM_OFF';
    if (command === 'flash') return on ? 'FLASH_ON' : 'FLASH_OFF';
    return null;
  }

  /* =========================================================================
   * 1. ONLINE HTTP CLOUD RELAY (/api/telemetry, /api/register, /api/command)
   * ========================================================================= */
  async pushTelemetryToRelay() {
    const deviceId = encodeURIComponent(store.state.cloud.deviceId || 'lab4-node-01');
    const url = this.getRelayUrl(`/api/telemetry?device=${deviceId}`);
    const payload = {
      facility: store.state.facilityName,
      premiseModel: store.state.premiseModel,
      ...store.state.telemetry,
      actuators: Object.fromEntries(store.state.actuators.map((a) => [a.id, a.state]))
    };
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      store.state.connection.txCount += 1;
      store.state.connection.onlineRelayActive = true;
      store.addAuditLog('HTTP RELAY', `POST ${url} -> 200 OK (temp=${payload.temp.toFixed(1)}°C, gas=${Math.round(payload.gas)}ppm)`);
      return { ok: true };
    } catch (err) {
      store.addAuditLog('HTTP RELAY', `Push failed (${url}): ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async pollTelemetryFromRelay() {
    const deviceId = encodeURIComponent(store.state.cloud.deviceId || 'lab4-node-01');
    const url = this.getRelayUrl(`/api/telemetry?device=${deviceId}`);
    try {
      const res = await fetch(url);
      if (res.status === 404) {
        store.addAuditLog('HTTP RELAY', `No remote data yet for device "${store.state.cloud.deviceId}". Push a reading first.`);
        return { ok: false, error: 'No data yet (404)' };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.payload) {
        store.state.connection.onlineRelayActive = true;
        store.updateTelemetry(data.payload, 'HTTP Relay');
        store.addAuditLog('HTTP RELAY', `Synced live reading from ${url}`);
      }
      return { ok: true, data };
    } catch (err) {
      store.addAuditLog('HTTP RELAY', `Poll failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async sendRemoteCommand(command, value) {
    const deviceId = encodeURIComponent(store.state.cloud.deviceId || 'lab4-node-01');
    const promises = [];

    // Forward directly to linked ESP32-CAM & Spark Core (HTTP /api/cmd + USB Serial)
    const espCmd = this.mapActuatorToEspCmd(command, value);
    if (espCmd) {
      promises.push(this.sendEspCamCmd(espCmd));
    }

    // Forward via Telegram Live Control for remote clients (boards NOT directly connected!)
    if (store.state.cloud.telegramLiveControl && store.state.cloud.telegramBotToken && store.state.cloud.telegramChatId) {
      const tgCmd = this.mapActuatorToTelegramCmd(command, value);
      if (tgCmd) promises.push(this.sendTelegramControlCmd(tgCmd));
    }

    // Queue over HTTP Relay
    if (store.state.cloud.relayPushEnabled || store.state.connection.onlineRelayActive) {
      const url = this.getRelayUrl(`/api/command?device=${deviceId}`);
      promises.push(
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device: store.state.cloud.deviceId, command, value })
        })
          .then((r) => store.addAuditLog('CMD RELAY', `Queued ${command}=${value} (HTTP ${r.status})`))
          .catch((e) => store.addAuditLog('CMD RELAY', `Failed: ${e.message}`))
      );
    }

    // Publish over MQTT if connected
    if (this.mqttClient && store.state.connection.mqttConnected) {
      const topic = store.state.cloud.mqttCmdTopic || 'sanctuary/lab4/commands';
      this.mqttClient.publish(topic, JSON.stringify({ command, value, ts: Date.now() }));
      store.addAuditLog('MQTT CMD', `Published to ${topic}: ${command}=${value}`);
    }

    // Forward over WebSocket if connected
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ command, value }));
    }

    await Promise.allSettled(promises);
  }

  setRelayAutoPush(enabled) {
    store.state.cloud.relayPushEnabled = enabled;
    store.save();
    if (this.relayPushTimer) clearInterval(this.relayPushTimer);
    if (enabled) {
      this.pushTelemetryToRelay();
      this.relayPushTimer = setInterval(() => this.pushTelemetryToRelay(), 5000);
      store.addAuditLog('HTTP RELAY', 'Auto-Push enabled (every 5s).');
    } else {
      store.state.connection.onlineRelayActive = store.state.cloud.relayPollEnabled;
      store.addAuditLog('HTTP RELAY', 'Auto-Push paused.');
    }
    store.emit('cloud');
  }

  setRelayAutoPoll(enabled) {
    store.state.cloud.relayPollEnabled = enabled;
    store.save();
    if (this.relayPollTimer) clearInterval(this.relayPollTimer);
    if (enabled) {
      this.pollTelemetryFromRelay();
      this.relayPollTimer = setInterval(() => this.pollTelemetryFromRelay(), 4000);
      store.addAuditLog('HTTP RELAY', 'Auto-Poll enabled (every 4s).');
    } else {
      store.state.connection.onlineRelayActive = store.state.cloud.relayPushEnabled;
      store.addAuditLog('HTTP RELAY', 'Auto-Poll paused.');
    }
    store.emit('cloud');
  }

  /* =========================================================================
   * 2. LIVE MQTT OVER WEBSOCKETS
   * ========================================================================= */
  connectMqtt() {
    this.disconnectMqtt();
    const brokerUrl = store.state.cloud.mqttBroker || 'wss://broker.emqx.io:8084/mqtt';
    const topic = store.state.cloud.mqttTopic || 'sanctuary/lab4/telemetry';

    store.addAuditLog('MQTT', `Connecting to ${brokerUrl} ...`);
    try {
      this.mqttClient = mqtt.connect(brokerUrl, {
        clientId: `sanctuary_v2_${Math.random().toString(16).slice(2, 8)}`,
        clean: true,
        connectTimeout: 8000,
        reconnectPeriod: 0
      });

      this.mqttClient.on('connect', () => {
        store.state.connection.mqttConnected = true;
        this.mqttClient.subscribe(topic, (err) => {
          if (!err) {
            store.addAuditLog('MQTT', `Connected & subscribed to "${topic}"`);
          }
        });
        store.emit('cloud');
      });

      this.mqttClient.on('message', (rxTopic, payload) => {
        this.ingestFrame(payload.toString(), `MQTT:${rxTopic}`);
      });

      this.mqttClient.on('error', (err) => {
        store.addAuditLog('MQTT', `Connection error: ${err.message}`);
        store.state.connection.mqttConnected = false;
        store.emit('cloud');
      });

      this.mqttClient.on('close', () => {
        store.state.connection.mqttConnected = false;
        store.emit('cloud');
      });
    } catch (err) {
      store.addAuditLog('MQTT', `Init failed: ${err.message}`);
    }
  }

  disconnectMqtt() {
    if (this.mqttClient) {
      try { this.mqttClient.end(true); } catch { /* noop */ }
      this.mqttClient = null;
    }
    store.state.connection.mqttConnected = false;
    store.emit('cloud');
  }

  publishMqttTelemetry() {
    if (!this.mqttClient || !store.state.connection.mqttConnected) {
      store.addAuditLog('MQTT', 'Not connected. Connect to broker first.');
      return false;
    }
    const topic = store.state.cloud.mqttTopic || 'sanctuary/lab4/telemetry';
    const payload = JSON.stringify({
      device: store.state.cloud.deviceId,
      temp: Number(store.state.telemetry.temp.toFixed(1)),
      hum: Number(store.state.telemetry.hum.toFixed(1)),
      gas: Math.round(store.state.telemetry.gas),
      voltage: Number(store.state.telemetry.voltage.toFixed(1)),
      current: Number(store.state.telemetry.current.toFixed(2)),
      pir: store.state.telemetry.pir,
      ts: Date.now()
    });
    this.mqttClient.publish(topic, payload);
    store.state.connection.txCount += 1;
    store.addAuditLog('MQTT', `Published live frame to "${topic}"`);
    return true;
  }

  /* =========================================================================
   * 3. THINGSPEAK & PARTICLE CLOUD & WEBHOOKS
   * ========================================================================= */
  mapActuatorToTelegramCmd(command, value) {
    const on = Boolean(value);
    if (command === 'exhaustFan') return on ? '/fan_on' : '/fan_off';
    if (command === 'floodlights') return on ? '/light_on' : '/light_off';
    if (command === 'alarmSiren') return on ? '/alarm_on' : '/alarm_off';
    if (command === 'nightGuard') return on ? '/alarm_on' : '/alarm_off';
    return null;
  }

  async sendTelegramControlCmd(cmdText) {
    const { telegramBotToken, telegramChatId } = store.state.cloud;
    if (!telegramBotToken || !telegramChatId) {
      store.addAuditLog('TELEGRAM CTRL', 'Enter Telegram Bot Token & Chat ID first.');
      return { ok: false, error: 'Missing Bot Token or Chat ID' };
    }
    try {
      const url = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: telegramChatId, text: cmdText })
      });
      store.state.connection.txCount += 1;
      store.addAuditLog('TELEGRAM CTRL', `Sent live command "${cmdText}" -> HTTP ${res.status}`);
      return { ok: res.ok };
    } catch (err) {
      store.addAuditLog('TELEGRAM CTRL', `Command "${cmdText}" failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async fetchThingSpeak() {
    const { thingspeakChannelId, thingspeakReadKey } = store.state.cloud;
    if (!thingspeakChannelId) {
      store.addAuditLog('THINGSPEAK', 'Enter a ThingSpeak Channel ID first.');
      return { ok: false, error: 'Missing Channel ID' };
    }
    const qs = thingspeakReadKey ? `api_key=${encodeURIComponent(thingspeakReadKey)}&results=1` : 'results=1';
    const url = `https://api.thingspeak.com/channels/${encodeURIComponent(thingspeakChannelId)}/feeds.json?${qs}`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const mapped = universalMapper.autoMapThingSpeak(data);
      if (mapped) {
        store.state.simulatorEnabled = false;
        this.registerFleetBoard(`ts-${thingspeakChannelId}`, mapped.board, mapped.patch);
        store.updateTelemetry(mapped.patch, `ThingSpeak #${thingspeakChannelId}`);
        store.addAuditLog('THINGSPEAK', `Auto-mapped #${thingspeakChannelId} (${Object.keys(mapped.patch).join(', ')}) Entry #${mapped.entryId || '?'}`);
        return { ok: true, mapped };
      }
      store.addAuditLog('THINGSPEAK', `Channel #${thingspeakChannelId} returned no numeric fields yet.`);
      return { ok: false, error: 'No numeric fields in feed' };
    } catch (err) {
      store.addAuditLog('THINGSPEAK', `Fetch error: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  setThingSpeakAutoPoll(enabled) {
    store.state.cloud.thingspeakAutoPoll = Boolean(enabled);
    store.save();
    if (this.tsPollTimer) clearInterval(this.tsPollTimer);
    if (enabled) {
      this.fetchThingSpeak();
      this.tsPollTimer = setInterval(() => this.fetchThingSpeak(), 15000);
      store.addAuditLog('THINGSPEAK', `Live remote polling enabled for Channel #${store.state.cloud.thingspeakChannelId} (15s)`);
    } else {
      store.addAuditLog('THINGSPEAK', 'ThingSpeak remote auto-poll paused.');
    }
    store.emit('cloud');
  }

  async pushThingSpeak() {
    const { thingspeakWriteKey } = store.state.cloud;
    if (!thingspeakWriteKey) {
      store.addAuditLog('THINGSPEAK', 'Enter a ThingSpeak Write API Key first.');
      return { ok: false, error: 'Missing Write Key' };
    }
    const t = store.state.telemetry;
    const url = `https://api.thingspeak.com/update?api_key=${encodeURIComponent(thingspeakWriteKey)}&field1=${t.temp.toFixed(1)}&field2=${t.hum.toFixed(1)}&field3=${t.distance.toFixed(0)}&field4=${t.pir}&field5=${Math.round(t.gas)}`;
    try {
      const res = await fetch(url);
      const entryId = await res.text();
      store.addAuditLog('THINGSPEAK', `Uploaded frame -> Entry ID: ${entryId}`);
      return { ok: true, entryId };
    } catch (err) {
      store.addAuditLog('THINGSPEAK', `Upload failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async dispatchWebhook(kind = 'custom') {
    const c = store.state.cloud;
    const t = store.state.telemetry;
    const summary = `[${store.state.facilityName}] Temp: ${t.temp.toFixed(1)}°C | Hum: ${t.hum.toFixed(1)}% | Gas: ${Math.round(t.gas)}ppm | Grid: ${t.voltage.toFixed(1)}V`;

    try {
      if (kind === 'discord') {
        if (!c.discordWebhook) throw new Error('Enter a Discord Webhook URL first');
        const res = await fetch(c.discordWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: `📡 **Sanctuary OS Telemetry**\n${summary}` })
        });
        store.addAuditLog('DISCORD', `Webhook dispatched (HTTP ${res.status})`);
        return { ok: res.ok };
      }

      if (kind === 'telegram') {
        if (!c.telegramBotToken || !c.telegramChatId) throw new Error('Enter Bot Token & Chat ID first');
        const url = `https://api.telegram.org/bot${c.telegramBotToken}/sendMessage`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: c.telegramChatId, text: `📡 Sanctuary OS\n${summary}` })
        });
        store.addAuditLog('TELEGRAM', `Bot alert sent (HTTP ${res.status})`);
        return { ok: res.ok };
      }

      if (kind === 'particle') {
        if (!c.particleDeviceId || !c.particleToken) throw new Error('Enter Particle Device ID & Token first');
        const url = `https://api.particle.io/v1/devices/${encodeURIComponent(c.particleDeviceId)}/telemetry?access_token=${encodeURIComponent(c.particleToken)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.result) this.ingestFrame(data.result, 'Particle');
        store.addAuditLog('PARTICLE', `Polled Spark Core (${res.status})`);
        return { ok: res.ok };
      }

      if (!c.customWebhookUrl) throw new Error('Enter a Custom REST Webhook URL first');
      const res = await fetch(c.customWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility: store.state.facilityName, telemetry: t, ts: Date.now() })
      });
      store.addAuditLog('WEBHOOK', `POST ${c.customWebhookUrl} -> HTTP ${res.status}`);
      return { ok: res.ok };
    } catch (err) {
      store.addAuditLog(kind.toUpperCase(), `Dispatch error: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  /* =========================================================================
   * 4. DIRECT HARDWARE: WEB SERIAL, WEB BLE, WI-FI WEBSOCKET
   * ========================================================================= */
  async connectSerial(baudRate = 'auto') {
    if (!('serial' in navigator)) {
      store.addAuditLog('SERIAL', 'Web Serial API requires Chrome / Edge desktop over HTTPS or localhost.');
      return { ok: false, error: 'Web Serial not supported in this browser' };
    }
    try {
      this.serialPort = await navigator.serial.requestPort();
      const detected = universalMapper.identifyUsbPort(this.serialPort);
      const chosenBaud = baudRate === 'auto' ? (detected.defaultBaud || 115200) : Number(baudRate);
      await this.serialPort.open({ baudRate: chosenBaud });
      // CRITICAL for Spark Core / STM32 / Arduino USB CDC on Windows: assert DTR/RTS!
      try {
        await this.serialPort.setSignals({ dataTerminalReady: true, requestToSend: true });
      } catch { /* some adapters don't support setSignals */ }
      store.state.connection.hardwareMode = 'serial';
      store.state.connection.hardwareLabel = `${detected.name.split(' ')[0]} (${chosenBaud})`;
      store.state.simulatorEnabled = false;
      store.addTerminalLine(`[AUTO-MAP] Detected ${detected.name} -> opened @ ${chosenBaud} baud.`);
      store.emit('connection');

      const encoder = new TextEncoderStream();
      encoder.readable.pipeTo(this.serialPort.writable);
      this.serialWriter = encoder.writable.getWriter();

      const decoder = new TextDecoderStream();
      this.serialPort.readable.pipeTo(decoder.writable);
      this.serialReader = decoder.readable.getReader();

      // Auto-ping Spark Core on connect
      try { await this.serialWriter.write('CMD,PING\n'); } catch { /* noop */ }

      let buffer = '';
      (async () => {
        try {
          while (true) {
            const { value, done } = await this.serialReader.read();
            if (done) break;
            buffer += value;
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            lines.forEach((l) => this.ingestFrame(l, 'USB Serial'));
          }
        } catch { /* closed */ }
      })();
      return { ok: true };
    } catch (err) {
      store.addTerminalLine(`[SERIAL] Cancelled/Failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async connectBle() {
    if (!navigator.bluetooth) {
      return { ok: false, error: 'Web Bluetooth not supported in this browser' };
    }
    try {
      this.bleDevice = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['6e400001-b5a3-f393-e0a9-e50e24dcca9e']
      });
      await this.bleDevice.gatt.connect();
      store.state.connection.hardwareMode = 'ble';
      store.state.connection.hardwareLabel = `BLE: ${this.bleDevice.name || 'IoT Node'}`;
      store.addTerminalLine(`[BLE] Connected to ${this.bleDevice.name || 'Unnamed BLE Node'}`);
      store.emit('connection');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  connectWebSocket(wsUrl = 'ws://192.168.4.1:81') {
    this.disconnectHardware();
    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = () => {
        store.state.connection.hardwareMode = 'ws';
        store.state.connection.hardwareLabel = `Wi-Fi WS`;
        store.state.simulatorEnabled = false;
        store.addTerminalLine(`[WS] Connected to ${wsUrl}`);
        store.emit('connection');
      };
      this.ws.onmessage = (ev) => this.ingestFrame(ev.data, 'Wi-Fi WS');
      this.ws.onerror = () => store.addTerminalLine(`[WS] Error connecting to ${wsUrl}`);
      this.ws.onclose = () => {
        store.state.connection.hardwareMode = 'offline';
        store.state.connection.hardwareLabel = 'Awaiting Board';
        store.emit('connection');
      };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async disconnectHardware() {
    if (this.serialReader) {
      try { await this.serialReader.cancel(); } catch { /* noop */ }
      this.serialReader = null;
    }
    if (this.serialWriter) {
      try { await this.serialWriter.close(); } catch { /* noop */ }
      this.serialWriter = null;
    }
    if (this.espCamPollTimer) {
      clearInterval(this.espCamPollTimer);
      this.espCamPollTimer = null;
    }
    store.state.connection.espCamConnected = false;
    store.state.connection.espCamStreamActive = false;
    if (this.serialPort) {
      try { await this.serialPort.close(); } catch { /* noop */ }
      this.serialPort = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch { /* noop */ }
      this.ws = null;
    }
    if (this.bleDevice?.gatt?.connected) {
      try { this.bleDevice.gatt.disconnect(); } catch { /* noop */ }
    }
    store.state.connection.hardwareMode = 'offline';
    store.state.connection.hardwareLabel = 'Awaiting Board';
    store.emit('connection');
  }
}

export const onlineTelemetry = new OnlineTelemetryService();
