/*
 * ============================================================================
 *  LEVEL 2 PREMISE TELEMETRY HUB — SPARK CORE SENSOR CO-PROCESSOR (FIXED-POINT)
 * ============================================================================
 *  Board   : Particle Spark Core (STM32F103CB, 12-bit ADC, 3.3V Logic)
 *  Mode    : SYSTEM_MODE(MANUAL) — instant offline boot, ESP32-CAM handles Wi-Fi
 *  Links   : Serial  (USB COM6 @ 115200) -> PC Debug / Sanctuary OS Web Serial
 *            Serial1 (TX / RX @ 115200)  -> Direct 3.3V UART to ESP32-CAM
 *  Note    : Uses pure fixed-point integer math to fit comfortably in Spark Core
 *            1.4.4 APP_FLASH without pulling in libm/soft-float/I2C overhead.
 * ============================================================================
 */

#include "application.h"
#include <string.h>

SYSTEM_MODE(MANUAL);

// ============================================================================
// PIN DEFINITIONS (No LCD, No SIM800L)
// ============================================================================
#define DHT_PIN          D2
#define PIR_PIN          D3
#define MQ2_PIN          D4
#define REED_PIN         D5
#define TRIG_PIN         D6
#define ECHO_PIN         D7

#define ZMPT_PIN         A0
#define ACS_PIN          A1
#define RADAR_PIN        A2
#define BATT_PIN         A3
#define LIGHT_PWM_PIN    A4
#define RELAY_PIN        A5
#define BUZZER_PIN       A6
#define LIGHT_SENSOR_PIN A7

#define RELAY_ON         LOW
#define RELAY_OFF        HIGH

// Fan thresholds in tenths of °C (295 = 29.5°C, 285 = 28.5°C)
#define FAN_ON_T10       295
#define FAN_OFF_T10      285

enum AlertType { ALERT_NONE, ALERT_MOTION, ALERT_DOOR, ALERT_GAS };
AlertType currentAlert = ALERT_NONE;

bool manualLightOverride = false;
bool manualFanOverride   = false;
bool fanState            = false;
bool buzzerMuted         = false;
bool intrusionActive     = false;
bool reedSeenClosed      = false;

int currentBrightness = 0;
int targetBrightness  = 0;
unsigned long lastDimStep    = 0;
unsigned long lastSensorRead = 0;
unsigned long lastEnergyTime = 0;
unsigned long lastBuzzerStep = 0;

// Fixed-point telemetry (no floats!)
int16_t  temp10   = 0;  // 0.1 C  (e.g. 284 = 28.4 C)
int16_t  hum10    = 0;  // 0.1 %  (e.g. 542 = 54.2 %)
int16_t  dist10   = 0;  // 0.1 cm (e.g. 1254 = 125.4 cm)
int16_t  volt10   = 0;  // 0.1 V  (e.g. 2354 = 235.4 V)
int16_t  curr100  = 0;  // 0.01 A (e.g. 142 = 1.42 A)
int32_t  power10  = 0;  // 0.1 W  (e.g. 3342 = 334.2 W)
uint32_t energyWh100 = 0; // 0.00001 kWh (0.01 Wh)
int16_t  battV100 = 0;  // 0.01 V (e.g. 405 = 4.05 V)
int8_t   battPct  = 0;
int8_t   motion = 0, radar = 0, doorState = 0, gasLevel = 0;

char rx0Buf[40]; uint8_t rx0Len = 0;
char rx1Buf[40]; uint8_t rx1Len = 0;

// ============================================================================
// INTEGER MATH & PRINT HELPERS
// ============================================================================
static uint32_t isqrt32(uint32_t n) {
  uint32_t x = n, y = (x + 1) >> 1;
  while (y < x) { x = y; y = (x + n / x) >> 1; }
  return x;
}

static void printDec(Print &p, int32_t v, int div) {
  if (v < 0) { p.print('-'); v = -v; }
  p.print(v / div); p.print('.');
  int32_t f = v % div;
  if (div == 100 && f < 10) p.print('0');
  p.print(f);
}

static void sendBoth(const char *s) {
  Serial1.println(s);
  Serial.println(s);
}

// Detects an unplugged/floating pin using STM32 weak internal pull-down vs pull-up.
// Any actively driven sensor holds its state; an open pin follows both pulls.
static bool isPinFloating(int pin, PinMode restoreMode) {
  pinMode(pin, INPUT_PULLDOWN);
  delayMicroseconds(80);
  int lo = digitalRead(pin);
  pinMode(pin, INPUT_PULLUP);
  delayMicroseconds(80);
  int hi = digitalRead(pin);
  pinMode(pin, restoreMode);
  delayMicroseconds(80);
  return (lo == LOW && hi == HIGH);
}

