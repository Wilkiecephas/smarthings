/**
 * AI Expert — Clean Agentic Chat Interface + Daily Task Logs (Autonomous vs Human-Assisted)
 * Powered by free Google Gemini 2.0 Flash / Gemma 3 (with local agentic fallback).
 * Runs boards, flashing guidance, online flashers, ThingSpeak, Telegram, MQTT, dynamic UI & diagnostics.
 */

import { aiExpert } from '../services/aiExpertEngine.js';
import { getBoardProfile } from '../data/boardProfiles.js';
import { iconSvg } from '../utils/icons.js';

function formatMessageHtml(text = '') {
  const esc = String(text).replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .replace(/```[\w]*\n([\s\S]*?)```/g, '<pre class="terminal-box" style="margin:8px 0;max-height:200px;">$1</pre>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br/>');
}

export function renderAiExpertView(state) {
  const hasKey = Boolean(aiExpert.geminiApiKey);
  const vm = aiExpert.visionMetrics;
  const activeBoard = getBoardProfile(state.activeBoardId);
  const autoTasks = state.dailyTasks?.autonomous || [];
  const humanTasks = state.dailyTasks?.human || [];

  return `
    <section class="grid-2" style="grid-template-columns: 1.45fr 1fr; align-items: start;">
      <!-- LEFT: CLEAN AGENTIC AI CHAT WORKSPACE -->
      <div class="glass glass-card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-head" style="margin-bottom:0;">
          <div>
            <h2 class="section-title">${iconSvg('sparkle', 18)} AI Expert Agent</h2>
            <p class="section-sub">
              Active Board: <strong>${activeBoard.name}</strong> &bull;
              Vision: <span class="mono">${vm.backend} (${vm.lastInferenceMs}ms)</span>
            </p>
          </div>
          <span class="chip ${hasKey ? 'chip-ok' : 'chip-warn'}">
            ${hasKey ? `● ${aiExpert.llmModel}` : 'Local Agent (Add Free Key)'}
          </span>
        </div>

        <!-- Model & Free API Key Bar -->
        <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center;">
          <select class="glass-select" data-action="ai-select-model" style="font-size:12px;padding:6px 10px;">
            <option value="gemini-2.0-flash" ${aiExpert.llmModel === 'gemini-2.0-flash' ? 'selected' : ''}>Gemini 2.0 Flash (Free Tier)</option>
            <option value="gemma-3-27b-it" ${aiExpert.llmModel === 'gemma-3-27b-it' ? 'selected' : ''}>Gemma 3 27B (Free Open)</option>
            <option value="gemini-2.5-flash" ${aiExpert.llmModel === 'gemini-2.5-flash' ? 'selected' : ''}>Gemini 2.5 Flash</option>
          </select>
          <input id="geminiKeyInput" type="password" class="glass-input" style="flex:1;min-width:160px;font-size:12px;padding:6px 10px;" value="${aiExpert.geminiApiKey}" placeholder="Google AI Studio Free Key (AIza...)" />
          <button class="btn btn-primary btn-sm" data-action="ai-save-key">Save</button>
          <button class="btn btn-sm" data-action="ai-attach-docs" title="Paste datasheet or service API docs for any board">📎 ${aiExpert.attachedDocs ? 'Docs Attached ✓' : 'Attach Docs'}</button>
        </div>

        <!-- Quick Agentic Prompts -->
        <div class="pill-row">
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Run full port and sensor audit and heal issues">🩺 Audit &amp; Heal</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Set up a new unmapped board and tell me which online flasher to use">🔌 New Board</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Pull latest ThingSpeak telemetry">☁️ Pull ThingSpeak</button>
          <button class="filter-pill" data-action="ai-quick-ask" data-q="Send /photo via Telegram">✈️ Telegram /photo</button>
        </div>

        <!-- Chat Thread -->
        <div style="display:flex;flex-direction:column;gap:9px;min-height:320px;max-height:460px;overflow-y:auto;padding-right:4px;">
          ${aiExpert.chatLog.map((m) => `
            <div style="padding:11px 14px;border-radius:16px;font-size:13px;line-height:1.5;align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};max-width:94%;background:${m.role === 'user' ? 'var(--accent)' : 'var(--glass-bg-soft)'};color:${m.role === 'user' ? '#fff' : 'var(--text-primary)'};border:1px solid var(--glass-border);">
              ${formatMessageHtml(m.text)}
            </div>
          `).join('')}
        </div>

        <!-- Chat Input (Supports pasting .ino sketches or board docs directly!) -->
        <form id="aiChatForm" style="display:flex;gap:8px;">
          <input id="aiChatInput" class="glass-input" style="flex:1;" placeholder="Ask AI to configure any board/service, or paste .ino code to patch with telemetry..." />
          <button type="submit" class="btn btn-primary">Send</button>
        </form>
      </div>

      <!-- RIGHT: DAILY TASK LOGS (AUTONOMOUS vs HUMAN INTERVENTION) -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <!-- Autonomous Tasks (No Human) -->
        <div class="glass glass-card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h3 class="section-title">🤖 Daily Autonomous Tasks</h3>
              <p class="section-sub">Executed automatically without human intervention</p>
            </div>
            <span class="chip chip-ok">${autoTasks.length} today</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;max-height:240px;overflow-y:auto;">
            ${autoTasks.length
              ? autoTasks.slice(0, 15).map((item) => `
                  <div style="padding:8px 11px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);font-size:12px;">
                    <span class="mono" style="color:var(--text-muted);font-size:10.5px;">[${item.ts}]</span>
                    <span style="margin-left:5px;">${item.text}</span>
                  </div>
                `).join('')
              : '<span style="font-size:12px;color:var(--text-muted);">No autonomous tasks logged yet today.</span>'}
          </div>
        </div>

        <!-- Human-Assisted Tasks -->
        <div class="glass glass-card">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h3 class="section-title">👤 Human-Assisted Tasks</h3>
              <p class="section-sub">Actions triggered or approved with your intervention</p>
            </div>
            <span class="chip">${humanTasks.length} today</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;max-height:240px;overflow-y:auto;">
            ${humanTasks.length
              ? humanTasks.slice(0, 15).map((item) => `
                  <div style="padding:8px 11px;border-radius:12px;background:var(--glass-bg-soft);border:1px solid var(--glass-border);font-size:12px;">
                    <span class="mono" style="color:var(--text-muted);font-size:10.5px;">[${item.ts}]</span>
                    <span style="margin-left:5px;">${item.text}</span>
                  </div>
                `).join('')
              : '<span style="font-size:12px;color:var(--text-muted);">No human-assisted tasks yet today.</span>'}
          </div>
        </div>
      </div>
    </section>
  `;
}
