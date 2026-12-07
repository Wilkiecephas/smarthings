/**
 * Vercel Serverless Function — Registered Devices List (v2 ESM)
 */

const deviceStore = globalThis.__pthDeviceStore || (globalThis.__pthDeviceStore = new Map());

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const payload = req.body || {};
    const id = payload.id || `dev_${Date.now().toString(36)}`;
    const record = { id, ...payload, registeredAt: Date.now(), lastSeen: Date.now() };
    deviceStore.set(id, record);
    return res.status(200).json({ success: true, device: record });
  }

  if (req.method === 'GET') {
    return res.status(200).json({ devices: [...deviceStore.values()], ts: Date.now() });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