// ============================================================================
// SELF-CONTAINED DHT22 READER
// ============================================================================
static unsigned long waitPin(int pin, int lvl, unsigned long tout) {
  unsigned long s = micros();
  while (digitalRead(pin) == lvl) { if (micros() - s > tout) return 0; }
  return micros() - s;
}

void readDHT22() {
  uint8_t d[5] = {0, 0, 0, 0, 0};
  pinMode(DHT_PIN, OUTPUT);
  digitalWrite(DHT_PIN, LOW);
  delay(2);
  digitalWrite(DHT_PIN, HIGH);
  delayMicroseconds(30);
  pinMode(DHT_PIN, INPUT_PULLUP);

  noInterrupts();
  if (!waitPin(DHT_PIN, HIGH, 100) || !waitPin(DHT_PIN, LOW, 100) || !waitPin(DHT_PIN, HIGH, 100)) {
    interrupts(); return;
  }
  for (int i = 0; i < 40; i++) {
    if (!waitPin(DHT_PIN, LOW, 80)) { interrupts(); return; }
    unsigned long hi = waitPin(DHT_PIN, HIGH, 100);
    if (!hi) { interrupts(); return; }
    d[i >> 3] <<= 1;
    if (hi > 45) d[i >> 3] |= 1;
  }
  interrupts();

  if (((d[0] + d[1] + d[2] + d[3]) & 0xFF) != d[4]) return;
  int16_t h = (int16_t)((uint16_t(d[0]) << 8) | d[1]);
  int16_t t = (int16_t)((uint16_t(d[2] & 0x7F) << 8) | d[3]);
  if (d[2] & 0x80) t = -t;
  if (t > -400 && t < 1250 && h >= 0 && h <= 1000) { temp10 = t; hum10 = h; }
}

