/**
 * Vercel Serverless Function — Device Telemetry Relay (v2)
 * POST /api/telemetry?device=<id>          — device or hub posts sensor JSON
 * GET  /api/telemetry?device=<id>&history=1 — dashboard polls latest reading + rolling history
 */

const telemetryStore = globalThis.__pthTelemetryStore || (globalThis.__pthTelemetryStore = new Map());
const historyStore = globalThis.__pthHistoryStore || (globalThis.__pthHistoryStore = new Map());

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const deviceId = req.query?.device;

  if (req.method === 'POST') {
    if (!deviceId) {
      return res.status(400).json({ error: 'Missing query param: device' });
    }
    const entry = {
      device: deviceId,
      payload: req.body || {},
      ts: Date.now()
    };
    telemetryStore.set(deviceId, entry);
    const hist = historyStore.get(deviceId) || [];
    hist.push(entry);
    if (hist.length > 60) hist.shift();
    historyStore.set(deviceId, hist);

    return res.status(200).json({ success: true, device: deviceId, ts: entry.ts });
  }

  if (req.method === 'GET') {
    if (!deviceId) {
      return res.status(200).json({
        telemetry: Object.fromEntries(telemetryStore.entries()),
        ts: Date.now()
      });
    }
    const entry = telemetryStore.get(deviceId);
    if (!entry) {
      return res.status(404).json({ error: 'No telemetry for device', device: deviceId });
    }
    if (req.query?.history === '1') {
      return res.status(200).json({ ...entry, history: historyStore.get(deviceId) || [] });
    }
    return res.status(200).json(entry);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
