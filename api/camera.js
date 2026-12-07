/**
 * Vercel Serverless Function — Live ESP32-CAM JPEG Frame Relay
 * POST /api/camera?device=<id>  — ESP32-CAM posts raw image/jpeg (or base64 JSON)
 * GET  /api/camera?device=<id>  — dashboard renders live <img src="/api/camera?device=...">
 */

const cameraStore = globalThis.__pthCameraStore || (globalThis.__pthCameraStore = new Map());

export const config = {
  api: {
    bodyParser: false
  }
};

function readRawBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const deviceId = req.query?.device || 'lab4-node-01';

  if (req.method === 'POST') {
    try {
      const buf = await readRawBuffer(req);
      if (!buf || buf.length < 32) {
        return res.status(400).json({ error: 'Empty JPEG frame' });
      }
      cameraStore.set(deviceId, { buf, ts: Date.now() });
      return res.status(200).json({ success: true, device: deviceId, bytes: buf.length, ts: Date.now() });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === 'GET') {
    const entry = cameraStore.get(deviceId);
    if (!entry) {
      return res.status(404).json({ error: 'No live camera frame uploaded yet', device: deviceId });
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Frame-Timestamp', String(entry.ts));
    return res.status(200).send(entry.buf);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
