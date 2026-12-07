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
    <!-- UNIVERSAL BOARD AUTO-MAPPER & REMOTE CLIENTS (ThingSpeak + Telegram Live Control) -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">🧭 Universal Board Auto-Mapper &amp; Remote Clients (No Direct Cable Needed)</h2>
          <p class="section-sub">Auto-maps ANY plugged-in board (Arduino Uno/Mega, Spark Core, ESP32, STM32) AND monitors/controls remote clients over ThingSpeak + Telegram</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" data-action="do-connect-serial-auto">🔌 Auto-Detect &amp; Map USB Board</button>
          <button class="btn btn-sm" data-action="add-remote-client">+ Add Remote Client</button>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:14px;">
        <!-- Live Auto-Mapper Readout -->
        <div style="padding:14px 16px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13.5px;">⚡ Active Auto-Mapper</strong>
            <span class="chip chip-ok">${universalMapper.lastDetectedBoard}</span>
          </div>
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">
            Detected Format: <strong class="mono">${universalMapper.lastDetectedFormat}</strong>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${activeMapEntries.length
              ? activeMapEntries.map(([raw, canon]) => `<span class="chip">${raw} → <strong>${canon}</strong></span>`).join('')
              : '<span style="font-size:11.5px;color:var(--text-muted);">Plug in Arduino Uno / Spark Core / STM32 or pull a ThingSpeak channel to see live auto-mapped fields here.</span>'}
          </div>
        </div>

        <!-- Remote Clients Switcher (Boards NOT Connected Directly!) -->
        <div style="padding:14px 16px;border-radius:16px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13.5px;">🌍 Remote Client Profiles (ThingSpeak + Telegram)</strong>
            <span class="chip">${clients.length} Client(s)</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${clients.map((cl) => `
              <button class="filter-pill ${state.activeClientId === cl.id ? 'active' : ''}" data-action="select-remote-client" data-id="${cl.id}">
                ${cl.name}
              </button>
            `).join('')}
          </div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:4px;">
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
        </div>
      </div>
    </section>

    <!-- Multi-Colleague Fleet Hub (ESP32, Arduino, STM32, Spark Core) -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">👥 Colleague Multi-Board Fleet (ESP32 · Arduino · STM32 · Spark)</h2>
          <p class="section-sub">Any colleague's board pushing via USB Web Serial, MQTT, or <span class="mono">/api/telemetry?device=&lt;name&gt;</span> auto-appears here</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span class="chip ${fleetList.length ? 'chip-ok' : ''}">${fleetList.length} Live Board(s)</span>
          <button class="btn btn-primary btn-sm" data-action="do-connect-serial">🔌 Connect Any USB Board</button>
          <button class="btn btn-sm" data-action="open-ide">💻 Board Sketches (ESP/STM32/Arduino)</button>
        </div>
      </div>

      ${fleetList.length === 0 ? `
        <div style="padding:14px 16px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);font-size:12.5px;color:var(--text-secondary);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <span>No live colleague boards received yet. Connect via <strong>ESP32-CAM Link</strong> below, plug in any <strong>Arduino / STM32 / Spark Core</strong> over USB Serial, or POST JSON to <span class="mono">/api/telemetry?device=colleague-stm32</span>.</span>
          <div class="pill-row">
            <span class="chip">ESP32 / ESP8266</span>
            <span class="chip">Arduino Uno/Mega</span>
            <span class="chip">STM32 Nucleo/Blue Pill</span>
            <span class="chip">Spark Core</span>
          </div>
        </div>
      ` : `
        <div class="grid-auto">
          ${fleetList.map((dev) => {
            const isFocused = (c.deviceId || 'lab4-node-01') === dev.deviceId;
            const ageSec = Math.max(0, Math.round((Date.now() - dev.lastSeen) / 1000));
            return `
              <div class="glass" style="padding:13px 15px;border-radius:16px;border-color:${isFocused ? 'var(--accent)' : 'var(--glass-border)'};display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong>${dev.deviceId}</strong>
                  <span class="chip chip-ok">${dev.board}</span>
                </div>
                <div class="mono" style="font-size:12px;color:var(--text-secondary);">
                  Temp: ${dev.payload?.temp ?? '--'}°C · Hum: ${dev.payload?.hum ?? '--'}% · Grid: ${dev.payload?.voltage ?? dev.payload?.volt ?? '--'}V
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-muted);">
                  <span>Seen ${ageSec}s ago</span>
                  <button class="btn btn-sm ${isFocused ? 'btn-ok' : 'btn-primary'}" data-action="focus-fleet-device" data-id="${dev.deviceId}">
                    ${isFocused ? '● Focused' : 'Focus Board'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>

    <!-- Direct ESP32-CAM Master & Spark Core Telemetry Link -->
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">📷 ESP32-CAM Master &amp; Spark Core Live Link</h2>
          <p class="section-sub">Connect directly to your flashed <span class="mono">esp32_cam_master.ino</span> (<span class="mono">/api/telemetry</span>, <span class="mono">/api/cmd</span>, <span class="mono">:81/stream</span>) and <span class="mono">spark_core_sensors.ino</span> (UART / USB Web Serial)</p>
        </div>
        <span class="chip ${conn.espCamConnected || t.sparkOnline ? 'chip-ok' : ''}">
          ${t.sparkOnline ? '● ESP32-CAM + SPARK LIVE' : conn.espCamConnected ? '● ESP32-CAM LIVE' : '○ NOT LINKED'}
        </span>
      </div>

      <div class="grid-2">
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label style="font-size:12px;color:var(--text-secondary);font-weight:600;">
            ESP32-CAM IP / Hostname <span style="color:var(--text-muted);font-weight:400;">(AP default: http://192.168.4.1 or LAN IP)</span>
            <input class="glass-input" style="width:100%;margin-top:4px;" value="${c.espCamUrl}" placeholder="http://192.168.4.1" data-cloud-field="espCamUrl" />
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn ${c.espCamAutoPoll ? 'btn-ok' : 'btn-primary'}" data-action="espcam-toggle-link">
              ${c.espCamAutoPoll ? '● Live ESP32-CAM Link: ON (2.5s)' : '⚡ Link ESP32-CAM + Spark'}
            </button>
            <button class="btn" data-action="espcam-poll-now">🔄 Poll Now</button>
            <button class="btn ${conn.espCamStreamActive ? 'btn-ok' : ''}" data-action="espcam-toggle-stream">
              ${conn.espCamStreamActive ? '● MJPEG Stream: ON' : '🎥 Start MJPEG Stream'}
            </button>
            <button class="btn ${conn.espCamFlashOn ? 'btn-warn' : ''}" data-action="espcam-toggle-flash">💡 Flash LED</button>
            <button class="btn" data-action="espcam-ping-spark">📡 Ping Spark</button>
            <button class="btn" data-action="do-connect-serial">🔌 Spark USB Serial</button>
          </div>
        </div>

        <div class="grid-2" style="gap:10px;">
          <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:11px;color:var(--text-muted);font-weight:700;">SPARK CO-PROCESSOR</div>
            <div class="mono" style="font-size:16px;font-weight:800;margin-top:4px;color:${t.sparkOnline ? 'var(--ok)' : 'var(--text-secondary)'};">
              ${t.sparkOnline ? 'ONLINE' : 'STANDBY'} (${t.sparkPkts} pkts)
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">16-field fixed-point UART</div>
          </div>
          <div style="padding:12px 14px;border-radius:14px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);">
            <div style="font-size:11px;color:var(--text-muted);font-weight:700;">UPS BATTERY PACK</div>
            <div class="mono" style="font-size:16px;font-weight:800;margin-top:4px;">${Math.round(t.battPct)}% · ${t.battV.toFixed(2)}V</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Pin A3 · Cam ${t.camReady ? 'OK' : '--'} · SD ${t.sdReady ? 'OK' : '--'}</div>
          </div>
        </div>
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
