import { defineConfig } from 'vite';
import { exec } from 'node:child_process';
import path from 'node:path';

/**
 * Local Dev Online Telemetry Relay Plugin
 * Mirrors the Vercel serverless functions (/api/telemetry, /api/register, /api/command, /api/devices)
 * during `npm run dev` so local testing and hardware HTTP posts work identically to Vercel!
 */
function localTelemetryApiPlugin() {
  const telemetryStore = new Map();
  const historyStore = new Map();
  const deviceStore = new Map();
  const commandQueue = new Map();
  const cameraStore = new Map();

  function readRawBuffer(req) {
    return new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  function readJsonBody(req) {
    return new Promise((resolve) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        try { resolve(body ? JSON.parse(body) : {}); } catch { resolve({}); }
      });
    });
  }

  function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.end(JSON.stringify(data));
  }

  return {
    name: 'local-telemetry-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next();

        if (req.method === 'OPTIONS') {
          return sendJson(res, 200, { ok: true });
        }

        const url = new URL(req.url, 'http://localhost');
        const pathname = url.pathname;
        const deviceId = url.searchParams.get('device');

        if (pathname === '/api/telemetry') {
          if (req.method === 'POST') {
            if (!deviceId) return sendJson(res, 400, { error: 'Missing query param: device' });
            const payload = await readJsonBody(req);
            const entry = { device: deviceId, payload, ts: Date.now() };
            telemetryStore.set(deviceId, entry);
            const hist = historyStore.get(deviceId) || [];
            hist.push(entry);
            if (hist.length > 60) hist.shift();
            historyStore.set(deviceId, hist);
            return sendJson(res, 200, { success: true, device: deviceId, ts: entry.ts });
          }
          if (req.method === 'GET') {
            if (!deviceId) {
              return sendJson(res, 200, {
                telemetry: Object.fromEntries(telemetryStore.entries()),
                ts: Date.now()
              });
            }
            const entry = telemetryStore.get(deviceId);
            if (!entry) return sendJson(res, 404, { error: 'No telemetry for device', device: deviceId });
            const includeHistory = url.searchParams.get('history') === '1';
            return sendJson(res, 200, includeHistory ? { ...entry, history: historyStore.get(deviceId) || [] } : entry);
          }
        }

        if (pathname === '/api/register') {
          if (req.method === 'POST') {
            const payload = await readJsonBody(req);
            if (!payload || !payload.id) return sendJson(res, 400, { error: 'Missing required field: id' });
            const record = { ...payload, registeredAt: Date.now(), lastSeen: Date.now() };
            deviceStore.set(payload.id, record);
            return sendJson(res, 200, { success: true, id: payload.id, device: record });
          }
          if (req.method === 'GET') {
            const since = parseInt(url.searchParams.get('since') || '0', 10);
            const devices = [...deviceStore.values()].filter((d) => d.registeredAt >= since);
            return sendJson(res, 200, { devices, ts: Date.now() });
          }
        }

        if (pathname === '/api/command') {
          if (req.method === 'POST') {
            const body = await readJsonBody(req);
            const target = deviceId || body.device;
            if (!target || !body.command) {
              return sendJson(res, 400, { error: 'Missing device or command' });
            }
            const queue = commandQueue.get(target) || [];
            const cmd = { id: Date.now().toString(36), command: body.command, value: body.value ?? null, ts: Date.now() };
            queue.push(cmd);
            if (queue.length > 25) queue.shift();
            commandQueue.set(target, queue);
            return sendJson(res, 200, { success: true, queued: cmd });
          }
          if (req.method === 'GET') {
            if (!deviceId) return sendJson(res, 400, { error: 'Missing query param: device' });
            const queue = commandQueue.get(deviceId) || [];
            if (url.searchParams.get('drain') !== '0') {
              commandQueue.set(deviceId, []);
            }
            return sendJson(res, 200, { device: deviceId, commands: queue, ts: Date.now() });
          }
        }

        if (pathname === '/api/camera') {
          const target = deviceId || 'lab4-node-01';
          if (req.method === 'POST') {
            const buf = await readRawBuffer(req);
            if (!buf || buf.length < 32) return sendJson(res, 400, { error: 'Empty JPEG frame' });
            cameraStore.set(target, { buf, ts: Date.now() });
            return sendJson(res, 200, { success: true, device: target, bytes: buf.length, ts: Date.now() });
          }
          if (req.method === 'GET') {
            const entry = cameraStore.get(target);
            if (!entry) return sendJson(res, 404, { error: 'No camera frame yet', device: target });
            res.statusCode = 200;
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Access-Control-Allow-Origin', '*');
            return res.end(entry.buf);
          }
        }

        if (pathname === '/api/ports' && req.method === 'GET') {
          exec('powershell -NoProfile -Command "Get-CimInstance Win32_SerialPort | Select-Object DeviceID, Name | ConvertTo-Json -Compress"', { timeout: 5000 }, (err, stdout) => {
            if (err) return sendJson(res, 200, { ports: [], error: err.message });
            try {
              const parsed = stdout.trim() ? JSON.parse(stdout.trim()) : [];
              const ports = Array.isArray(parsed) ? parsed : [parsed];
              return sendJson(res, 200, { ports });
            } catch {
              return sendJson(res, 200, { ports: [] });
            }
          });
          return;
        }

        if (pathname === '/api/flash-board' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const board = String(body.board || 'uno_12in1');
          const port = String(body.port || 'COM4').replace(/[^A-Za-z0-9_/-]/g, '');
          const rootDir = path.resolve(process.cwd(), '..');
          const arduinoCli = '"C:\\Program Files\\Arduino IDE\\resources\\app\\lib\\backend\\resources\\arduino-cli.exe"';
          let cmd = '';

          if (board === 'uno_12in1') {
            const sketch = path.join(rootDir, 'firmware', 'arduino_uno_universal_12in1');
            cmd = `${arduinoCli} compile --fqbn arduino:avr:uno --upload -p ${port} "${sketch}"`;
          } else if (board === 'esp32cam') {
            const buildDir = path.join(rootDir, 'firmware', 'esp32_cam_master', 'build');
            cmd = `powershell -NoProfile -Command "& \\"$env:LOCALAPPDATA\\Arduino15\\packages\\esp32\\tools\\esptool_py\\5.3.1\\esptool.exe\\" --chip esp32 --port ${port} --baud 115200 --no-stub write-flash --flash-mode dio --flash-freq 40m --flash-size detect 0x1000 \\"${path.join(buildDir, 'esp32_cam_master.ino.bootloader.bin')}\\" 0x8000 \\"${path.join(buildDir, 'esp32_cam_master.ino.partitions.bin')}\\" 0x10000 \\"${path.join(buildDir, 'esp32_cam_master.ino.bin')}\\""`;
          } else if (board === 'spark') {
            const bin = path.join(rootDir, 'firmware', 'spark_core_sensors', 'spark_core_sensors.bin');
            cmd = `"c:\\Users\\wilk\\Documents\\stm32\\dfu-util\\dfu-util.exe" -d 1d50:607f -a 0 -s 0x08005000:leave -D "${bin}"`;
          } else {
            return sendJson(res, 400, { ok: false, error: 'Unsupported board target' });
          }

          exec(cmd, { timeout: 180000 }, (err, stdout, stderr) => {
            return sendJson(res, err ? 500 : 200, {
              ok: !err,
              board,
              port,
              output: `${stdout || ''}\n${stderr || ''}`.trim().slice(-2000)
            });
          });
          return;
        }

        if (pathname === '/api/devices') {
          if (req.method === 'GET') {
            return sendJson(res, 200, { devices: [...deviceStore.values()], ts: Date.now() });
          }
          if (req.method === 'POST') {
            const payload = await readJsonBody(req);
            const id = payload.id || `dev_${Date.now().toString(36)}`;
            const record = { id, ...payload, registeredAt: Date.now(), lastSeen: Date.now() };
            deviceStore.set(id, record);
            return sendJson(res, 200, { success: true, device: record });
          }
        }

        return next();
      });
    }
  };
}

export default defineConfig({
  plugins: [localTelemetryApiPlugin()],
  server: {
    port: 3001,
    open: false
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
