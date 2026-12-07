/**
 * Help & Quick Tips Guide — Friendly Onboarding for New & Advanced Users
 */

export const QUICK_TIPS = [
  'Did you know? You can monitor remote boards (not plugged into your PC) using ThingSpeak 15s live polling + Telegram /fan_on, /light_on & /photo commands in Cloud Servers!',
  'Did you know? In My Sites, you can host multiple projects on the Round Earth globe — click any site to zoom into its Google GPS coordinates and launch its monitor.',
  'Did you know? You can paste ANY existing Arduino, ESP32, STM32, or Spark .ino sketch into AI Expert and it will auto-inject the telemetry engine and build live Home cards.',
  'Did you know? Captured camera snapshots automatically include a tiny bottom-left GPS map & timestamp stamp without blocking your live security video feed.',
  'Did you know? Add a free Google AI Studio key (Gemini 2.0 Flash or Gemma 3) in AI Expert to let the agent configure boards, services, and custom datasheets for you.'
];

export function renderHelpView() {
  const guides = [
    {
      icon: '☁️',
      title: 'Monitor Remote Boards (No USB Cable Needed)',
      body: 'Have clients or colleagues running boards at another house, farm, or mine? Open <strong>Cloud Servers</strong>, enter their <strong>ThingSpeak Channel ID</strong> &amp; <strong>Telegram Bot Token / Chat ID</strong>, then enable <strong>ThingSpeak Live (15s)</strong> and <strong>Telegram Live Control</strong>. All switches and scenes will control their board remotely!'
    },
    {
      icon: '🌍',
      title: 'Host Multiple Projects on the Live Earth Globe',
      body: 'Open <strong>My Sites</strong> to create separate sites (Home, Agriculture, Mining, Transportation, Hospital, Telecom). Click <strong>Use Live GPS</strong> to capture your exact Google coordinates, pin the site to the Round Earth, and click any site to zoom in and launch its dedicated monitor.'
    },
    {
      icon: '🔌',
      title: 'Connect ANY Microcontroller (Mapped or Unmapped)',
      body: 'Go to <strong>Boards &amp; Studio</strong> to pick Arduino, ESP32, ESP8266, STM32, Raspberry Pi Pico, Particle, or <strong>Custom / Unmapped Board</strong>. Use built-in browser online flashers (<strong>ESP Web Tools</strong>, <strong>Arduino Cloud</strong>, <strong>Web DFU</strong>, <strong>UF2</strong>) or local USB Serial — the Universal Auto-Mapper reads JSON, CSV, and Key-Value streams automatically.'
    },
    {
      icon: '🤖',
      title: 'Agentic AI Expert (Free Gemma 3 & Gemini 2.0)',
      body: 'Open <strong>AI Expert</strong> to chat with the agent. Paste a board datasheet via <strong>Attach Docs</strong> or paste any existing <code>.ino</code> sketch to auto-inject telemetry and create dynamic Home sensor cards. Track every autonomous action vs. human-assisted action in the <strong>Daily Task Logs</strong>.'
    },
    {
      icon: '📷',
      title: 'ESP32-CAM Zero-Config Wi-Fi & GPS Photo Stamps',
      body: 'Power on an ESP32-CAM, join its open Wi-Fi <code>PremiseHub-Setup</code>, and open <code>http://192.168.4.1/wifi</code> to connect it to any router and your Vercel Hub URL. Live vision runs offline Motion Squares + continuous TensorFlow.js COCO-SSD classification, and saved photos get a tiny non-blocking GPS map corner stamp.'
    },
    {
      icon: '🕒',
      title: 'Automatic Time-Based Scenes & Business Themes',
      body: 'Switch between 8 friendly business themes (Home, Agriculture, Transportation, Mining, Hospital, Telecom, Industrial, Data Center). Enable <strong>Auto by Time</strong> on Home to shift scenes automatically across Morning, Afternoon, Evening, and Night.'
    }
  ];

  return `
    <section class="glass glass-card">
      <div class="section-head">
        <div>
          <h2 class="section-title">💡 Help &amp; Quick-Start Guide</h2>
          <p class="section-sub">Everything you can do with Sanctuary OS — from local Arduino/ESP/STM32 boards to global multi-site cloud telemetry</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" data-action="go-view" data-view="sites">🌍 Open My Sites</button>
          <button class="btn btn-sm" data-action="go-view" data-view="ai">🤖 Open AI Expert</button>
        </div>
      </div>

      <div class="grid-2">
        ${guides.map((g) => `
          <div class="glass" style="padding:16px 18px;border-radius:18px;display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:15px;font-weight:700;">${g.icon} ${g.title}</div>
            <p style="margin:0;font-size:13px;line-height:1.55;color:var(--text-secondary);">${g.body}</p>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}
