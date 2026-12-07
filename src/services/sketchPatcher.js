/**
 * Universal Microcontroller Sketch Pin Extractor & Telemetry Engine Patcher
 * Parses ANY existing Arduino / ESP32 / STM32 / Spark Core (.ino / .cpp) sketch:
 *  1. Detects all configured pins (#define, pinMode, analogRead, digitalRead, DHT, Servo)
 *  2. Predicts attached sensors from pin usage & libraries
 *  3. Injects a lightweight, non-blocking Sanctuary OS JSON Telemetry emitter & CMD handler
 *     so ANY existing board sketch can auto-connect to the hub without rewriting from scratch!
 */

export function analyzeSketchPins(code = '') {
  const src = String(code || '');
  const pins = new Map();
  const macros = {};

  // 1. Collect #define PIN_X 4 / A0 / D2 / PA0
  const defRe = /#define\s+([A-Za-z0-9_]+)\s+((?:A|D|PA|PB|PC|GPIO)?\d+)/g;
  let m;
  while ((m = defRe.exec(src)) !== null) {
    macros[m[1]] = m[2];
    if (/pin|dht|pir|ldr|lm35|mq|gas|trig|echo|relay|fan|led|buz|ir|pot|reed|servo/i.test(m[1])) {
      pins.set(m[2], { pin: m[2], symbol: m[1], mode: 'DEFINED', guess: guessSensorFromName(m[1]) });
    }
  }

  // 2. Collect pinMode(pin, INPUT/OUTPUT)
  const pmRe = /pinMode\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*\)/g;
  while ((m = pmRe.exec(src)) !== null) {
    const resolved = macros[m[1]] || m[1];
    const existing = pins.get(resolved) || { pin: resolved, symbol: m[1], guess: guessSensorFromName(m[1]) };
    existing.mode = m[2];
    pins.set(resolved, existing);
  }

  // 3. Collect analogRead(pin) & digitalRead(pin)
  const arRe = /analogRead\s*\(\s*([A-Za-z0-9_]+)\s*\)/g;
  while ((m = arRe.exec(src)) !== null) {
    const resolved = macros[m[1]] || m[1];
    const existing = pins.get(resolved) || { pin: resolved, symbol: m[1], guess: guessSensorFromName(m[1]) || 'Analog Sensor (ADC)' };
    existing.mode = 'ANALOG_IN';
    pins.set(resolved, existing);
  }

  const drRe = /digitalRead\s*\(\s*([A-Za-z0-9_]+)\s*\)/g;
  while ((m = drRe.exec(src)) !== null) {
    const resolved = macros[m[1]] || m[1];
    const existing = pins.get(resolved) || { pin: resolved, symbol: m[1], guess: guessSensorFromName(m[1]) || 'Digital Sensor' };
    if (!existing.mode) existing.mode = 'DIGITAL_IN';
    pins.set(resolved, existing);
  }

  // 4. Detect board architecture
  let board = 'Arduino Uno / AVR';
  if (/esp_camera\.h|WiFi\.h|ESP32/i.test(src)) board = 'ESP32 / ESP32-CAM';
  else if (/application\.h|SYSTEM_MODE|Spark\./i.test(src)) board = 'Particle Spark Core';
  else if (/PA0|PB0|PC13|STM32/i.test(src)) board = 'STM32 Nucleo / Blue Pill';

  return {
    board,
    pins: [...pins.values()],
    hasSerial: /Serial\.begin/i.test(src),
    hasLoop: /void\s+loop\s*\(\s*\)/i.test(src)
  };
}

