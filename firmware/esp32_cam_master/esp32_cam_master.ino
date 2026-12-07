/*
 * ============================================================================
 *  LEVEL 2 PREMISE TELEMETRY HUB — ESP32-CAM MASTER & FAST AI WEB UI
 * ============================================================================
 *  Fixes & Upgrades:
 *    - lru_purge_enable=true + Connection:close + non-blocking Telegram/Photo
 *      so /api/cmd and /api/telemetry NEVER freeze or go stagnant!
 *    - Tiny auto-init status strip in header (auto-pings Spark Core on boot)
 *    - Clean sensor cards (no per-sensor toggle clutter)
 *    - Saved Photos Gallery (MicroSD /api/photos + /photo?f=... + local Save)
 *    - Live Timestamp HUD + Offline Motion AI + COCO-SSD Object Detection
 * ============================================================================
 */

#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoOTA.h>
#include "esp_camera.h"
#include "esp_http_server.h"
#include <ArduinoJson.h>
#include <Preferences.h>
#include "FS.h"
#include "SD_MMC.h"

// ============================================================================
// OPEN WI-FI PROVISIONING & TRIPLE-REDUNDANCY CLOUD CONFIG (SAVED IN NVS)
// Connect to open AP "PremiseHub-Setup" -> http://192.168.4.1/wifi to change!
// ============================================================================
Preferences prefs;
String cfgSsid       = "";                           // Saved in NVS via /wifi portal
String cfgPass       = "";                           // Saved in NVS via /wifi portal
String cfgHubUrl     = "https://iotmicrohub.vercel.app"; // Vercel Hub URL (Path 1)
String cfgDeviceId   = "lab4-node-01";
String cfgMqttHost   = "broker.emqx.io";             // MQTT Cloud Backup (Path 2)
String cfgMqttTopic  = "sanctuary/lab4/telemetry";
const char* AP_SSID  = "PremiseHub-Setup";           // Open AP (no password needed)

const char* BOT_TOKEN            = "8944365980:AAE2UrPxeJdu6ySb_cChS8kVxyD1l4TOhHM";
const char* THINGSPEAK_WRITE_KEY = "L3M8JA65KDDFKNAK";

// ============================================================================
// AI-THINKER ESP32-CAM PIN MAP
// ============================================================================
#define PWDN_GPIO_NUM  32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM   0
#define SIOD_GPIO_NUM  26
#define SIOC_GPIO_NUM  27
#define Y9_GPIO_NUM    35
#define Y8_GPIO_NUM    34
#define Y7_GPIO_NUM    39
#define Y6_GPIO_NUM    36
#define Y5_GPIO_NUM    21
#define Y4_GPIO_NUM    19
#define Y3_GPIO_NUM    18
#define Y2_GPIO_NUM     5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM  23
#define PCLK_GPIO_NUM  22
#define FLASH_LED_PIN   4

// ============================================================================
// SHARED TELEMETRY & SYSTEM STATE
// ============================================================================
SemaphoreHandle_t camMutex  = NULL;
httpd_handle_t uiServer     = NULL;
httpd_handle_t streamServer = NULL;

long   telegramOffset  = 0;
String telegramChatID  = "";
String activeAlert     = "NONE";
String lastAck         = "INIT";
bool   intrusionActive = false;
bool   camReady        = false;
bool   sdReady         = false;
bool   flashOn         = false;
bool   apMode          = false;
bool   systemArmed     = true;
volatile bool pendingAiAlert = false;
unsigned long photoCounter   = 0;
unsigned long sparkRxPackets = 0;

// Telemetry from Spark Core
float temperature = 0.0f, humidity = 0.0f, distance = 0.0f;
int   motion = 0, radar = 0, gasLevel = 0, door = 0;
float voltage = 0.0f, current = 0.0f, power = 0.0f, energy = 0.0f;
float battVoltage = 0.0f;
int   battPercent = 0;
int   fanState = 0, lightPct = 0, buzzerMuted = 0;
unsigned long lastSparkPacket = 0;

unsigned long lastTelegramCheck    = 0;
unsigned long lastThingSpeakUpload = 0;
unsigned long lastCloudPush        = 0;
unsigned long lastCamCloudPush     = 0;
unsigned long lastMqttPush         = 0;
unsigned long lastWiFiCheck        = 0;
unsigned long lastAutoPing         = 0;

