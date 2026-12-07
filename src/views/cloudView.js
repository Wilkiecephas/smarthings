/**
 * Online Telemetry & Cloud Hub View
 * Full online telemetry capabilities:
 * - Vercel / Local HTTP Cloud Relay (/api/telemetry, /api/command)
 * - Live MQTT over WebSockets (mqtt.js)
 * - ThingSpeak Cloud REST API
 * - Particle Cloud, Discord, Telegram & Custom REST Webhooks
 * - Real-time Cloud Dispatch Audit Log
 */

import { universalMapper } from '../services/universalMapper.js';

export function renderCloudView(state) {
  const c = state.cloud;
  const conn = state.connection;
  const t = state.telemetry;
  const fleetList = Object.values(state.fleet || {});
  const clients = state.remoteClients || [];
  const activeMapEntries = Object.entries(universalMapper.activeMap || {});
  const effectiveBase = (c.relayBaseUrl || window.location.origin).replace(/\/+$/, '');
  const curlSample = `curl -X POST "${effectiveBase}/api/telemetry?device=${c.deviceId || 'lab4-node-01'}" -H "Content-Type: application/json" -d '{"board":"STM32","temp":25.4,"hum":58,"gas":190,"voltage":238.2,"current":1.1,"pir":0}'`;

  return `
    <!-- REMOTE CLIENT PROFILES (ThingSpeak Telemetry + Telegram Live Control for Boards NOT Connected Directly) -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🌍 Remote Clients (ThingSpeak + Telegram Live Control)</h2>
          <p class="section-sub">Monitor &amp; control deployed client boards over the internet — no USB cable or same Wi-Fi needed (local USB &amp; ESP32-CAM setup is in <strong>Boards &amp; Studio</strong>)</p>
        </div>
        <button class="btn btn-primary btn-sm" data-action="add-remote-client">+ Add Remote Client</button>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${clients.map((cl) => `
          <button class="filter-pill ${state.activeClientId === cl.id ? 'active' : ''}" data-action="select-remote-client" data-id="${cl.id}">
            ${cl.name}
          </button>
        `).join('')}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm ${c.thingspeakAutoPoll ? 'btn-ok' : 'btn-primary'}" data-action="ts-toggle-autopoll">
          ${c.thingspeakAutoPoll ? '● ThingSpeak Live (15s): ON' : '☁️ Start ThingSpeak Live (15s)'}
        </button>
        <button class="btn btn-sm ${c.telegramLiveControl ? 'btn-ok' : ''}" data-action="tg-toggle-live-ctrl">
          ${c.telegramLiveControl ? '● Telegram Live Control: ON' : '✈️ Enable Telegram Control'}
        </button>
        <button class="btn btn-sm" data-action="tg-send-cmd" data-cmd="/photo">📸 /photo</button>
        <button class="btn btn-sm" data-action="tg-send-cmd" data-cmd="/status">📊 /status</button>
        <button class="btn btn-sm" data-action="tg-send-cmd" data-cmd="/auto">⚙️ /auto</button>
      </div>
    </section>

    <!-- Online HTTP Telemetry Relay -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🌐 Online HTTP Telemetry Relay (Local & Vercel Bridge)</h2>
          <p class="section-sub">Stream telemetry online via <span class="mono">/api/telemetry</span> & queue remote actuator commands via <span class="mono">/api/command</span>. Works locally in Vite AND on Vercel!</p>
        </div>
        <span class="chip ${conn.onlineRelayActive ? 'chip-ok' : ''}">
          ${conn.onlineRelayActive ? '● RELAY ACTIVE' : '○ STANDBY'}
        </span>
      </div>

      <div class="grid-2">
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
            Hub Base URL <span style="color:var(--text-muted);font-weight:400;">(leave blank for this hub, or paste your Vercel URL)</span>
            <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.relayBaseUrl}" placeholder="${window.location.origin}" data-cloud-field="relayBaseUrl" />
          </label>
          <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
            Device ID
            <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.deviceId}" placeholder="lab4-node-01" data-cloud-field="deviceId" />
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
            <button class="btn btn-primary" data-action="relay-push-now">⬆️ Push Telemetry Now</button>
            <button class="btn" data-action="relay-poll-now">⬇️ Poll Remote Now</button>
            <button class="btn ${c.relayPushEnabled ? 'btn-ok' : ''}" data-action="relay-toggle-push">
              ${c.relayPushEnabled ? '● Auto-Push (5s): ON' : '○ Auto-Push (5s): OFF'}
            </button>
            <button class="btn ${c.relayPollEnabled ? 'btn-ok' : ''}" data-action="relay-toggle-poll">
              ${c.relayPollEnabled ? '● Auto-Poll (4s): ON' : '○ Auto-Poll (4s): OFF'}
            </button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--text-secondary);">Quick Device Push Test (cURL / ESP32)</span>
            <button class="btn btn-sm" data-action="copy-text" data-text="${curlSample.replace(/"/g, '&quot;')}">📋 Copy cURL</button>
          </div>
          <div class="terminal-box" style="max-height:130px;">
            <pre class="code-pre" style="white-space:pre-wrap;word-break:break-all;">${curlSample}</pre>
          </div>
          <div style="font-size:11px;color:var(--text-muted);">
            Tip: Any ESP32, STM32, Python script, or remote browser can POST JSON to this URL and watch your Monitor & 2D Twin update live!
          </div>
        </div>
      </div>
    </section>

    <!-- Live MQTT + ThingSpeak -->
    <section class="grid-2">
      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">⚡ Live MQTT over WebSockets</h3>
            <p class="section-sub">Real-time pub/sub telemetry & remote commands via public or private broker</p>
          </div>
          <span class="chip ${conn.mqttConnected ? 'chip-ok' : ''}">${conn.mqttConnected ? '● CONNECTED' : '○ OFFLINE'}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
            Broker WSS URL
            <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.mqttBroker}" data-cloud-field="mqttBroker" />
          </label>
          <div class="grid-2" style="gap:10px;">
            <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
              Telemetry Topic
              <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.mqttTopic}" data-cloud-field="mqttTopic" />
            </label>
            <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
              Command Topic
              <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.mqttCmdTopic}" data-cloud-field="mqttCmdTopic" />
            </label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${conn.mqttConnected
              ? `<button class="btn btn-danger" data-action="mqtt-disconnect">Disconnect MQTT</button>`
              : `<button class="btn btn-primary" data-action="mqtt-connect">⚡ Connect Live MQTT</button>`}
            <button class="btn" data-action="mqtt-publish">📤 Publish Live Frame</button>
          </div>
        </div>
      </div>

      <!-- ThingSpeak Cloud -->
      <div class="glass glass-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">☁️ ThingSpeak IoT Cloud</h3>
            <p class="section-sub">Direct live HTTP read & write to api.thingspeak.com</p>
          </div>
          <span class="chip">REST API</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
            Channel ID
            <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.thingspeakChannelId}" placeholder="e.g. 3475948" data-cloud-field="thingspeakChannelId" />
          </label>
          <div class="grid-2" style="gap:10px;">
            <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
              Read API Key
              <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.thingspeakReadKey}" placeholder="Optional for public" data-cloud-field="thingspeakReadKey" />
            </label>
            <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
              Write API Key
              <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.thingspeakWriteKey}" placeholder="Write key" data-cloud-field="thingspeakWriteKey" />
            </label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" data-action="ts-pull">⬇️ Pull Channel</button>
            <button class="btn" data-action="ts-push">⬆️ Push Telemetry</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Multi-Server Integrations (Particle, Discord, Telegram, Custom Webhook) -->
    <section class="grid-2">
      <div class="glass glass-card">
        <h3 class="section-title" style="margin-bottom:10px;">🔔 Alerts & Multi-Cloud Webhooks</h3>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;">
            <input class="glass-input" style="flex:1;" value="${c.discordWebhook}" placeholder="Discord Webhook URL (https://discord.com/api/webhooks/...)" data-cloud-field="discordWebhook" />
            <button class="btn btn-sm" data-action="dispatch-webhook" data-kind="discord">Send Discord</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input class="glass-input" style="flex:1;" value="${c.telegramBotToken}" placeholder="Telegram Bot Token" data-cloud-field="telegramBotToken" />
            <input class="glass-input" style="width:140px;" value="${c.telegramChatId}" placeholder="Chat ID" data-cloud-field="telegramChatId" />
            <button class="btn btn-sm" data-action="dispatch-webhook" data-kind="telegram">Send TG</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input class="glass-input" style="flex:1;" value="${c.particleDeviceId}" placeholder="Particle / Spark Core Device ID" data-cloud-field="particleDeviceId" />
            <input class="glass-input" style="flex:1;" value="${c.particleToken}" placeholder="Access Token" data-cloud-field="particleToken" />
            <button class="btn btn-sm" data-action="dispatch-webhook" data-kind="particle">Poll Spark</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input class="glass-input" style="flex:1;" value="${c.customWebhookUrl}" placeholder="Custom REST Ingest URL (https://...)" data-cloud-field="customWebhookUrl" />
            <button class="btn btn-sm" data-action="dispatch-webhook" data-kind="custom">POST JSON</button>
          </div>
        </div>
      </div>

      <!-- Real-Time Cloud Dispatch Audit Log -->
      <div class="glass glass-card">
        <div class="section-head">
          <h3 class="section-title">📜 Real-Time Online Dispatch Log</h3>
          <button class="btn btn-sm" data-action="clear-audit">Clear</button>
        </div>
        <div class="terminal-box" style="max-height:220px;">
          ${state.auditLogs.map((l) => `<div><span style="color:#64748b;">[${l.time}]</span> <strong style="color:#38bdf8;">[${l.tag}]</strong> ${l.msg}</div>`).join('')}
        </div>
      </div>
    </section>
  `;
}