function guessSensorFromName(name = '') {
  const n = name.toLowerCase();
  if (n.includes('dht')) return 'DHT11 / DHT22 Climate';
  if (n.includes('lm35') || n.includes('lm32') || n.includes('temp')) return 'LM35 Analog Temp';
  if (n.includes('ldr') || n.includes('light')) return 'LDR Light Sensor';
  if (n.includes('pot') || n.includes('rot')) return 'Rotary Potentiometer';
  if (n.includes('mq') || n.includes('gas') || n.includes('smoke')) return 'MQ-2 Gas / Smoke';
  if (n.includes('pir') || n.includes('motion')) return 'HC-SR501 PIR Motion';
  if (n.includes('trig') || n.includes('echo') || n.includes('dist')) return 'HC-SR04 Ultrasonic';
  if (n.includes('ir')) return 'IR Receiver / Obstacle';
  if (n.includes('reed') || n.includes('door')) return 'Door Reed Switch';
  if (n.includes('zmpt') || n.includes('volt')) return 'ZMPT101B AC Voltage';
  if (n.includes('acs') || n.includes('curr')) return 'ACS712 Current';
  if (n.includes('relay') || n.includes('fan')) return 'Relay / Exhaust Fan';
  if (n.includes('buz') || n.includes('siren')) return 'Alarm Buzzer';
  if (n.includes('led')) return 'Indicator / RGB LED';
  return 'Auto-Detected Pin';
}

/**
 * Injects Sanctuary OS JSON Telemetry Engine into any user sketch cleanly!
 */
export function patchSketchWithTelemetry(originalCode = '') {
  const src = String(originalCode || '').trim();
  const analysis = analyzeSketchPins(src);

  const analogPins = analysis.pins.filter((p) => p.mode === 'ANALOG_IN' || /^A\d+$/i.test(p.pin));
  const digitalInPins = analysis.pins.filter((p) => p.mode === 'DIGITAL_IN' || p.mode === 'INPUT' || p.mode === 'INPUT_PULLUP');

  const jsonFields = [];
  analogPins.slice(0, 5).forEach((p, idx) => {
    const key = p.symbol.toLowerCase().replace(/^pin_/, '') || `a${idx}`;
    jsonFields.push(`  Serial.print(",\\"${key}\\":"); Serial.print(analogRead(${p.pin}));`);
  });
  digitalInPins.slice(0, 4).forEach((p, idx) => {
    const key = p.symbol.toLowerCase().replace(/^pin_/, '') || `d${idx}`;
    jsonFields.push(`  Serial.print(",\\"${key}\\":"); Serial.print(digitalRead(${p.pin}));`);
  });
  if (jsonFields.length === 0) {
    jsonFields.push(`  Serial.print(",\\"a0\\":"); Serial.print(analogRead(A0));`);
    jsonFields.push(`  Serial.print(",\\"ldr\\":"); Serial.print(analogRead(A1));`);
  }

  const telemetryHelper = `
// === [SANCTUARY OS v2 AUTO-PATCHED TELEMETRY ENGINE] ===
void sanctuaryEmitTelemetry() {
  static unsigned long _sLast = 0;
  if (millis() - _sLast < 1500) return;
  _sLast = millis();
  Serial.print("{\\"board\\":\\"${analysis.board}\\"");
${jsonFields.join('\n')}
  Serial.println("}");
}
// === [END SANCTUARY OS TELEMETRY ENGINE] ===
`;

  if (!src) {
    return {
      analysis,
      patchedCode: `void setup() {\n  Serial.begin(9600);\n}\n${telemetryHelper}\nvoid loop() {\n  sanctuaryEmitTelemetry();\n}\n`
    };
  }

  let patched = src;
  if (!analysis.hasSerial && /void\s+setup\s*\(\s*\)\s*\{/.test(patched)) {
    patched = patched.replace(/void\s+setup\s*\(\s*\)\s*\{/, 'void setup() {\n  Serial.begin(9600); // Added by Sanctuary OS');
  }

  if (analysis.hasLoop) {
    patched = patched.replace(/void\s+loop\s*\(\s*\)\s*\{/, `${telemetryHelper}\nvoid loop() {\n  sanctuaryEmitTelemetry();`);
  } else {
    patched = `${patched}\n${telemetryHelper}`;
  }

  return { analysis, patchedCode: patched };
}
