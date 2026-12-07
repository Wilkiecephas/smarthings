/**
 * Live Camera AI Vision Overlay Engine — Sanctuary OS v2.5
 * Runs directly on top of the live ESP32-CAM MJPEG stream (or Cloud JPEG):
 *  1. Real-time pixel-diff Auto-Motion detection & bounding boxes (100% offline)
 *  2. Real-time TensorFlow.js COCO-SSD Neural Object Detection (Human / Animal / Bird / Vehicle)
 *  3. Live Timestamp & Telemetry HUD overlay
 *  4. Auto-Snap real camera frames (with boxes) directly to the Evidence Gallery
 */

import { store } from './stateStore.js';
import { aiExpert } from './aiExpertEngine.js';

class LiveVisionOverlay {
  constructor() {
    this.offCanvas = document.createElement('canvas');
    this.offCanvas.width = 80;
    this.offCanvas.height = 60;
    this.offCtx = this.offCanvas.getContext('2d', { willReadFrequently: true });
    this.prevFrame = null;
    this.lastObjBoxes = [];
    this.lastMotionBoxes = [];
    this.objBusy = false;
    this.lastObjRun = 0;
    this.lastAutoSnap = 0;
    this.lastRuleTrigger = 0;
    this.loopTimer = null;
  }

  start() {
    if (this.loopTimer) return;
    this.loopTimer = setInterval(() => this.tick(), 220);
  }

  captureCurrentCameraFrame(label = 'ESP32-CAM AI Capture') {
    const img = document.getElementById('camLiveImg');
    const overlay = document.getElementById('camAiCanvas');
    if (!img || !img.complete || img.naturalWidth < 32) return null;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 640;
      c.height = img.naturalHeight || 360;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (overlay) ctx.drawImage(overlay, 0, 0, c.width, c.height);

      // Stamp tiny non-blocking GPS Map + Coordinates watermark in bottom-left corner (<6% of frame)
      const gps = store.state.siteGps || { lat: 0.3476, lng: 32.6285, place: 'GPS Site' };
      const pad = 10;
      const mapW = Math.min(84, Math.round(c.width * 0.14));
      const mapH = Math.min(58, Math.round(c.height * 0.16));
      const mx = pad;
      const my = c.height - mapH - pad;

      // Translucent GPS Map tile box
      ctx.fillStyle = 'rgba(8, 22, 42, 0.78)';
      ctx.fillRect(mx, my, mapW, mapH);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx, my, mapW, mapH);
      // Mini street/lat-lng grid inside corner map
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      for (let gx = mx + 14; gx < mx + mapW; gx += 14) { ctx.beginPath(); ctx.moveTo(gx, my); ctx.lineTo(gx, my + mapH); ctx.stroke(); }
      for (let gy = my + 14; gy < my + mapH; gy += 14) { ctx.beginPath(); ctx.moveTo(mx, gy); ctx.lineTo(mx + mapW, gy); ctx.stroke(); }
      // Red GPS pin dot
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(mx + mapW / 2, my + mapH / 2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();

      // Compact GPS + Timestamp text pill right next to tiny corner map
      const tx = mx + mapW + 6;
      const textW = Math.min(230, c.width - tx - pad);
      ctx.fillStyle = 'rgba(8, 22, 42, 0.72)';
      ctx.fillRect(tx, my, textW, mapH);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(`${store.state.facilityName} · ${gps.place || 'Site'}`, tx + 6, my + 15);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '10px monospace';
      ctx.fillText(`GPS ${Number(gps.lat).toFixed(4)}, ${Number(gps.lng).toFixed(4)}`, tx + 6, my + 31);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`${new Date().toLocaleString()}`, tx + 6, my + 47);

