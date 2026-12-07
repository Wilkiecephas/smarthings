/**
 * Vercel Serverless Function — Remote Actuator Command Queue (v2)
 * POST /api/command?device=<id>  — dashboard queues a command ({ command, value })
 * GET  /api/command?device=<id>  — microcontroller polls & drains pending commands
 */

const commandQueue = globalThis.__pthCommandQueue || (globalThis.__pthCommandQueue = new Map());

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const deviceId = req.query?.device || req.body?.device;

  if (req.method === 'POST') {
    const body = req.body || {};
    if (!deviceId || !body.command) {
      return res.status(400).json({ error: 'Missing device or command' });
    }
    const queue = commandQueue.get(deviceId) || [];
    const cmd = {
      id: Date.now().toString(36),
      command: body.command,
      value: body.value ?? null,
      ts: Date.now()
    };
    queue.push(cmd);
    if (queue.length > 25) queue.shift();
    commandQueue.set(deviceId, queue);
    return res.status(200).json({ success: true, queued: cmd });
  }

  if (req.method === 'GET') {
    if (!deviceId) {
      return res.status(400).json({ error: 'Missing query param: device' });
    }
    const queue = commandQueue.get(deviceId) || [];
    if (req.query?.drain !== '0') {
      commandQueue.set(deviceId, []);
    }
    return res.status(200).json({ device: deviceId, commands: queue, ts: Date.now() });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