// ============================================================================
// ULTRASONIC, AC RMS POWER & BATTERY UPS
// ============================================================================
int16_t readDist10() {
  digitalWrite(TRIG_PIN, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long dur = pulseIn(ECHO_PIN, HIGH);
  if (dur == 0 || dur > 30000) return 0;
  // cm * 10 = dur * 343 / 2000
  return (int16_t)((dur * 343UL) / 2000UL);
}

void measureACPower() {
  bool hasZmpt = !isPinFloating(ZMPT_PIN, AN_INPUT);
  bool hasAcs  = !isPinFloating(ACS_PIN,  AN_INPUT);
  if (!hasZmpt && !hasAcs) { volt10 = 0; curr100 = 0; power10 = 0; return; }

  unsigned long start = millis();
  uint32_t sumV = 0, sumI = 0, n = 0;

  while (millis() - start < 40) {
    if (hasZmpt) { int32_t rv = (int32_t)analogRead(ZMPT_PIN) - 2048; sumV += (uint32_t)(rv * rv) >> 2; }
    if (hasAcs)  { int32_t ri = (int32_t)analogRead(ACS_PIN)  - 2048; sumI += (uint32_t)(ri * ri) >> 2; }
    n++;
  }
  if (n == 0) return;

  if (hasZmpt) {
    uint32_t rmsV = isqrt32(sumV / n) * 2;
    volt10 = (int16_t)((rmsV * 145UL) / 100UL);
    if (volt10 < 50) volt10 = 0;
  } else volt10 = 0;

  if (hasAcs) {
    uint32_t rmsI = isqrt32(sumI / n) * 2;
    curr100 = (int16_t)((rmsI * 121UL) / 100UL);
    if (curr100 < 8) curr100 = 0;
  } else curr100 = 0;

  power10 = ((int32_t)volt10 * (int32_t)curr100) / 100;
}

void readBatteryUPS() {
  if (isPinFloating(BATT_PIN, AN_INPUT)) { battV100 = 0; battPct = 0; return; }
  uint32_t sum = 0;
  for (int i = 0; i < 8; i++) sum += analogRead(BATT_PIN);
  // 100k/100k divider (x2), 3.3V ref, 4095 max -> battV100 = (sum * 660) / (8 * 4095)
  battV100 = (int16_t)((sum * 660UL) / 32760UL);
  if (battV100 < 250) { battV100 = 0; battPct = 0; return; }
  int pct = (int)(battV100 - 320); // 3.20V=0%, 4.20V=100%
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  battPct = (int8_t)pct;
}

// ============================================================================
// ACTUATORS & COMMANDS
// ============================================================================
void handleBuzzer() {
  if (buzzerMuted) { digitalWrite(BUZZER_PIN, LOW); return; }
  static uint8_t st = 0;
  unsigned long now = millis();
  if (currentAlert == ALERT_NONE) { digitalWrite(BUZZER_PIN, LOW); st = 0; }
  else if (currentAlert == ALERT_MOTION && now - lastBuzzerStep >= 200) {
    lastBuzzerStep = now; st = !st; digitalWrite(BUZZER_PIN, st ? HIGH : LOW);
  } else if (currentAlert == ALERT_GAS && now - lastBuzzerStep >= 50) {
    lastBuzzerStep = now; st = !st; digitalWrite(BUZZER_PIN, st ? HIGH : LOW);
  } else if (currentAlert == ALERT_DOOR) {
    if (now - lastBuzzerStep >= (st == 0 ? 600UL : 80UL)) {
      lastBuzzerStep = now; st = (st + 1) & 3;
      digitalWrite(BUZZER_PIN, (st == 1 || st == 3) ? HIGH : LOW);
    }
  }
}

void handleLightDimming() {
  if (!manualLightOverride) targetBrightness = (digitalRead(LIGHT_SENSOR_PIN) == HIGH) ? 255 : 0;
  if (millis() - lastDimStep >= 8) {
    lastDimStep = millis();
    if (currentBrightness < targetBrightness)      analogWrite(LIGHT_PWM_PIN, ++currentBrightness);
    else if (currentBrightness > targetBrightness) analogWrite(LIGHT_PWM_PIN, --currentBrightness);
  }
}

void controlFan() {
  if (gasLevel == HIGH) {
    if (!fanState) { fanState = true; digitalWrite(RELAY_PIN, RELAY_ON); }
    return;
  }
  if (!manualFanOverride) {
    if (temp10 <= 1) { if (fanState) { fanState = false; digitalWrite(RELAY_PIN, RELAY_OFF); } return; }
    if (temp10 >= FAN_ON_T10 && !fanState)      { fanState = true;  digitalWrite(RELAY_PIN, RELAY_ON);  }
    else if (temp10 <= FAN_OFF_T10 && fanState) { fanState = false; digitalWrite(RELAY_PIN, RELAY_OFF); }
  }
}

void parseCommand(const char *cmd) {
  if (strstr(cmd, "PING"))            { sendBoth("ACK: SPARK ONLINE"); }
  else if (strstr(cmd, "TEST_BEEP"))  { digitalWrite(BUZZER_PIN, HIGH); delay(120); digitalWrite(BUZZER_PIN, LOW); sendBoth("ACK: BEEP OK"); }
  else if (strstr(cmd, "DIM_"))       {
    const char *p = strstr(cmd, "DIM_") + 4;
    int pct = 0; while (*p >= '0' && *p <= '9') pct = pct * 10 + (*p++ - '0');
    if (pct > 100) pct = 100;
    manualLightOverride = true; targetBrightness = currentBrightness = (pct * 255) / 100;
    analogWrite(LIGHT_PWM_PIN, currentBrightness); sendBoth("ACK:DIM");
  }
  else if (strstr(cmd, "LIGHT_ON"))   { manualLightOverride = true; targetBrightness = currentBrightness = 255; analogWrite(LIGHT_PWM_PIN, 255); sendBoth("ACK: LIGHT ON"); }
  else if (strstr(cmd, "LIGHT_OFF"))  { manualLightOverride = true; targetBrightness = currentBrightness = 0;   analogWrite(LIGHT_PWM_PIN, 0);   sendBoth("ACK: LIGHT OFF"); }
  else if (strstr(cmd, "LIGHT_AUTO")) { manualLightOverride = false; sendBoth("ACK: LIGHT AUTO"); }
  else if (strstr(cmd, "FAN_ON"))     { manualFanOverride = true;  fanState = true;  digitalWrite(RELAY_PIN, RELAY_ON);  sendBoth("ACK: FAN ON"); }
  else if (strstr(cmd, "FAN_OFF"))    { manualFanOverride = true;  fanState = false; digitalWrite(RELAY_PIN, RELAY_OFF); sendBoth("ACK: FAN OFF"); }
  else if (strstr(cmd, "FAN_AUTO"))   { manualFanOverride = false; sendBoth("ACK: FAN AUTO"); }
  else if (strstr(cmd, "BUZZER_OFF") || strstr(cmd, "ALARM_OFF")) {
    buzzerMuted = true; currentAlert = ALERT_NONE; intrusionActive = false;
    digitalWrite(BUZZER_PIN, LOW); sendBoth("SECURITY,CLEAR"); sendBoth("ACK: BUZZER OFF");
  }
  else if (strstr(cmd, "BUZZER_ON") || strstr(cmd, "ALARM_ON")) { buzzerMuted = false; sendBoth("ACK: BUZZER ON"); }
  else if (strstr(cmd, "AUTO")) { manualLightOverride = false; manualFanOverride = false; buzzerMuted = false; sendBoth("ACK: ALL AUTO"); }
}

void pollUART(Stream &port, char *buf, uint8_t &len) {
  while (port.available() > 0) {
    char c = (char)port.read();
    if (c == '\n' || c == '\r') {
      if (len > 0) { buf[len] = '\0'; parseCommand(buf); len = 0; }
    } else if (len < 38) {
      if (c >= 'a' && c <= 'z') c -= 32;
      buf[len++] = c;
    } else len = 0;
  }
}

void checkSecurity() {
  if (gasLevel == HIGH) {
    if (currentAlert != ALERT_GAS) { currentAlert = ALERT_GAS; intrusionActive = true; sendBoth("SECURITY,GAS"); }
  } else if (doorState == 1) {
    if (currentAlert != ALERT_DOOR) { currentAlert = ALERT_DOOR; intrusionActive = true; sendBoth("SECURITY,DOOR"); }
  } else if (motion == HIGH || radar == HIGH) {
    if (currentAlert != ALERT_MOTION) { currentAlert = ALERT_MOTION; intrusionActive = true; sendBoth("SECURITY,MOTION"); }
  } else if (intrusionActive || currentAlert != ALERT_NONE) {
    intrusionActive = false; currentAlert = ALERT_NONE; buzzerMuted = false; sendBoth("SECURITY,CLEAR");
  }
}

void printPacket(Print &p, int lightPct) {
  p.print("TEMP,");
  printDec(p, temp10, 10);    p.print(',');
  printDec(p, hum10, 10);     p.print(',');
  printDec(p, dist10, 10);    p.print(',');
  p.print(motion);            p.print(',');
  printDec(p, volt10, 10);    p.print(',');
  printDec(p, curr100, 100);  p.print(',');
  printDec(p, power10, 10);   p.print(',');
  printDec(p, energyWh100 / 1000, 100); p.print(',');
  p.print(gasLevel);          p.print(',');
  p.print(doorState);         p.print(',');
  p.print(radar);             p.print(',');
  printDec(p, battV100, 100); p.print(',');
  p.print(battPct);           p.print(',');
  p.print(fanState ? 1 : 0);  p.print(',');
  p.print(lightPct);          p.print(',');
  p.println(buzzerMuted ? 1 : 0);
}

void readSensors() {
  readDHT22();
  motion    = isPinFloating(PIR_PIN,   INPUT_PULLDOWN) ? 0 : digitalRead(PIR_PIN);
  radar     = isPinFloating(RADAR_PIN, INPUT_PULLDOWN) ? 0 : digitalRead(RADAR_PIN);
  gasLevel  = isPinFloating(MQ2_PIN,   INPUT_PULLDOWN) ? 0 : digitalRead(MQ2_PIN);

  // MC-38 Reed switch (NC to GND): only flag OPEN if a closed reed was ever connected
  if (digitalRead(REED_PIN) == LOW) reedSeenClosed = true;
  doorState = (reedSeenClosed && digitalRead(REED_PIN) == HIGH) ? 1 : 0;

  dist10    = isPinFloating(ECHO_PIN, INPUT_PULLDOWN) ? 0 : readDist10();

  measureACPower();
  readBatteryUPS();

  unsigned long now = millis();
  if (lastEnergyTime == 0) lastEnergyTime = now;
  unsigned long dtMs = now - lastEnergyTime;
  lastEnergyTime = now;
  // Accumulate 0.01 Wh units: (power10 * dtMs) / 360000
  energyWh100 += (uint32_t)(((uint64_t)power10 * dtMs) / 360000ULL);

  int lightPct = (currentBrightness * 100) / 255;
  printPacket(Serial1, lightPct);
  printPacket(Serial,  lightPct);
}

void setup() {
  Serial.begin(115200);
  Serial1.begin(115200);

  pinMode(DHT_PIN,          INPUT_PULLUP);
  pinMode(PIR_PIN,          INPUT_PULLDOWN);
  pinMode(RADAR_PIN,        INPUT_PULLDOWN);
  pinMode(MQ2_PIN,          INPUT_PULLDOWN);
  pinMode(REED_PIN,         INPUT_PULLUP);
  pinMode(TRIG_PIN,         OUTPUT);
  pinMode(ECHO_PIN,         INPUT_PULLDOWN);
  pinMode(LIGHT_SENSOR_PIN, INPUT_PULLDOWN);
  pinMode(LIGHT_PWM_PIN,    OUTPUT);
  pinMode(RELAY_PIN,        OUTPUT);
  pinMode(BUZZER_PIN,       OUTPUT);

  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(RELAY_PIN,  RELAY_OFF);
  analogWrite(LIGHT_PWM_PIN, 0);

  lastEnergyTime = millis();
  delay(1500);
  sendBoth("SPARK READY");
}

void loop() {
  pollUART(Serial1, rx1Buf, rx1Len);
  pollUART(Serial,  rx0Buf, rx0Len);
  handleLightDimming();
  handleBuzzer();

  if (millis() - lastSensorRead >= 1500) {
    lastSensorRead = millis();
    readSensors();
    controlFan();
    checkSecurity();
  }
}