      const src = c.toDataURL('image/jpeg', 0.88);
      const snap = { id: `snap_${Date.now().toString(36)}`, label, ts: new Date().toLocaleString(), src };
      store.state.gallery.unshift(snap);
      if (store.state.gallery.length > 24) store.state.gallery.pop();
      store.addAuditLog('CAMERA AI', `Captured real frame: ${label}`);
      return snap;
    } catch {
      return null;
    }
  }

  async tick() {
    const img = document.getElementById('camLiveImg');
    const canvas = document.getElementById('camAiCanvas');
    if (!img || !canvas) return;

    const cfg = store.state.cameraAi;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const hasRealImage = img.complete && img.naturalWidth > 32 && (store.state.connection.espCamStreamActive || store.state.connection.espCamConnected || store.state.connection.onlineRelayActive);

    // 1. Live Timestamp HUD + Continuous Neural Status
    if (cfg.timestamp) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
      ctx.fillRect(0, 0, w, 24);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10.5px monospace';
      const nowStr = new Date().toLocaleTimeString();
      const nnTag = aiExpert.cocoModel
        ? `COCO-SSD ${aiExpert.visionMetrics.lastInferenceMs}ms`
        : (aiExpert.visionMetrics.error ? 'MOTION ONLY (OFFLINE)' : (cfg.neuralObj ? 'LOADING AI...' : 'MOTION ONLY'));
      ctx.fillText(`${store.state.facilityName} · ${nowStr} · ${nnTag}`, 8, 16);
    }

    if (!hasRealImage) return;

    // Auto-keep Neural Vision active as long as the camera is ON!
    if (cfg.neuralObj && !aiExpert.config.visionEnabled) {
      aiExpert.config.visionEnabled = true;
    }

    // 2. Real-Time Pixel-Diff Auto-Motion Detection (Multi-Square Grid + Bounding Box)
    if (cfg.motionBoxes) {
      try {
        this.offCtx.drawImage(img, 0, 0, 80, 60);
        const cur = this.offCtx.getImageData(0, 0, 80, 60).data;
        if (this.prevFrame) {
          const thresh = Math.max(12, 65 - (cfg.sensitivity || 42));
          const cols = 8, rows = 6;
          const cellW = 80 / cols, cellH = 60 / rows;
          const boxes = [];
          let minX = 80, minY = 60, maxX = 0, maxY = 0, activeCells = 0;

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              let hits = 0;
              const x0 = Math.floor(c * cellW), y0 = Math.floor(r * cellH);
              for (let y = y0; y < y0 + cellH; y += 2) {
                for (let x = x0; x < x0 + cellW; x += 2) {
                  const i = (y * 80 + x) * 4;
                  const d = Math.abs(cur[i] - this.prevFrame[i]) + Math.abs(cur[i + 1] - this.prevFrame[i + 1]) + Math.abs(cur[i + 2] - this.prevFrame[i + 2]);
                  if (d > thresh * 2) hits++;
                }
              }
              if (hits >= 3) {
                activeCells++;
                boxes.push({
                  x: (c / cols) * w,
                  y: (r / rows) * h,
                  bw: w / cols,
                  bh: h / rows,
                  isCell: true
                });
                if (x0 < minX) minX = x0;
                if (y0 < minY) minY = y0;
                if (x0 + cellW > maxX) maxX = x0 + cellW;
                if (y0 + cellH > maxY) maxY = y0 + cellH;
              }
            }
          }

          if (activeCells > 0) {
            boxes.push({
              x: (minX / 80) * w,
              y: (minY / 60) * h,
              bw: Math.max(28, ((maxX - minX) / 80) * w),
              bh: Math.max(28, ((maxY - minY) / 60) * h),
              isCell: false
            });
            this.lastMotionBoxes = boxes;
            if (cfg.autoSnap && Date.now() - this.lastAutoSnap > 10000) {
              this.lastAutoSnap = Date.now();
              this.captureCurrentCameraFrame('Auto-Motion Snapshot');
            }
          } else {
            this.lastMotionBoxes = [];
          }
        }
        this.prevFrame = new Uint8ClampedArray(cur);
      } catch {
        // Cross-origin frame without CORS; skip safely
      }
    } else {
      this.lastMotionBoxes = [];
    }

    // Draw Motion Squares (individual green/cyan grid squares + outer tracking box)
    this.lastMotionBoxes.forEach((b) => {
      if (b.isCell) {
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.85)';
        ctx.fillStyle = 'rgba(0, 242, 254, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(b.x + 1, b.y + 1, b.bw - 2, b.bh - 2);
        ctx.strokeRect(b.x + 1, b.y + 1, b.bw - 2, b.bh - 2);
      } else {
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(b.x, b.y, b.bw, b.bh);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.9)';
        ctx.fillRect(b.x, Math.max(24, b.y - 16), 74, 15);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('MOTION BOX', b.x + 4, Math.max(35, b.y - 5));
      }
    });

    // 3. Neural COCO-SSD Object Detection (Human / Animal / Bird / Vehicle)
    if (cfg.neuralObj && !aiExpert.visionMetrics.error) {
      if (!aiExpert.cocoModel && !this.objBusy) {
        this.objBusy = true;
        aiExpert.loadNeuralVision().finally(() => { this.objBusy = false; });
      } else if (aiExpert.cocoModel && !this.objBusy && Date.now() - this.lastObjRun > 950) {
        this.objBusy = true;
        this.lastObjRun = Date.now();
        const t0 = performance.now();
        try {
          const preds = await aiExpert.cocoModel.detect(img);
          aiExpert.visionMetrics.lastInferenceMs = Math.round(performance.now() - t0);
          aiExpert.visionMetrics.framesAnalyzed += 1;
          const valid = preds.filter((p) => p.score >= 0.45);
          aiExpert.visionMetrics.lastTopClass = valid[0] ? `${valid[0].class} (${Math.round(valid[0].score * 100)}%)` : 'No object';
          const scaleX = w / (img.naturalWidth || w);
          const scaleY = h / (img.naturalHeight || h);
          this.lastObjBoxes = valid.map((p) => ({
            cls: p.class,
            cat: aiExpert.classifyLabel(p.class),
            score: Math.round(p.score * 100),
            x: p.bbox[0] * scaleX,
            y: p.bbox[1] * scaleY,
            bw: p.bbox[2] * scaleX,
            bh: p.bbox[3] * scaleY
          }));

          // Trigger Human / Animal / Bird rules (debounced every 8s)
          if (valid.length > 0 && Date.now() - this.lastRuleTrigger > 8000) {
            this.lastRuleTrigger = Date.now();
            aiExpert.handleDetection(valid[0].class, valid[0].score, valid[0].bbox);
            if (cfg.autoSnap && Date.now() - this.lastAutoSnap > 8000) {
              this.lastAutoSnap = Date.now();
              this.captureCurrentCameraFrame(`AI ${valid[0].class.toUpperCase()} (${Math.round(valid[0].score * 100)}%)`);
            }
          }
        } catch {
          // Skip frame if stream mid-chunk
        } finally {
          this.objBusy = false;
        }
      }
    } else {
      this.lastObjBoxes = [];
    }

    // Draw Neural Object Bounding Boxes
    this.lastObjBoxes.forEach((o) => {
      const color = o.cat === 'human' ? '#f43f5e' : o.cat === 'animal' ? '#f59e0b' : o.cat === 'bird' ? '#10b981' : '#8b5cf6';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x, o.y, o.bw, o.bh);
      const label = `${o.cat.toUpperCase()}: ${o.cls} ${o.score}%`;
      const tw = Math.max(82, label.length * 6.5);
      ctx.fillStyle = color;
      ctx.fillRect(o.x, Math.max(24, o.y - 17), tw, 16);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(label, o.x + 4, Math.max(35, o.y - 5));
    });

    // Update live detection badge without triggering full DOM re-render
    const badge = document.getElementById('camAiDetBadge');
    if (badge) {
      const total = this.lastObjBoxes.length + this.lastMotionBoxes.length;
      if (this.lastObjBoxes.length > 0) {
        badge.textContent = `${this.lastObjBoxes[0].cat.toUpperCase()} ${this.lastObjBoxes[0].score}%`;
      } else if (this.lastMotionBoxes.length > 0) {
        badge.textContent = 'MOTION';
      } else {
        badge.textContent = `${total} det`;
      }
    }
  }
}

export const liveVisionOverlay = new LiveVisionOverlay();