// ============================================================================
// EMBEDDED FAST AI WEB UI (PROGMEM)
// ============================================================================
static const char INDEX_HTML[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Premise Hub L2 — AI</title>
<style>
:root{--bg:#070c18;--card:#101828;--sub:#0b1220;--border:#1e293b;--txt:#f1f5f9;--muted:#94a3b8;--cyan:#06b6d4;--green:#10b981;--amber:#f59e0b;--red:#ef4444;--purple:#8b5cf6}
*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
body{background:var(--bg);color:var(--txt);padding:11px;max-width:1280px;margin:0 auto}
header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;background:var(--card);border:1px solid var(--border);border-radius:12px;padding:10px 14px;margin-bottom:11px}
.brand h1{font-size:1.05rem;font-weight:700}
.init-mini{font-size:.72rem;color:var(--muted);margin-top:2px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.init-mini b{color:var(--green)} .init-mini .w{color:var(--amber)}
.badges{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.pill{padding:4px 9px;border-radius:999px;font-size:.72rem;font-weight:600;background:#1e293b;border:1px solid var(--border)}
.pill.ok{color:var(--green);border-color:#065f46;background:#064e3b44}
.pill.warn{color:var(--amber);border-color:#92400e;background:#78350f44}
.pill.alert{color:#fff;background:var(--red);border-color:var(--red);animation:pulse 1s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
.grid-top{display:grid;grid-template-columns:1.35fr 1fr;gap:11px;margin-bottom:11px}
@media(max-width:880px){.grid-top{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:13px;margin-bottom:11px}
.grid-top .card{margin-bottom:0}
.card h2{font-size:.78rem;text-transform:uppercase;letter-spacing:.7px;color:var(--muted);margin-bottom:9px;display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;align-items:center}
.cam-wrap{position:relative;background:#000;border-radius:9px;overflow:hidden;aspect-ratio:4/3;display:flex;align-items:center;justify-content:center}
.cam-wrap img{width:100%;height:100%;object-fit:cover;display:none}
.cam-wrap canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.cam-ph{color:var(--muted);font-size:.82rem;text-align:center;padding:16px}
.btn-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px;align-items:center}
button{cursor:pointer;border:1px solid var(--border);background:#1e293b;color:var(--txt);padding:7px 11px;border-radius:8px;font-size:.75rem;font-weight:600;transition:.12s}
button:hover{background:#334155} button:active{transform:scale(.97)}
button.primary{background:var(--cyan);color:#04131c;border-color:var(--cyan)}
button.danger{background:var(--red);color:#fff;border-color:var(--red)}
button.success{background:var(--green);color:#041c13;border-color:var(--green)}
button.amber{background:var(--amber);color:#1f1302;border-color:var(--amber)}
button.purple{background:var(--purple);color:#fff;border-color:var(--purple)}
.ai-bar{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin-top:9px;padding:8px 10px;background:var(--sub);border:1px solid var(--border);border-radius:8px;font-size:.73rem}
.ai-bar label{display:flex;align-items:center;gap:4px;cursor:pointer}
.gauges{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:9px}
.gauge{background:var(--sub);border:1px solid var(--border);border-radius:9px;padding:10px}
.gauge .lbl{font-size:.7rem;color:var(--muted);margin-bottom:2px}
.gauge .val{font-size:1.4rem;font-weight:700}
.gauge .unit{font-size:.74rem;color:var(--muted);margin-left:3px}
.bar{height:5px;background:#1e293b;border-radius:99px;overflow:hidden;margin-top:6px}
.bar>div{height:100%;width:0%;border-radius:99px;transition:width .3s}
.log-box{background:var(--sub);border:1px solid var(--border);border-radius:9px;padding:8px;height:145px;overflow-y:auto;font-family:ui-monospace,monospace;font-size:.71rem;line-height:1.4}
.log-box div{border-bottom:1px solid #1e293b55;padding:2px 0}
.log-box .ai{color:#38bdf8}.log-box .al{color:#f87171;font-weight:700}.log-box .ok{color:#34d399}
.sensors{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:9px;margin-bottom:11px}
.s-card{background:var(--card);border:1px solid var(--border);border-radius:11px;padding:11px}
.s-card.hot{border-color:var(--red);background:#450a0a55}
.s-card .lbl{font-size:.71rem;color:var(--muted);font-weight:600;margin-bottom:4px}
.s-card .val{font-size:1.3rem;font-weight:700}
.s-card .sub{font-size:.69rem;color:var(--muted);margin-top:3px}
.ctrl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:9px}
.ctrl-box{background:var(--sub);border:1px solid var(--border);border-radius:9px;padding:10px}
.ctrl-box .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:.8rem;font-weight:600}
input[type=range]{width:100%;accent-color:var(--cyan)}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px}
.g-item{background:var(--sub);border:1px solid var(--border);border-radius:9px;overflow:hidden;font-size:.7rem}
.g-item img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#000}
.g-meta{padding:6px 8px;display:flex;justify-content:space-between;align-items:center;gap:4px}
.g-meta a{color:var(--cyan);text-decoration:none;font-weight:600}
#toast{position:fixed;bottom:14px;right:14px;background:#1e293b;color:#fff;border:1px solid var(--cyan);padding:8px 14px;border-radius:8px;font-size:.76rem;opacity:0;pointer-events:none;transition:opacity .2s;z-index:99}
#toast.show{opacity:1}
</style>
</head>
<body>
<header>
  <div class="brand">
    <h1>Premise Telemetry Hub <span style="color:var(--cyan)">L2 · AI</span></h1>
    <div class="init-mini" id="initLine">Init: <b>ESP</b> · <span class="w" id="stSpark">SPARK...</span> · <span id="stCam">CAM...</span> · <span id="stSd">SD...</span> · <span id="stIp">--</span></div>
  </div>
  <div class="badges">
    <span id="secBadge" class="pill ok">ARMED · OK</span>
    <span id="aiBadge" class="pill">AI: READY</span>
    <span id="battBadge" class="pill">UPS: --%</span>
    <button id="armBtn" class="danger" style="padding:4px 9px" onclick="toggleArm()">ARMED</button>
  </div>
</header>

<section class="grid-top">
  <div class="card">
    <h2>AI Surveillance Camera &amp; Live Timestamp <span id="aiDet" style="font-size:.7rem;color:var(--cyan)">0 det</span></h2>
    <div class="cam-wrap">
      <img id="camImg" crossorigin="anonymous" alt="ESP32-CAM">
      <canvas id="aiCanvas" width="320" height="240"></canvas>
      <div id="camPh" class="cam-ph">Click <b>Start Live AI Stream</b> or <b>Snapshot</b></div>
    </div>
    <div class="btn-row">
      <button id="streamBtn" class="primary" onclick="toggleStream()">Start Live AI Stream</button>
      <button onclick="takeSnap()">Snapshot</button>
      <button class="success" onclick="savePhoto()">Save Photo</button>
      <button id="flashBtn" onclick="toggleFlash()">Flash: OFF</button>
    </div>
    <div class="ai-bar">
      <label><input type="checkbox" id="chkTs" checked> Timestamp</label>
      <label><input type="checkbox" id="chkMotion" checked> AI Vision Boxes</label>
      <label><input type="checkbox" id="chkAutoSnap" checked> Auto-Snap Motion</label>
      <label><input type="checkbox" id="chkObj" onchange="toggleObjAI()"> Neural COCO-SSD</label>
      <label style="margin-left:auto">Sens <input type="range" id="sensRng" min="15" max="80" value="40" style="width:60px"></label>
    </div>
  </div>

  <div class="card">
    <h2>AC Grid Power &amp; Live Event Log <span id="gridBadge" class="pill ok" style="font-size:.68rem">NORMAL</span></h2>
    <div class="gauges">
      <div class="gauge"><div class="lbl">Voltage (ZMPT101B)</div><div><span id="vVal" class="val">0.0</span><span class="unit">V</span></div><div class="bar"><div id="vBar" style="background:var(--cyan)"></div></div></div>
      <div class="gauge"><div class="lbl">Current (ACS712)</div><div><span id="iVal" class="val">0.00</span><span class="unit">A</span></div><div class="bar"><div id="iBar" style="background:var(--purple)"></div></div></div>
      <div class="gauge"><div class="lbl">Real Power</div><div><span id="pVal" class="val">0.0</span><span class="unit">W</span></div><div class="bar"><div id="pBar" style="background:var(--amber)"></div></div></div>
      <div class="gauge"><div class="lbl">Energy</div><div><span id="eVal" class="val">0.00</span><span class="unit">kWh</span></div><div class="bar"><div style="background:var(--green);width:100%"></div></div></div>
    </div>
    <div id="evLog" class="log-box"><div class="ok">[AUTO-INIT] Hub started, pinging Spark Core...</div></div>
  </div>
</section>

<section class="sensors">
  <div class="s-card"><div class="lbl">Temperature (DHT22)</div><div class="val"><span id="tVal">--</span> °C</div><div class="sub">Humidity: <b id="hVal">--</b>% · D2</div></div>
  <div class="s-card"><div class="lbl">Ultrasonic (HC-SR04)</div><div class="val"><span id="dVal">--</span> cm</div><div class="sub">Proximity / Tank · D6/D7</div></div>
  <div class="s-card" id="c_pir"><div class="lbl">PIR Motion</div><div class="val" id="pirVal">CLEAR</div><div class="sub">HC-SR501 IR · D3</div></div>
  <div class="s-card" id="c_radar"><div class="lbl">Microwave Radar</div><div class="val" id="radVal">CLEAR</div><div class="sub">RCWL-0516 · A2</div></div>
  <div class="s-card" id="c_door"><div class="lbl">Door Contact</div><div class="val" id="doorVal">CLOSED</div><div class="sub">MC-38 Reed · D5</div></div>
  <div class="s-card" id="c_gas"><div class="lbl">Gas / Smoke (MQ-2)</div><div class="val" id="gasVal">SAFE</div><div class="sub">Exhaust Interlock · D4</div></div>
  <div class="s-card"><div class="lbl">UPS Battery Pack</div><div class="val"><span id="bPct">--</span> %</div><div class="sub" id="bVolt">-- V · Pin A3</div></div>
</section>

<section class="card">
  <h2>Actuator &amp; System Controls <button class="primary" style="padding:4px 9px;font-size:.7rem" onclick="sendCmd('AUTO')">All Auto</button></h2>
  <div class="ctrl-grid">
    <div class="ctrl-box">
      <div class="top"><span>Light Dimmer (MOSFET A4)</span><span id="lightState" style="color:var(--cyan)">0%</span></div>
      <input type="range" id="dimSlider" min="0" max="100" value="0" onchange="sendCmd('DIM_'+this.value)">
      <div class="btn-row"><button class="amber" onclick="sendCmd('LIGHT_ON')">ON</button><button onclick="sendCmd('LIGHT_OFF')">OFF</button><button onclick="sendCmd('LIGHT_AUTO')">AUTO</button></div>
    </div>
    <div class="ctrl-box">
      <div class="top"><span>Exhaust Fan (Relay A5)</span><span id="fanState" style="color:var(--cyan)">OFF</span></div>
      <div class="btn-row"><button class="success" onclick="sendCmd('FAN_ON')">ON</button><button onclick="sendCmd('FAN_OFF')">OFF</button><button onclick="sendCmd('FAN_AUTO')">AUTO</button></div>
    </div>
    <div class="ctrl-box">
      <div class="top"><span>Alarm Buzzer (A6)</span><span id="buzState" style="color:var(--green)">ARMED</span></div>
      <div class="btn-row"><button class="danger" onclick="sendCmd('BUZZER_OFF')">MUTE / CLEAR</button><button onclick="sendCmd('BUZZER_ON')">ARM</button><button class="purple" onclick="sendCmd('TEST_BEEP')">TEST</button></div>
    </div>
  </div>
</section>

<section class="card">
  <h2>Saved Photos &amp; Evidence Gallery <span id="galInfo" style="font-size:.7rem">Click Save Photo to store</span> <button style="padding:4px 9px;font-size:.7rem" onclick="loadGallery()">Refresh SD</button></h2>
  <div id="gallery" class="gallery"><div style="color:var(--muted);font-size:.78rem">No saved photos yet. Click <b>Save Photo</b> above to capture to SD card &amp; gallery.</div></div>
</section>

<div id="toast"></div>

<script>
let streaming=false, flashState=false, armed=true, lastAlertStr='NONE', polling=false;
let prevFrame=null, cocoModel=null, objBusy=false, lastObjBoxes=[], lastAiAlert=0, lastAutoSnap=0;
let localPhotos=[];
const offCvs=document.createElement('canvas'); offCvs.width=80; offCvs.height=60;
const offCtx=offCvs.getContext('2d',{willReadFrequently:true});
const cleanCvs=document.createElement('canvas'); cleanCvs.width=320; cleanCvs.height=240;
const cleanCtx=cleanCvs.getContext('2d');

function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800);}
function addLog(msg,cls=''){
  const b=document.getElementById('evLog'), d=document.createElement('div');
  d.className=cls; d.textContent=`[${new Date().toLocaleTimeString()}] ${msg}`;
  b.prepend(d); if(b.children.length>35) b.removeChild(b.lastChild);
}

async function sendCmd(c){
  try{
    const ctrl=new AbortController(); setTimeout(()=>ctrl.abort(),4000);
    const r=await fetch('/api/cmd?c='+encodeURIComponent(c),{signal:ctrl.signal,cache:'no-store'});
    const j=await r.json();
    if(j.ok){ toast('OK: '+c); addLog('CMD -> '+c,'ok'); }
  }catch(e){ toast('Cmd timeout — retry'); addLog('CMD ERR: '+c,'al'); }
}

function toggleArm(){
  armed=!armed; sendCmd(armed?'ARM_ON':'ARM_OFF');
  const b=document.getElementById('armBtn');
  b.textContent=armed?'ARMED':'DISARMED'; b.className=armed?'danger':'';
}
function toggleFlash(){
  flashState=!flashState; sendCmd(flashState?'FLASH_ON':'FLASH_OFF');
  document.getElementById('flashBtn').textContent=flashState?'Flash: ON':'Flash: OFF';
}
function toggleStream(){
  const img=document.getElementById('camImg'), ph=document.getElementById('camPh'), btn=document.getElementById('streamBtn');
  if(!streaming){
    img.crossOrigin='anonymous';
    img.src=`http://${location.hostname}:81/stream?t=${Date.now()}`;
    img.style.display='block'; ph.style.display='none';
    btn.textContent='Stop Stream'; btn.className='danger';
    streaming=true; prevFrame=null;
    document.getElementById('aiBadge').textContent=cocoModel?'AI: NEURAL ON':'AI: VISION ON';
    document.getElementById('aiBadge').className='pill ok';
    addLog('Live AI stream ON','ai');
    requestAnimationFrame(aiLoop);
  }else{
    img.src=''; img.style.display='none'; ph.style.display='block';
    btn.textContent='Start Live AI Stream'; btn.className='primary';
    streaming=false;
  }
}
function takeSnap(){
  if(streaming) toggleStream();
  const img=document.getElementById('camImg'), ph=document.getElementById('camPh');
  img.onload=()=>{ drawHudOnce(); };
  img.src='/capture?t='+Date.now(); img.style.display='block'; ph.style.display='none';
  addLog('Snapshot taken','ok');
}

async function savePhoto(){
  const img=document.getElementById('camImg'), cvs=document.getElementById('aiCanvas');
  if(img.style.display!=='none' && img.complete && img.naturalWidth>0){
    drawHudOnce();
    const dataUrl=cvs.toDataURL('image/jpeg',0.88);
    const name='AI_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.jpg';
    localPhotos.unshift({name,url:dataUrl,src:'LOCAL'});
    if(localPhotos.length>12) localPhotos.pop();
    renderGallery();
  }
  try{
    const r=await fetch('/api/save',{cache:'no-store'});
    const j=await r.json();
    if(j.saved){ toast('Saved to SD: '+j.file); addLog('Saved to SD: '+j.file,'ok'); loadGallery(); }
    else { toast('Saved to Browser Gallery (No SD)'); addLog('Saved to Browser Gallery','ai'); }
  }catch(e){ toast('Saved to Browser Gallery'); }
}

async function loadGallery(){
  try{
    const r=await fetch('/api/photos',{cache:'no-store'});
    const sdList=await r.json();
    renderGallery(sdList);
  }catch(e){ renderGallery([]); }
}

function renderGallery(sdList=[]){
  const g=document.getElementById('gallery');
  const all=[...localPhotos, ...sdList.map(f=>({name:f,url:'/photo?f='+encodeURIComponent(f),src:'SD'}))];
  document.getElementById('galInfo').textContent=`${all.length} photo(s) saved`;
  if(!all.length){ g.innerHTML='<div style="color:var(--muted);font-size:.78rem">No saved photos yet. Click <b>Save Photo</b> above.</div>'; return; }
  g.innerHTML=all.map(p=>`<div class="g-item"><img src="${p.url}" loading="lazy"><div class="g-meta"><span>${p.name}</span><a href="${p.url}" download="${p.name}">Download</a></div></div>`).join('');
}

async function toggleObjAI(){
  const on=document.getElementById('chkObj').checked;
  if(!on){ lastObjBoxes=[]; return; }
  if(cocoModel){ toast('COCO-SSD active'); return; }
  const ab=document.getElementById('aiBadge'); ab.textContent='AI: LOADING...'; ab.className='pill warn';
  try{
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.17.0/dist/tf.min.js');
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js');
    cocoModel=await cocoSsd.load({base:'lite_mobilenet_v2'});
    ab.textContent='AI: COCO-SSD ON'; ab.className='pill ok';
    addLog('COCO-SSD Object Detection ready','ok');
  }catch(e){
    ab.textContent='AI: OFFLINE MOTION'; ab.className='pill warn';
    addLog('Offline mode: using Motion AI','ai');
    document.getElementById('chkObj').checked=false;
  }
}
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s);});}

function drawHudOnce(){
  const img=document.getElementById('camImg'), cvs=document.getElementById('aiCanvas'), ctx=cvs.getContext('2d');
  if(!img.complete || img.naturalWidth===0) return;
  ctx.drawImage(img,0,0,cvs.width,cvs.height);
  drawOverlay(ctx,cvs.width,cvs.height,null);
}
function drawOverlay(ctx,w,h,mBox){
  if(document.getElementById('chkTs').checked){
    ctx.fillStyle='rgba(0,0,0,0.62)'; ctx.fillRect(0,0,w,19);
    ctx.fillStyle='#06b6d4'; ctx.font='bold 10px monospace';
    ctx.fillText(`CAM-01 L2 | ${new Date().toISOString().replace('T',' ').slice(0,19)} | ${armed?'ARMED':'DISARMED'}`, 5, 13);
  }
  if(mBox){
    const col=mBox.cls==='PERSON / LARGE'?'#ef4444':'#f59e0b';
    ctx.strokeStyle=col; ctx.lineWidth=2; ctx.strokeRect(mBox.x,mBox.y,mBox.w,mBox.h);
    ctx.fillStyle=col; ctx.fillRect(mBox.x,Math.max(19,mBox.y-13),Math.min(w-mBox.x,125),13);
    ctx.fillStyle='#fff'; ctx.font='bold 9px monospace';
    ctx.fillText(`${mBox.cls} ${mBox.conf}%`, mBox.x+3, Math.max(29,mBox.y-3));
  }
  for(const b of lastObjBoxes){
    const [x,y,bw,bh]=b.bbox, isP=b.class==='person';
    ctx.strokeStyle=isP?'#ef4444':'#10b981'; ctx.lineWidth=2; ctx.strokeRect(x,y,bw,bh);
    ctx.fillStyle=isP?'#ef4444':'#10b981'; ctx.fillRect(x,Math.max(19,y-14),Math.min(w-x,112),14);
    ctx.fillStyle='#fff'; ctx.font='bold 10px monospace';
    ctx.fillText(`${b.class.toUpperCase()} ${Math.round(b.score*100)}%`, x+3, Math.max(29,y-4));
  }
}

function autoSnapMotion(reason){
  if(!document.getElementById('chkAutoSnap').checked) return;
  if(Date.now()-lastAutoSnap < 5000) return;
  lastAutoSnap=Date.now();
  try{
    const cvs=document.getElementById('aiCanvas');
    const dataUrl=cvs.toDataURL('image/jpeg',0.85);
    const name='AUTO_'+new Date().toISOString().replace(/[:.]/g,'-').slice(11,19)+'.jpg';
    localPhotos.unshift({name,url:dataUrl,src:'AUTO'});
    if(localPhotos.length>15) localPhotos.pop();
    renderGallery();
    addLog('AUTO-SNAP: '+reason,'ai');
    fetch('/api/save',{cache:'no-store'}).catch(()=>{});
  }catch(e){}
}

function aiLoop(){
  if(!streaming) return;
  const img=document.getElementById('camImg'), cvs=document.getElementById('aiCanvas'), ctx=cvs.getContext('2d');
  if(img.complete && img.naturalWidth>0){
    try{
      cleanCtx.drawImage(img,0,0,cvs.width,cvs.height);
      ctx.drawImage(cleanCvs,0,0);
      let mBox=null;
      if(document.getElementById('chkMotion').checked){
        offCtx.drawImage(cleanCvs,0,0,80,60);
        const cur=offCtx.getImageData(0,0,80,60).data;
        if(prevFrame){
          const thr=95-Number(document.getElementById('sensRng').value);
          let minX=80,minY=60,maxX=0,maxY=0,cnt=0;
          for(let y=0;y<60;y++) for(let x=0;x<80;x++){
            const i=(y*80+x)*4;
            if(Math.abs(cur[i]-prevFrame[i])+Math.abs(cur[i+1]-prevFrame[i+1])+Math.abs(cur[i+2]-prevFrame[i+2])>thr*2){
              cnt++; if(x<minX)minX=x; if(y<minY)minY=y; if(x>maxX)maxX=x; if(y>maxY)maxY=y;
            }
          }
          if(cnt>22){
            const bw=(maxX-minX)*4, bh=(maxY-minY)*4;
            const area=bw*bh;
            const cls=(area>9000 || (bh>90 && bh>bw*0.9))?'PERSON / LARGE':(area>2500?'OBJECT':'MOTION');
            const conf=Math.min(99, Math.round(55 + cnt*0.45));
            mBox={x:minX*4,y:minY*4,w:Math.max(24,bw),h:Math.max(24,bh),cls,conf};
            document.getElementById('aiDet').textContent=`${cls} (${cnt}px)`;
            drawOverlay(ctx,cvs.width,cvs.height,mBox);
            autoSnapMotion(cls);
            if(armed && Date.now()-lastAiAlert>7000){ lastAiAlert=Date.now(); addLog('AI INTRUSION: '+cls,'al'); sendCmd('AI_ALERT'); }
          } else {
            document.getElementById('aiDet').textContent=lastObjBoxes.length?`${lastObjBoxes.length} obj`:'CLEAR';
          }
        }
        prevFrame=new Uint8ClampedArray(cur);
      }
      if(cocoModel && document.getElementById('chkObj').checked && !objBusy){
        objBusy=true;
        cocoModel.detect(cleanCvs).then(preds=>{
          lastObjBoxes=preds.filter(p=>p.score>0.42);
          if(lastObjBoxes.length) document.getElementById('aiDet').textContent=lastObjBoxes.map(p=>p.class).join(', ');
          const p=lastObjBoxes.find(x=>x.class==='person');
          if(p){
            autoSnapMotion('PERSON '+Math.round(p.score*100)+'%');
            if(armed && Date.now()-lastAiAlert>7000){ lastAiAlert=Date.now(); addLog(`AI PERSON (${Math.round(p.score*100)}%)`,'al'); sendCmd('AI_ALERT'); }
          }
          objBusy=false;
        }).catch(()=>{objBusy=false;});
      }
      if(!mBox) drawOverlay(ctx,cvs.width,cvs.height,null);
    }catch(e){}
  }
  setTimeout(()=>requestAnimationFrame(aiLoop), 130);
}

async function poll(){
  if(polling) return;
  polling=true;
  try{
    const ctrl=new AbortController(); setTimeout(()=>ctrl.abort(),3000);
    const r=await fetch('/api/telemetry',{signal:ctrl.signal,cache:'no-store'});
    const d=await r.json();

    const sp=document.getElementById('stSpark');
    sp.textContent=d.sparkOnline?`SPARK OK (${d.pkts})`:'NO SPARK';
    sp.className=d.sparkOnline?'':'w';
    document.getElementById('stCam').textContent=d.cam?'CAM OK':'CAM ERR';
    document.getElementById('stSd').textContent=d.sd?`SD OK (${d.photos})`:'NO SD';
    document.getElementById('stIp').textContent=d.ip;

    const sec=document.getElementById('secBadge');
    if(d.alert && d.alert!=='NONE'){
      sec.textContent='ALERT: '+d.alert; sec.className='pill alert';
      if(lastAlertStr!==d.alert){ addLog('BREACH: '+d.alert,'al'); lastAlertStr=d.alert; }
    }else{
      sec.textContent=armed?'ARMED · OK':'DISARMED'; sec.className='pill '+(armed?'ok':'warn');
      lastAlertStr='NONE';
    }

    const batt=document.getElementById('battBadge');
    const gb=document.getElementById('gridBadge');

    if(!d.sparkOnline){
      batt.textContent='UPS: --'; batt.className='pill warn';
      gb.textContent='NO SPARK'; gb.className='pill warn';
      ['vVal','iVal','pVal','eVal','tVal','hVal','dVal','bPct'].forEach(id=>document.getElementById(id).textContent='--');
      ['vBar','iBar','pBar'].forEach(id=>document.getElementById(id).style.width='0%');
      document.getElementById('bVolt').textContent='Waiting for Spark Core TX/RX';
      ['pirVal','radVal','doorVal','gasVal'].forEach(id=>document.getElementById(id).textContent='WAIT');
      ['c_pir','c_radar','c_door','c_gas'].forEach(id=>document.getElementById(id).classList.remove('hot'));
      document.getElementById('lightState').textContent='--';
      document.getElementById('fanState').textContent='--';
      document.getElementById('buzState').textContent='--';
    } else {
      batt.textContent=`UPS: ${d.battPct}% (${d.battV.toFixed(2)}V)`;
      batt.className='pill '+(d.battPct>30?'ok':'warn');

      document.getElementById('vVal').textContent=d.voltage.toFixed(1);
      document.getElementById('iVal').textContent=d.current.toFixed(2);
      document.getElementById('pVal').textContent=d.power.toFixed(1);
      document.getElementById('eVal').textContent=d.energy.toFixed(2);
      document.getElementById('vBar').style.width=Math.min(100,(d.voltage/260)*100)+'%';
      document.getElementById('iBar').style.width=Math.min(100,(d.current/20)*100)+'%';
      document.getElementById('pBar').style.width=Math.min(100,(d.power/2500)*100)+'%';

      if(d.voltage<10){gb.textContent='BLACKOUT';gb.className='pill alert';}
      else if(d.voltage<180){gb.textContent='BROWNOUT';gb.className='pill warn';}
      else if(d.voltage>260){gb.textContent='SURGE';gb.className='pill alert';}
      else{gb.textContent='NORMAL';gb.className='pill ok';}

      document.getElementById('tVal').textContent=d.temp.toFixed(1);
      document.getElementById('hVal').textContent=d.hum.toFixed(1);
      document.getElementById('dVal').textContent=d.dist.toFixed(1);
      document.getElementById('bPct').textContent=d.battPct;
      document.getElementById('bVolt').textContent=d.battV.toFixed(2)+' V · Pin A3';
      document.getElementById('pirVal').textContent=d.motion?'MOTION!':'CLEAR';
      document.getElementById('c_pir').classList.toggle('hot',!!d.motion);
      document.getElementById('radVal').textContent=d.radar?'DETECTED':'CLEAR';
      document.getElementById('c_radar').classList.toggle('hot',!!d.radar);
      document.getElementById('doorVal').textContent=d.door?'OPEN!':'CLOSED';
      document.getElementById('c_door').classList.toggle('hot',!!d.door);
      document.getElementById('gasVal').textContent=d.gas?'LEAK!':'SAFE';
      document.getElementById('c_gas').classList.toggle('hot',!!d.gas);

      document.getElementById('lightState').textContent=d.lightPct+'%';
      document.getElementById('dimSlider').value=d.lightPct;
      document.getElementById('fanState').textContent=d.fan?'ON':'OFF';
      document.getElementById('buzState').textContent=d.muted?'MUTED':'ARMED';
    }
  }catch(e){}
  polling=false;
  setTimeout(poll, 1600);
}

// Auto-init on startup: ping Spark Core, start telemetry poll, load SD gallery
sendCmd('PING');
poll();
loadGallery();
</script>
</body>
</html>)rawliteral";

// ============================================================================
// CAMERA & MICROSD INIT
// ============================================================================
bool initializeCamera() {
  camera_config_t config = {};
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM; config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM; config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM; config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM; config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk  = XCLK_GPIO_NUM; config.pin_pclk  = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM; config.pin_href = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM; config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn  = PWDN_GPIO_NUM; config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size   = FRAMESIZE_QVGA;
  config.jpeg_quality = 14;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  if (psramFound()) { config.fb_count = 2; config.fb_location = CAMERA_FB_IN_PSRAM; }
  else              { config.fb_count = 1; config.fb_location = CAMERA_FB_IN_DRAM;  }

  if (esp_camera_init(&config) != ESP_OK) { Serial.println("CAMERA: init failed"); camReady = false; return false; }
  sensor_t* s = esp_camera_sensor_get();
  if (s) { s->set_vflip(s, 1); s->set_hmirror(s, 1); }
  camReady = true;
  Serial.println("CAMERA: ok");
  return true;
}

void initializeSD() {
  if (!SD_MMC.begin("/sdcard", true)) { Serial.println("SD: mount failed"); return; }
  if (SD_MMC.cardType() == CARD_NONE) { Serial.println("SD: no card"); return; }
  sdReady = true;
  pinMode(FLASH_LED_PIN, OUTPUT);
  digitalWrite(FLASH_LED_PIN, LOW);
  char path[32];
  do { photoCounter++; snprintf(path, sizeof(path), "/photo_%lu.jpg", photoCounter); } while (SD_MMC.exists(path));
  Serial.println("SD: ok");
}

String savePhotoToSD(camera_fb_t* fb) {
  if (!sdReady || !fb) return "";
  char name[32], path[40];
  snprintf(name, sizeof(name), "photo_%lu.jpg", photoCounter);
  snprintf(path, sizeof(path), "/%s", name);
  File file = SD_MMC.open(path, FILE_WRITE);
  if (!file) return "";
  size_t written = file.write(fb->buf, fb->len);
  file.close();
  if (written != fb->len) return "";
  photoCounter++;
  return String(name);
}

// ============================================================================
// TELEGRAM & THINGSPEAK (Short timeouts so HTTP UI stays responsive)
// ============================================================================
bool sendTelegramMessage(String chatID, String message) {
  if (apMode || chatID == "" || WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client; client.setInsecure(); client.setTimeout(3);
  HTTPClient https; https.setTimeout(2500);
  String url = "https://api.telegram.org/bot" + String(BOT_TOKEN) + "/sendMessage";
  if (!https.begin(client, url)) return false;
  https.addHeader("Content-Type", "application/json");
  int code = https.POST("{\"chat_id\":\"" + chatID + "\",\"text\":\"" + message + "\"}");
  https.end();
  return (code == 200);
}

bool sendPhotoToTelegram(String chatID, camera_fb_t* fb) {
  if (apMode || chatID == "" || !fb || WiFi.status() != WL_CONNECTED) return false;
  WiFiClientSecure client; client.setInsecure(); client.setTimeout(5);
  if (!client.connect("api.telegram.org", 443)) return false;
  String boundary = "----ESP32CamBoundary";
  String head = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"chat_id\"\r\n\r\n" + chatID
              + "\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"security.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";
  size_t totalLength = head.length() + fb->len + tail.length();

  client.print("POST /bot"); client.print(BOT_TOKEN); client.println("/sendPhoto HTTP/1.1");
  client.println("Host: api.telegram.org");
  client.println("Content-Type: multipart/form-data; boundary=" + boundary);
  client.print("Content-Length: "); client.println(totalLength);
  client.println("Connection: close\r\n");
  client.print(head);
  for (size_t n = 0; n < fb->len; n += 1024) {
    size_t chunk = (n + 1024 < fb->len) ? 1024 : (fb->len - n);
    client.write(fb->buf + n, chunk);
  }
  client.print(tail);
  delay(800);
  client.stop();
  return true;
}

void captureSecurityPhoto() {
  if (xSemaphoreTake(camMutex, pdMS_TO_TICKS(1500)) != pdTRUE) return;
  camera_fb_t* fb = esp_camera_fb_get();
  if (fb) {
    savePhotoToSD(fb);
    if (telegramChatID != "") sendPhotoToTelegram(telegramChatID, fb);
    esp_camera_fb_return(fb);
  }
  xSemaphoreGive(camMutex);
}

// ============================================================================
// EMBEDDED HTTP SERVER HANDLERS (Non-blocking, Connection: close)
// ============================================================================
static esp_err_t indexHandler(httpd_req_t *req) {
  httpd_resp_set_type(req, "text/html");
  httpd_resp_set_hdr(req, "Connection", "close");
  return httpd_resp_send(req, INDEX_HTML, strlen(INDEX_HTML));
}

static esp_err_t telemetryHandler(httpd_req_t *req) {
  unsigned long age = (lastSparkPacket > 0) ? (millis() - lastSparkPacket) / 1000UL : 999;
  bool sparkOnline  = (lastSparkPacket > 0 && age < 6);
  String ipStr      = apMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();

  char json[520];
  snprintf(json, sizeof(json),
    "{\"temp\":%.2f,\"hum\":%.2f,\"dist\":%.1f,\"motion\":%d,\"radar\":%d,"
    "\"voltage\":%.2f,\"current\":%.3f,\"power\":%.2f,\"energy\":%.4f,"
    "\"gas\":%d,\"door\":%d,\"battV\":%.2f,\"battPct\":%d,"
    "\"fan\":%d,\"lightPct\":%d,\"muted\":%d,\"alert\":\"%s\","
    "\"sparkOnline\":%s,\"pkts\":%lu,\"cam\":%s,\"sd\":%s,\"photos\":%lu,\"ip\":\"%s\"}",
    temperature, humidity, distance, motion, radar,
    voltage, current, power, energy,
    gasLevel, door, battVoltage, battPercent,
    fanState, lightPct, buzzerMuted, activeAlert.c_str(),
    sparkOnline ? "true" : "false", sparkRxPackets,
    camReady ? "true" : "false", sdReady ? "true" : "false", photoCounter, ipStr.c_str());

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Connection", "close");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  return httpd_resp_send(req, json, strlen(json));
}

static esp_err_t cmdHandler(httpd_req_t *req) {
  char query[64] = {0}, cmdVal[32] = {0};
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    httpd_query_key_value(query, "c", cmdVal, sizeof(cmdVal));
  }
  String c = String(cmdVal);
  c.toUpperCase();

  if      (c == "FLASH_ON")  { flashOn = true;  digitalWrite(FLASH_LED_PIN, HIGH); }
  else if (c == "FLASH_OFF") { flashOn = false; digitalWrite(FLASH_LED_PIN, LOW);  }
  else if (c == "ARM_ON")    { systemArmed = true;  Serial.println("CMD,BUZZER_ON"); }
  else if (c == "ARM_OFF")   { systemArmed = false; activeAlert = "NONE"; Serial.println("CMD,BUZZER_OFF"); }
  else if (c == "AI_ALERT")  { if (systemArmed) { activeAlert = "AI_INTRUSION"; Serial.println("CMD,TEST_BEEP"); pendingAiAlert = true; } }
  else if (c.length() > 0)   { Serial.println("CMD," + c); }

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Connection", "close");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  String resp = "{\"ok\":true,\"cmd\":\"" + c + "\"}";
  return httpd_resp_send(req, resp.c_str(), resp.length());
}

static esp_err_t saveHandler(httpd_req_t *req) {
  String savedName = "";
  if (sdReady && xSemaphoreTake(camMutex, pdMS_TO_TICKS(1500)) == pdTRUE) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (fb) { savedName = savePhotoToSD(fb); esp_camera_fb_return(fb); }
    xSemaphoreGive(camMutex);
  }
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Connection", "close");
  String resp = savedName.length() ? ("{\"saved\":true,\"file\":\"" + savedName + "\"}") : "{\"saved\":false}";
  return httpd_resp_send(req, resp.c_str(), resp.length());
}

static esp_err_t photosListHandler(httpd_req_t *req) {
  String out = "[";
  if (sdReady) {
    File root = SD_MMC.open("/");
    int count = 0;
    if (root) {
      File f = root.openNextFile();
      while (f && count < 12) {
        String name = String(f.name());
        if (name.startsWith("/")) name = name.substring(1);
        if (!f.isDirectory() && name.endsWith(".jpg")) {
          if (count > 0) out += ",";
          out += "\"" + name + "\"";
          count++;
        }
        f = root.openNextFile();
      }
      root.close();
    }
  }
  out += "]";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Connection", "close");
  return httpd_resp_send(req, out.c_str(), out.length());
}

static esp_err_t photoFileHandler(httpd_req_t *req) {
  char query[64] = {0}, fname[40] = {0};
  if (!sdReady || httpd_req_get_url_query_str(req, query, sizeof(query)) != ESP_OK ||
      httpd_query_key_value(query, "f", fname, sizeof(fname)) != ESP_OK) {
    httpd_resp_send_404(req); return ESP_FAIL;
  }
  String path = "/" + String(fname);
  path.replace("..", "");
  File f = SD_MMC.open(path, FILE_READ);
  if (!f) { httpd_resp_send_404(req); return ESP_FAIL; }

  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Connection", "close");
  uint8_t buf[1024];
  size_t n;
  while ((n = f.read(buf, sizeof(buf))) > 0) {
    if (httpd_resp_send_chunk(req, (const char*)buf, n) != ESP_OK) { f.close(); return ESP_FAIL; }
  }
  f.close();
  return httpd_resp_send_chunk(req, NULL, 0);
}

static esp_err_t captureHandler(httpd_req_t *req) {
  if (xSemaphoreTake(camMutex, pdMS_TO_TICKS(1500)) != pdTRUE) { httpd_resp_send_500(req); return ESP_FAIL; }
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) { xSemaphoreGive(camMutex); httpd_resp_send_500(req); return ESP_FAIL; }
  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Connection", "close");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Cache-Control", "no-store");
  esp_err_t res = httpd_resp_send(req, (const char *)fb->buf, fb->len);
  esp_camera_fb_return(fb);
  xSemaphoreGive(camMutex);
  return res;
}

static esp_err_t streamHandler(httpd_req_t *req) {
  static const char* STREAM_CT   = "multipart/x-mixed-replace;boundary=frame";
  static const char* STREAM_PART = "\r\n--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";
  esp_err_t res = httpd_resp_set_type(req, STREAM_CT);
  if (res != ESP_OK) return res;
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");

  char partBuf[64];
  while (true) {
    if (xSemaphoreTake(camMutex, pdMS_TO_TICKS(1000)) == pdTRUE) {
      camera_fb_t *fb = esp_camera_fb_get();
      if (fb) {
        size_t hlen = snprintf(partBuf, sizeof(partBuf), STREAM_PART, fb->len);
        res = httpd_resp_send_chunk(req, partBuf, hlen);
        if (res == ESP_OK) res = httpd_resp_send_chunk(req, (const char *)fb->buf, fb->len);
        esp_camera_fb_return(fb);
      } else res = ESP_FAIL;
      xSemaphoreGive(camMutex);
    }
    if (res != ESP_OK) break;
    vTaskDelay(pdMS_TO_TICKS(80));
  }
  return res;
}

// ============================================================================
// OPEN WI-FI & CLOUD PROVISIONING PORTAL (/wifi, /api/scan, /api/wifi)
// ============================================================================
static const char WIFI_SETUP_HTML[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PremiseHub Wi-Fi & Cloud Setup</title>
<style>
body{margin:0;padding:18px;font-family:system-ui,sans-serif;background:#070b18;color:#f1f5ff;max-width:480px;margin:0 auto}
.card{background:rgba(18,26,48,.85);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:18px;margin-bottom:14px}
h2{margin:0 0 8px;font-size:18px} label{display:block;font-size:12px;color:#94a3b8;margin-top:10px}
input{width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #334155;background:#0b1224;color:#fff;margin-top:4px}
button{width:100%;margin-top:12px;padding:11px;border:none;border-radius:12px;background:linear-gradient(135deg,#8b5cf6,#06b6d4);color:#fff;font-weight:700;cursor:pointer}
.net{display:flex;justify-content:space-between;padding:9px 11px;border-radius:10px;background:#0f172a;margin-top:6px;cursor:pointer;border:1px solid #1e293b}
.net:hover{border-color:#06b6d4}
</style></head><body>
<div class="card">
  <h2>📶 Connect ESP32-CAM to Any Wi-Fi</h2>
  <p style="font-size:12px;color:#94a3b8;margin:0 0 10px">Tap a detected network below or type any SSID &amp; your Cloud Hub URL.</p>
  <button type="button" onclick="scanNets()" style="margin-top:0;background:#1e293b">🔍 Scan Nearby Wi-Fi Networks</button>
  <div id="nets"></div>
  <label>Wi-Fi Network Name (SSID)<input id="ssid" placeholder="Select or type Wi-Fi SSID"></label>
  <label>Wi-Fi Password (leave blank for open Wi-Fi)<input id="pass" type="password" placeholder="Wi-Fi password"></label>
  <label>Online Cloud Hub URL (Vercel)<input id="hub" value="https://iotmicrohub.vercel.app"></label>
  <label>Device ID<input id="dev" value="lab4-node-01"></label>
  <button type="button" onclick="saveWifi()">💾 Save &amp; Connect</button>
  <div id="msg" style="margin-top:10px;font-size:12px;color:#34d399"></div>
</div>
<script>
async function scanNets(){
  document.getElementById('nets').innerHTML='<p style="font-size:12px;color:#94a3b8">Scanning...</p>';
  const r=await fetch('/api/scan'); const list=await r.json();
  document.getElementById('nets').innerHTML=list.map(n=>'<div class="net" onclick="document.getElementById(\'ssid\').value=\''+n.ssid.replace(/'/g,"\\'")+'\'"><span>'+n.ssid+'</span><span>'+n.rssi+' dBm</span></div>').join('');
}
async function saveWifi(){
  const q=new URLSearchParams({ssid:ssid.value,pass:pass.value,hub:hub.value,dev:dev.value});
  document.getElementById('msg').textContent='Saving to flash & rebooting...';
  await fetch('/api/wifi?'+q.toString());
  document.getElementById('msg').textContent='Saved! ESP32-CAM is connecting to '+ssid.value+'...';
}
scanNets();
</script></body></html>)rawliteral";

static String urlDecode(String s) {
  s.replace("+", " ");
  String out = "";
  for (unsigned int i = 0; i < s.length(); i++) {
    if (s[i] == '%' && i + 2 < s.length()) {
      char hi = s[i + 1], lo = s[i + 2];
      auto hex = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return 0;
      };
      out += (char)((hex(hi) << 4) | hex(lo));
      i += 2;
    } else {
      out += s[i];
    }
  }
  return out;
}

static esp_err_t wifiSetupPageHandler(httpd_req_t *req) {
  httpd_resp_set_type(req, "text/html");
  httpd_resp_set_hdr(req, "Connection", "close");
  return httpd_resp_send(req, WIFI_SETUP_HTML, strlen(WIFI_SETUP_HTML));
}

static esp_err_t wifiScanHandler(httpd_req_t *req) {
  int n = WiFi.scanNetworks();
  String out = "[";
  for (int i = 0; i < n && i < 12; i++) {
    if (i > 0) out += ",";
    String s = WiFi.SSID(i);
    s.replace("\"", "");
    out += "{\"ssid\":\"" + s + "\",\"rssi\":" + String(WiFi.RSSI(i)) + "}";
  }
  out += "]";
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Connection", "close");
  return httpd_resp_send(req, out.c_str(), out.length());
}

static esp_err_t wifiSaveHandler(httpd_req_t *req) {
  char query[256] = {0}, val[96] = {0};
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    if (httpd_query_key_value(query, "ssid", val, sizeof(val)) == ESP_OK) cfgSsid = urlDecode(String(val));
    if (httpd_query_key_value(query, "pass", val, sizeof(val)) == ESP_OK) cfgPass = urlDecode(String(val));
    if (httpd_query_key_value(query, "hub",  val, sizeof(val)) == ESP_OK) { String h = urlDecode(String(val)); if (h.length() > 6) cfgHubUrl = h; }
    if (httpd_query_key_value(query, "dev",  val, sizeof(val)) == ESP_OK) { String d = urlDecode(String(val)); if (d.length() > 1) cfgDeviceId = d; }
  }
  prefs.begin("hubcfg", false);
  prefs.putString("ssid", cfgSsid);
  prefs.putString("pass", cfgPass);
  prefs.putString("hub",  cfgHubUrl);
  prefs.putString("dev",  cfgDeviceId);
  prefs.end();

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_set_hdr(req, "Connection", "close");
  httpd_resp_send(req, "{\"ok\":true,\"rebooting\":true}", 28);
  delay(600);
  ESP.restart();
  return ESP_OK;
}

void startWebServers() {
  httpd_config_t cfg = HTTPD_DEFAULT_CONFIG();
  cfg.server_port      = 80;
  cfg.lru_purge_enable = true;
  cfg.max_uri_handlers = 14;
  cfg.recv_wait_timeout = 5;
  cfg.send_wait_timeout = 5;
  if (httpd_start(&uiServer, &cfg) == ESP_OK) {
    httpd_uri_t u1  = { "/",              HTTP_GET, indexHandler,         NULL };
    httpd_uri_t u2  = { "/api/telemetry", HTTP_GET, telemetryHandler,     NULL };
    httpd_uri_t u3  = { "/api/cmd",       HTTP_GET, cmdHandler,           NULL };
    httpd_uri_t u4  = { "/api/save",      HTTP_GET, saveHandler,          NULL };
    httpd_uri_t u5  = { "/api/photos",    HTTP_GET, photosListHandler,    NULL };
    httpd_uri_t u6  = { "/photo",         HTTP_GET, photoFileHandler,     NULL };
    httpd_uri_t u7  = { "/capture",       HTTP_GET, captureHandler,       NULL };
    httpd_uri_t u8  = { "/wifi",          HTTP_GET, wifiSetupPageHandler, NULL };
    httpd_uri_t u9  = { "/api/scan",      HTTP_GET, wifiScanHandler,      NULL };
    httpd_uri_t u10 = { "/api/wifi",      HTTP_GET, wifiSaveHandler,      NULL };
    httpd_register_uri_handler(uiServer, &u1);
    httpd_register_uri_handler(uiServer, &u2);
    httpd_register_uri_handler(uiServer, &u3);
    httpd_register_uri_handler(uiServer, &u4);
    httpd_register_uri_handler(uiServer, &u5);
    httpd_register_uri_handler(uiServer, &u6);
    httpd_register_uri_handler(uiServer, &u7);
    httpd_register_uri_handler(uiServer, &u8);
    httpd_register_uri_handler(uiServer, &u9);
    httpd_register_uri_handler(uiServer, &u10);
  }

  httpd_config_t scfg = HTTPD_DEFAULT_CONFIG();
  scfg.server_port      = 81;
  scfg.ctrl_port        = 32769;
  scfg.lru_purge_enable = true;
  if (httpd_start(&streamServer, &scfg) == ESP_OK) {
    httpd_uri_t uStream = { "/stream", HTTP_GET, streamHandler, NULL };
    httpd_register_uri_handler(streamServer, &uStream);
  }
}

void uploadToThingSpeak() {
  if (apMode || WiFi.status() != WL_CONNECTED) return;
  String url = "http://api.thingspeak.com/update?api_key=" + String(THINGSPEAK_WRITE_KEY)
             + "&field1=" + String(temperature, 2) + "&field2=" + String(humidity, 2)
             + "&field3=" + String(distance, 1)    + "&field4=" + String((motion || radar) ? 1 : 0)
             + "&field5=" + String(current, 3)     + "&field6=" + String(voltage, 2)
             + "&field7=" + String(power, 2)       + "&field8=" + String(gasLevel);
  WiFiClient c; HTTPClient h; h.setTimeout(2000);
  if (h.begin(c, url)) { h.GET(); h.end(); }
}

void telegramGetUpdates() {
  if (apMode || WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client; client.setInsecure(); client.setTimeout(2);
  HTTPClient https; https.setTimeout(2000);
  String url = "https://api.telegram.org/bot" + String(BOT_TOKEN) + "/getUpdates?offset=" + String(telegramOffset) + "&limit=3&timeout=0";
  if (!https.begin(client, url)) return;
  if (https.GET() != 200) { https.end(); return; }
  String resp = https.getString(); https.end();

  JsonDocument doc;
  if (deserializeJson(doc, resp)) return;
  for (JsonObject upd : doc["result"].as<JsonArray>()) {
    telegramOffset = upd["update_id"].as<long>() + 1;
    if (upd.containsKey("message")) {
      telegramChatID = String(upd["message"]["chat"]["id"].as<int64_t>());
      String txt = upd["message"]["text"] | ""; txt.toLowerCase(); txt.trim();
      if (txt.startsWith("/photo")) captureSecurityPhoto();
      else if (txt.startsWith("/status")) {
        String m = "Temp: " + String(temperature, 1) + "C | Hum: " + String(humidity, 1) + "%\\n";
        m += "Door: " + String(door ? "OPEN" : "CLOSED") + " | Motion: " + String((motion || radar) ? "YES" : "NO") + "\\n";
        m += "Gas: " + String(gasLevel ? "ALERT" : "OK") + " | UPS: " + String(battPercent) + "%\\n";
        m += "Power: " + String(power, 1) + "W | Voltage: " + String(voltage, 0) + "V";
        sendTelegramMessage(telegramChatID, m);
      }
      else if (txt.startsWith("/light_on"))   Serial.println("CMD,LIGHT_ON");
      else if (txt.startsWith("/light_off"))  Serial.println("CMD,LIGHT_OFF");
      else if (txt.startsWith("/light_auto")) Serial.println("CMD,LIGHT_AUTO");
      else if (txt.startsWith("/fan_on"))     Serial.println("CMD,FAN_ON");
      else if (txt.startsWith("/fan_off"))    Serial.println("CMD,FAN_OFF");
      else if (txt.startsWith("/fan_auto"))   Serial.println("CMD,FAN_AUTO");
      else if (txt.startsWith("/alarm_off"))  Serial.println("CMD,BUZZER_OFF");
      else if (txt.startsWith("/alarm_on"))   Serial.println("CMD,BUZZER_ON");
      else if (txt.startsWith("/auto"))       Serial.println("CMD,AUTO");
    }
  }
}

void processSparkLine(String line) {
  line.trim();
  if (line.length() == 0) return;
  line.replace("\"", "'");

  if (line.startsWith("ACK:") || line.startsWith("SPARK READY")) {
    lastAck = line; lastSparkPacket = millis();
    return;
  }
  if (line == "SECURITY,MOTION" || line == "SECURITY,DOOR" || line == "SECURITY,GAS") {
    activeAlert = line.substring(9);
    if (systemArmed && !intrusionActive) {
      intrusionActive = true;
      pendingAiAlert  = true;
    }
    return;
  }
  if (line == "SECURITY,CLEAR") { intrusionActive = false; activeAlert = "NONE"; return; }

  if (line.startsWith("TEMP,")) {
    String data = line.substring(5);
    float v[16] = {0}; int idx = 0;
    while (data.length() > 0 && idx < 16) {
      int c = data.indexOf(',');
      if (c == -1) { v[idx] = data.toFloat(); data = ""; }
      else         { v[idx] = data.substring(0, c).toFloat(); data = data.substring(c + 1); }
      idx++;
    }
    if (idx >= 10) {
      temperature = v[0]; humidity = v[1]; distance = v[2]; motion = (int)v[3];
      voltage     = v[4]; current  = v[5]; power    = v[6]; energy = v[7];
      gasLevel    = (int)v[8]; door = (int)v[9];
      if (idx >= 16) {
        radar       = (int)v[10]; battVoltage = v[11]; battPercent = (int)v[12];
        fanState    = (int)v[13]; lightPct    = (int)v[14]; buzzerMuted = (int)v[15];
      }
      lastSparkPacket = millis();
      sparkRxPackets++;
    }
  }
}

void readSparkSerial() {
  static String buf = "";
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') { processSparkLine(buf); buf = ""; }
    else if (c != '\r') { buf += c; if (buf.length() > 256) buf = ""; }
  }
}

// ============================================================================
// TRIPLE-REDUNDANCY CLOUD ENGINE
// Path 1: Vercel HTTPS (/api/telemetry, /api/command, /api/camera)
// Path 2: Lightweight Raw MQTT 3.1.1 Publish (broker.emqx.io:1883, zero extra libs)
// Path 3: ThingSpeak + Telegram + Local HTTP/MJPEG (Cloudflare Tunnel compatible)
// ============================================================================
String buildTelemetryJson() {
  unsigned long age = (lastSparkPacket > 0) ? (millis() - lastSparkPacket) / 1000UL : 999;
  bool sparkOnline  = (lastSparkPacket > 0 && age < 6);
  char json[420];
  snprintf(json, sizeof(json),
    "{\"temp\":%.2f,\"hum\":%.2f,\"dist\":%.1f,\"motion\":%d,\"radar\":%d,"
    "\"voltage\":%.2f,\"current\":%.3f,\"power\":%.2f,\"energy\":%.4f,"
    "\"gas\":%d,\"door\":%d,\"battV\":%.2f,\"battPct\":%d,"
    "\"fan\":%d,\"lightPct\":%d,\"sparkOnline\":%s,\"pkts\":%lu,\"cam\":%s,\"sd\":%s}",
    temperature, humidity, distance, motion, radar,
    voltage, current, power, energy,
    gasLevel, door, battVoltage, battPercent,
    fanState, lightPct, sparkOnline ? "true" : "false", sparkRxPackets,
    camReady ? "true" : "false", sdReady ? "true" : "false");
  return String(json);
}

void pushCloudTelemetryAndPollCmd() {
  if (WiFi.status() != WL_CONNECTED || cfgHubUrl.length() < 8) return;
  WiFiClientSecure client; client.setInsecure(); client.setTimeout(3);
  HTTPClient https; https.setTimeout(2500);

  // 1A. POST live Spark Core JSON to /api/telemetry
  String telUrl = cfgHubUrl + "/api/telemetry?device=" + cfgDeviceId;
  if (https.begin(client, telUrl)) {
    https.addHeader("Content-Type", "application/json");
    https.POST(buildTelemetryJson());
    https.end();
  }

  // 1B. GET pending remote actuator commands from /api/command
  String cmdUrl = cfgHubUrl + "/api/command?device=" + cfgDeviceId;
  if (https.begin(client, cmdUrl)) {
    if (https.GET() == 200) {
      String body = https.getString();
      JsonDocument doc;
      if (!deserializeJson(doc, body) && doc["commands"].is<JsonArray>()) {
        for (JsonObject c : doc["commands"].as<JsonArray>()) {
          String name = c["command"] | "";
          bool val = c["value"] | false;
          if (name == "exhaustFan")  Serial.println(val ? "CMD,FAN_ON" : "CMD,FAN_OFF");
          else if (name == "floodlights") Serial.println(val ? "CMD,LIGHT_ON" : "CMD,LIGHT_OFF");
          else if (name == "alarmSiren")  Serial.println(val ? "CMD,TEST_BEEP" : "CMD,BUZZER_OFF");
          else if (name == "nightGuard")  { systemArmed = val; Serial.println(val ? "CMD,BUZZER_ON" : "CMD,BUZZER_OFF"); }
          else if (name == "flash")       { flashOn = val; digitalWrite(FLASH_LED_PIN, val ? HIGH : LOW); }
        }
      }
    }
    https.end();
  }
}

void pushCloudCameraFrame() {
  if (!camReady || WiFi.status() != WL_CONNECTED || cfgHubUrl.length() < 8) return;
  if (xSemaphoreTake(camMutex, pdMS_TO_TICKS(800)) != pdTRUE) return;
  camera_fb_t* fb = esp_camera_fb_get();
  if (fb) {
    WiFiClientSecure client; client.setInsecure(); client.setTimeout(3);
    HTTPClient https; https.setTimeout(3000);
    String url = cfgHubUrl + "/api/camera?device=" + cfgDeviceId;
    if (https.begin(client, url)) {
      https.addHeader("Content-Type", "image/jpeg");
      https.POST(fb->buf, fb->len);
      https.end();
    }
    esp_camera_fb_return(fb);
  }
  xSemaphoreGive(camMutex);
}

void publishMqttBackup() {
  if (WiFi.status() != WL_CONNECTED || cfgMqttHost.length() < 4) return;
  WiFiClient tcp;
  tcp.setTimeout(1500);
  if (!tcp.connect(cfgMqttHost.c_str(), 1883)) return;

  // Minimal MQTT 3.1.1 CONNECT packet
  String cid = "esp32_" + cfgDeviceId;
  uint8_t connPkt[64]; int idx = 0;
  int rem = 10 + 2 + cid.length();
  connPkt[idx++] = 0x10; connPkt[idx++] = (uint8_t)rem;
  connPkt[idx++] = 0x00; connPkt[idx++] = 0x04;
  connPkt[idx++] = 'M'; connPkt[idx++] = 'Q'; connPkt[idx++] = 'T'; connPkt[idx++] = 'T';
  connPkt[idx++] = 0x04; connPkt[idx++] = 0x02; connPkt[idx++] = 0x00; connPkt[idx++] = 0x1E;
  connPkt[idx++] = 0x00; connPkt[idx++] = (uint8_t)cid.length();
  memcpy(connPkt + idx, cid.c_str(), cid.length()); idx += cid.length();
  tcp.write(connPkt, idx);
  delay(80);

  // MQTT PUBLISH QoS 0
  String payload = buildTelemetryJson();
  int tLen = cfgMqttTopic.length(), pLen = payload.length();
  int pubRem = 2 + tLen + pLen;
  uint8_t hdr[6]; int hIdx = 0;
  hdr[hIdx++] = 0x30;
  do {
    uint8_t enc = pubRem % 128; pubRem /= 128;
    if (pubRem > 0) enc |= 128;
    hdr[hIdx++] = enc;
  } while (pubRem > 0);
  tcp.write(hdr, hIdx);
  uint8_t tl[2] = { (uint8_t)(tLen >> 8), (uint8_t)(tLen & 0xFF) };
  tcp.write(tl, 2);
  tcp.write((const uint8_t*)cfgMqttTopic.c_str(), tLen);
  tcp.write((const uint8_t*)payload.c_str(), pLen);
  tcp.flush();
  delay(40);
  tcp.stop();
}

void connectWiFi() {
  prefs.begin("hubcfg", true);
  cfgSsid     = prefs.getString("ssid", "");
  cfgPass     = prefs.getString("pass", "");
  cfgHubUrl   = prefs.getString("hub",  cfgHubUrl);
  cfgDeviceId = prefs.getString("dev",  cfgDeviceId);
  prefs.end();

  // Always start Open AP "PremiseHub-Setup" alongside STA so you can reconfigure anytime!
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID); // Open Wi-Fi (no password) at 192.168.4.1/wifi

  if (cfgSsid.length() > 0) {
    WiFi.begin(cfgSsid.c_str(), cfgPass.c_str());
    int tries = 0;
    while (WiFi.status() != WL_CONNECTED && tries < 22) { delay(500); tries++; }
  }

  if (WiFi.status() == WL_CONNECTED) {
    apMode = false;
    Serial.print("WIFI OK - LAN UI: http://"); Serial.println(WiFi.localIP());
    Serial.print("WIFI SETUP PORTAL: http://"); Serial.print(WiFi.localIP()); Serial.println("/wifi");
  } else {
    apMode = true;
    Serial.println("OPEN SETUP AP READY: Connect Wi-Fi to 'PremiseHub-Setup' -> http://192.168.4.1/wifi");
  }
}

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
  Serial.setRxBufferSize(2048);
  Serial.begin(115200);
  delay(600);

  pinMode(FLASH_LED_PIN, OUTPUT);
  digitalWrite(FLASH_LED_PIN, LOW);

  camMutex = xSemaphoreCreateMutex();
  initializeCamera();
  initializeSD();
  connectWiFi();
  startWebServers();

  ArduinoOTA.setHostname("esp32cam-hub");
  ArduinoOTA.begin();
  Serial.println("CMD,PING");
}

void loop() {
  ArduinoOTA.handle();
  readSparkSerial();

  if (pendingAiAlert) {
    pendingAiAlert = false;
    captureSecurityPhoto();
    pushCloudCameraFrame();
    sendTelegramMessage(telegramChatID, "ALERT: " + activeAlert + " DETECTED!");
  }

  // Auto-ping Spark Core on startup until first packet arrives
  if (sparkRxPackets == 0 && millis() - lastAutoPing > 4000) {
    lastAutoPing = millis();
    Serial.println("CMD,PING");
  }

  if (cfgSsid.length() > 0 && WiFi.status() != WL_CONNECTED && millis() - lastWiFiCheck > 15000) {
    lastWiFiCheck = millis(); WiFi.reconnect();
  }

  if (WiFi.status() == WL_CONNECTED) {
    // Path 1: Vercel HTTPS Telemetry + Remote Commands (every 3.5s)
    if (millis() - lastCloudPush > 3500) {
      lastCloudPush = millis();
      pushCloudTelemetryAndPollCmd();
    }
    // Path 1B: Vercel HTTPS Live Camera JPEG Frame (every 6s)
    if (millis() - lastCamCloudPush > 6000) {
      lastCamCloudPush = millis();
      pushCloudCameraFrame();
    }
    // Path 2: MQTT Cloud Backup Publish (every 7s)
    if (millis() - lastMqttPush > 7000) {
      lastMqttPush = millis();
      publishMqttBackup();
    }
    // Path 3: Telegram + ThingSpeak Backup
    if (millis() - lastTelegramCheck > 12000) {
      lastTelegramCheck = millis(); telegramGetUpdates();
    }
    if (millis() - lastThingSpeakUpload > 25000) {
      lastThingSpeakUpload = millis(); uploadToThingSpeak();
    }
  }
}
