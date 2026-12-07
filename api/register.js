/**
 * Vercel Serverless Function — Device Self-Registration (v2)
 * POST /api/register          — IoT devices auto-register
 * GET  /api/register?since=ts — dashboard polls for newly registered devices
 */

const deviceStore = globalThis.__pthDeviceStore || (globalThis.__pthDeviceStore = new Map());

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const payload = req.body;
    if (!payload || !payload.id) {
      return res.status(400).json({ error: 'Missing required field: id' });
    }
    const record = {
      ...payload,
      registeredAt: deviceStore.get(payload.id)?.registeredAt || Date.now(),
      lastSeen: Date.now()
    };
    deviceStore.set(payload.id, record);
    return res.status(200).json({ success: true, id: payload.id, device: record });
  }

  if (req.method === 'GET') {
    const since = parseInt(req.query?.since || '0', 10);
    const devices = [...deviceStore.values()].filter((d) => d.registeredAt >= since);
    return res.status(200).json({ devices, ts: Date.now() });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
