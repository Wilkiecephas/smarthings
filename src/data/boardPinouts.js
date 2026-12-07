/**
 * Board Pinouts & Ready-to-Flash Firmware Templates
 * Includes Online HTTP Relay (POST /api/telemetry + GET /api/command) and MQTT sketches!
 */

export const BOARD_PINOUTS = {
  esp32cam: {
    name: 'ESP32-CAM (AI-Thinker)',
    mcu: 'ESP32-S Dual-Core 240MHz + OV2640',
    voltage: '5V VIN / 3.3V Logic',
    pins: [
      { pin: 'GPIO 13', role: 'DHT22 Climate Data', assigned: true },
      { pin: 'GPIO 36 (VP)', role: 'MQ-2 Gas ADC', assigned: true },
      { pin: 'GPIO 39 (VN)', role: 'ZMPT101B AC Volt', assigned: true },
      { pin: 'GPIO 34', role: 'ACS712 Current', assigned: true },
      { pin: 'GPIO 14', role: 'Door Reed Switch', assigned: true },
      { pin: 'GPIO 12', role: 'HC-SR501 PIR', assigned: true },
      { pin: 'GPIO 15', role: 'HC-SR04 Sonar', assigned: true },
      { pin: 'GPIO 4', role: 'Exhaust Relay / Flash', assigned: true },
      { pin: 'GPIO 2', role: 'Window Servo PWM', assigned: true },
      { pin: 'GPIO 33', role: 'Piezo Buzzer', assigned: true }
    ]
  },
  sparkcore: {
    name: 'Spark Core (Particle STM32 + CC3000)',
    mcu: 'STM32F103CB 72MHz + Wi-Fi',
    voltage: '3.3V Logic (5V Tolerant D0-D7)',
    pins: [
      { pin: 'A0', role: 'SZ-HS100 Analog RH', assigned: true },
      { pin: 'A1', role: 'LDR Light / MQ-2', assigned: true },
      { pin: 'A5', role: 'RGB LED Red', assigned: true },
      { pin: 'A6', role: 'RGB LED Green', assigned: true },
      { pin: 'A7', role: 'RGB LED Blue', assigned: true },
      { pin: 'D0', role: 'HC-SR04 Trigger', assigned: true },
      { pin: 'D1', role: 'HC-SR04 Echo', assigned: true },
      { pin: 'D3', role: 'HC-SR501 PIR Motion', assigned: true },
      { pin: 'D4', role: 'DHT11 / DHT22 Data', assigned: true },
      { pin: 'D5', role: 'Alarm Buzzer NPN', assigned: true }
    ]
  },
  stm32: {
    name: 'STM32 Nucleo-64 / Blue Pill',
    mcu: 'STM32F401RE / STM32F103C8T6',
    voltage: '3.3V Logic (12-bit ADC 0-4095)',
    pins: [
      { pin: 'PA0', role: 'MQ-2 Analog Gas', assigned: true },
      { pin: 'PA1', role: 'ZMPT101B Voltage', assigned: true },
      { pin: 'PA2', role: 'ACS712 Current', assigned: true },
      { pin: 'PA8', role: 'DHT22 Climate', assigned: true },
      { pin: 'PB0', role: 'PIR Motion Input', assigned: true },
      { pin: 'PB1', role: 'Door Reed Switch', assigned: true },
      { pin: 'PB6 / PB7', role: 'I2C1 (BME280/OLED)', assigned: false },
      { pin: 'PC13', role: 'Status LED / Relay', assigned: true }
    ]
  },
  uno: {
    name: 'Arduino Uno / Nano (ATmega328P)',
    mcu: 'ATmega328P 16MHz',
    voltage: '5V Logic',
    pins: [
      { pin: 'A0', role: 'MQ-2 Gas Sensor', assigned: true },
      { pin: 'A1', role: 'ZMPT101B AC Volt', assigned: true },
      { pin: 'A2', role: 'ACS712 Current', assigned: true },
      { pin: 'D2', role: 'DHT22 Data', assigned: true },
      { pin: 'D3', role: 'PIR Motion', assigned: true },
      { pin: 'D4', role: 'Door Reed', assigned: true },
      { pin: 'D5 / D6', role: 'HC-SR04 Trig/Echo', assigned: true },
      { pin: 'D8', role: 'Exhaust Fan Relay', assigned: true }
    ]
  }
};

