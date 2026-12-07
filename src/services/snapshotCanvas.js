/**
 * Canvas Evidence Snapshot Renderer
 * Generates crisp, timestamped telemetry HUD snapshots (data URLs)
 * so the Evidence Gallery works offline & online with zero broken images.
 */

export function captureHudSnapshot(telemetry, facilityName, label = 'Live Telemetry Capture') {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');

  // Deep atmospheric background
  const grad = ctx.createLinearGradient(0, 0, 640, 360);
  grad.addColorStop(0, '#070d1f');
  grad.addColorStop(0.55, '#0f1b38');
  grad.addColorStop(1, '#091124');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 360);

  // Subtle radar grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 640; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 360); ctx.stroke();
  }
  for (let y = 0; y < 360; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke();
  }

  // Radar rings
  ctx.strokeStyle = telemetry.pir ? 'rgba(244, 63, 94, 0.45)' : 'rgba(139, 92, 246, 0.35)';
  ctx.lineWidth = 2;
  [55, 105, 155].forEach((r) => {
    ctx.beginPath();
    ctx.arc(320, 190, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Target blip if motion or close distance
  if (telemetry.pir || telemetry.radar || telemetry.distance < 25) {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.beginPath();
    ctx.arc(365, 165, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.6)';
    ctx.strokeRect(325, 125, 80, 80);
    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('SUBJECT DETECTED', 318, 118);
  } else {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.beginPath();
    ctx.arc(320, 190, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top HUD bar
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(0, 0, 640, 42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`CAM-01 • ${facilityName}`, 16, 26);

  ctx.fillStyle = telemetry.pir ? '#fb7185' : '#34d399';
  ctx.font = 'bold 12px monospace';
  const statusStr = telemetry.pir ? '● ALERT / MOTION' : '● LIVE / NOMINAL';
  ctx.fillText(statusStr, 485, 25);

  // Bottom HUD telemetry strip
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.fillRect(0, 306, 640, 54);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '12px monospace';
  const ts = new Date().toLocaleString();
  ctx.fillText(
    `TEMP ${telemetry.temp.toFixed(1)}°C | HUM ${telemetry.hum.toFixed(0)}% | GAS ${Math.round(telemetry.gas)}ppm | AC ${telemetry.voltage.toFixed(1)}V | DIST ${Math.round(telemetry.distance)}cm`,
    16, 328
  );
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`${label} • ${ts}`, 16, 348);

  return canvas.toDataURL('image/png');
}