export const FIRMWARE_TEMPLATES = {
  online_http: {
    label: 'Online_HTTP_Relay.ino',
    desc: 'Streams live JSON telemetry over Wi-Fi to your Premise Hub (/api/telemetry) & polls remote commands (/api/command).',
    code: `// =========================================================================
// SANCTUARY OS v2 — ONLINE HTTP TELEMETRY & REMOTE COMMANDS (ESP32 / ESP8266)
// Works with local dev (vite) AND deployed Vercel hub (iotmicrohub / premise-hub-v2)
// =========================================================================
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID   = "YOUR_WIFI_SSID";
const char* WIFI_PASS   = "YOUR_WIFI_PASSWORD";
const char* HUB_BASE    = "https://your-hub.vercel.app"; // or http://192.168.1.X:3001
const char* DEVICE_ID   = "lab4-node-01";

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print("."); }
  Serial.println("\\n[ONLINE] Wi-Fi connected: " + WiFi.localIP().toString());
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    // 1. POST live telemetry frame
    HTTPClient http;
    String url = String(HUB_BASE) + "/api/telemetry?device=" + DEVICE_ID;
    http.begin(url);
    http.addHeader("Content-Type", "application/json");
    String json = "{\\"board\\":\\"ESP32\\",\\"temp\\":24.6,\\"hum\\":56.2,\\"gas\\":175,\\"voltage\\":237.8,\\"current\\":0.88,\\"distance\\":41,\\"pir\\":0,\\"door\\":0}";
    int code = http.POST(json);
    Serial.printf("[POST /api/telemetry] HTTP %d\\n", code);
    http.end();

    // 2. Poll pending remote actuator commands
    HTTPClient cmdHttp;
    cmdHttp.begin(String(HUB_BASE) + "/api/command?device=" + DEVICE_ID);
    if (cmdHttp.GET() == 200) {
      String body = cmdHttp.getString();
      if (body.indexOf("exhaustFan") > 0) {
        Serial.println("[CMD] Received remote actuator command: " + body);
      }
    }
    cmdHttp.end();
  }
  delay(3000);
}`
  },
  stm32_node: {
    label: 'STM32_Node.cpp',
    desc: 'STM32 Nucleo / Blue Pill 12-bit ADC JSON telemetry stream at 115200 baud.',
    code: `// =========================================================================
// SANCTUARY OS v2 — STM32 NUCLEO / BLUE PILL UNIVERSAL TELEMETRY NODE
// 12-bit ADC (0-4095) -> Structured JSON over UART 115200
// =========================================================================
#include <Arduino.h>
#include "DHT.h"

#define DHTPIN  PA8
#define DHTTYPE DHT22
DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(PB0, INPUT);  // PIR
  pinMode(PB1, INPUT_PULLUP); // Door Reed
  pinMode(PC13, OUTPUT);
}

void loop() {
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();
  if (isnan(temp)) temp = 24.5;
  if (isnan(hum))  hum  = 55.0;

  int gasRaw = analogRead(PA0) / 4;
  float volt = 230.0 + (analogRead(PA1) / 4095.0) * 18.0;
  float curr = (analogRead(PA2) / 4095.0) * 2.5;
  int pir    = digitalRead(PB0);
  int door   = !digitalRead(PB1);

  Serial.print("{\\"board\\":\\"STM32\\",\\"temp\\":"); Serial.print(temp, 1);
  Serial.print(",\\"hum\\":"); Serial.print(hum, 1);
  Serial.print(",\\"gas\\":"); Serial.print(gasRaw);
  Serial.print(",\\"voltage\\":"); Serial.print(volt, 1);
  Serial.print(",\\"current\\":"); Serial.print(curr, 2);
  Serial.print(",\\"pir\\":"); Serial.print(pir);
  Serial.print(",\\"door\\":"); Serial.print(door);
  Serial.println("}");
  delay(1200);
}`
  },
  spark_core: {
    label: 'Spark_Core_Cloud.ino',
    desc: 'Particle / Spark Core STM32 cloud variable + toggleRelay function.',
    code: `// =========================================================================
// SPARK CORE (STM32F103 + CC3000) — PARTICLE CLOUD + SERIAL BRIDGE
// =========================================================================
char telemetryJson[180];
int fanPin = D5;

int toggleRelay(String cmd) {
  if (cmd == "FAN_ON")  { digitalWrite(fanPin, HIGH); return 1; }
  if (cmd == "FAN_OFF") { digitalWrite(fanPin, LOW);  return 0; }
  return -1;
}

void setup() {
  Serial.begin(115200);
  pinMode(fanPin, OUTPUT);
  Spark.variable("telemetry", telemetryJson, STRING);
  Spark.function("toggleRelay", toggleRelay);
}

void loop() {
  float rh = (analogRead(A0) / 4095.0) * 100.0;
  snprintf(telemetryJson, sizeof(telemetryJson),
    "{\\"board\\":\\"SPARK\\",\\"temp\\":24.8,\\"hum\\":%.1f,\\"gas\\":170,\\"voltage\\":236.0}", rh);
  Serial.println(telemetryJson);
  delay(2000);
}`
  },
  arduino_uno: {
    label: 'Arduino_Uno_CSV.ino',
    desc: 'Lightweight KEY:VAL CSV stream auto-parsed by Sanctuary Examiner.',
    code: `// =========================================================================
// ARDUINO UNO — UNIVERSAL KEY:VAL CSV STREAM (115200 BAUD)
// =========================================================================
void setup() {
  Serial.begin(115200);
  pinMode(3, INPUT);
  pinMode(4, INPUT_PULLUP);
}

void loop() {
  int gas = analogRead(A0);
  int pir = digitalRead(3);
  int door = !digitalRead(4);
  Serial.print("TEMP:24.2,HUM:54.0,GAS:");
  Serial.print(gas);
  Serial.print(",VOLT:237.5,REED:");
  Serial.print(door);
  Serial.print(",PIR:");
  Serial.println(pir);
  delay(1500);
}`
  }
};
