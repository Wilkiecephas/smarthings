/*
 * ============================================================================
 *  SANCTUARY OS v2 — UNIVERSAL ARDUINO UNO + 12-IN-1 SENSOR SHIELD AUTO-SCANNER
 * ============================================================================
 *  Reads 12-in-1 / Multi-Function Sensor Kit Shield:
 *    - A0: Rotary Potentiometer (0-1023 -> 0-100%)
 *    - A1: LDR Light Sensor (0-1023 -> Lux / %)
 *    - A2: LM35 Analog Temperature (mV / 10 = °C)
 *    - A3: Analog Aux / MQ-2 Gas Sensor
 *    - D2 / D3: Tactile Push Buttons / PIR / Reed
 *    - D4: DHT11 Digital Temp & Humidity (bit-banged, zero external libs!)
 *    - D5: Active Buzzer (controlled via CMD,BUZZER_ON / CMD,BUZZER_OFF)
 *    - D6: IR Receiver / Obstacle Sensor
 *    - D9 / D10 / D11: RGB LED (controlled via CMD,LIGHT_ON / CMD,LIGHT_OFF)
 *    - D12 / D13: Relay / Status LED (controlled via CMD,FAN_ON / CMD,FAN_OFF)
 *  Streams universal JSON at 9600 baud (auto-mapped by Sanctuary OS v2!)
 * ============================================================================
 */

#define PIN_POT    A0
#define PIN_LDR    A1
#define PIN_LM35   A2
#define PIN_GAS    A3
#define PIN_BTN1   2
#define PIN_BTN2   3
#define PIN_DHT11  4
#define PIN_BUZZER 5
#define PIN_IR     6
#define PIN_LED_R  9
#define PIN_LED_G  10
#define PIN_LED_B  11
#define PIN_RELAY  12

float dhtTemp = 0.0, dhtHum = 0.0;
bool  dhtOk   = false;
bool  fanOn   = false;
bool  lightOn = false;
String rxBuf  = "";

bool readDHT11() {
  uint8_t d[5] = {0, 0, 0, 0, 0};
  pinMode(PIN_DHT11, OUTPUT);
  digitalWrite(PIN_DHT11, LOW);
  delay(20);
  digitalWrite(PIN_DHT11, HIGH);
  delayMicroseconds(30);
  pinMode(PIN_DHT11, INPUT_PULLUP);

  unsigned long t0 = micros();
  noInterrupts();
  while (digitalRead(PIN_DHT11) == HIGH) if (micros() - t0 > 120) { interrupts(); return false; }
  t0 = micros();
  while (digitalRead(PIN_DHT11) == LOW)  if (micros() - t0 > 120) { interrupts(); return false; }
  t0 = micros();
  while (digitalRead(PIN_DHT11) == HIGH) if (micros() - t0 > 120) { interrupts(); return false; }

  for (int i = 0; i < 40; i++) {
    t0 = micros();
    while (digitalRead(PIN_DHT11) == LOW) if (micros() - t0 > 90) { interrupts(); return false; }
    t0 = micros();
    while (digitalRead(PIN_DHT11) == HIGH) if (micros() - t0 > 110) { interrupts(); return false; }
    d[i >> 3] <<= 1;
    if ((micros() - t0) > 42) d[i >> 3] |= 1;
  }
  interrupts();
  if (((d[0] + d[1] + d[2] + d[3]) & 0xFF) != d[4]) return false;
  dhtHum  = d[0] + d[1] * 0.1;
  dhtTemp = d[2] + d[3] * 0.1;
  return true;
}

void handleCmd(String cmd) {
  cmd.trim();
  cmd.toUpperCase();
  if (cmd.startsWith("CMD,")) cmd = cmd.substring(4);

  if (cmd == "FAN_ON")       { fanOn = true;  digitalWrite(PIN_RELAY, HIGH); digitalWrite(PIN_LED_G, HIGH); }
  else if (cmd == "FAN_OFF") { fanOn = false; digitalWrite(PIN_RELAY, LOW);  digitalWrite(PIN_LED_G, LOW); }
  else if (cmd == "LIGHT_ON")  { lightOn = true;  analogWrite(PIN_LED_R, 180); analogWrite(PIN_LED_B, 180); }
  else if (cmd == "LIGHT_OFF") { lightOn = false; analogWrite(PIN_LED_R, 0);   analogWrite(PIN_LED_B, 0); }
  else if (cmd == "TEST_BEEP" || cmd == "BUZZER_ON") { tone(PIN_BUZZER, 2200, 250); }
  else if (cmd == "BUZZER_OFF") { noTone(PIN_BUZZER); }
  else if (cmd == "PING" || cmd == "SCAN") {
    Serial.println("{\"ack\":\"UNO_12IN1_READY\",\"board\":\"Arduino Uno 12-in-1 Shield\",\"sensors\":[\"dht11\",\"lm35\",\"ldr\",\"rotary_pot\",\"ir_receiver\",\"buzzer\",\"rgb_led\"]}");
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(PIN_BTN1, INPUT_PULLUP);
  pinMode(PIN_BTN2, INPUT_PULLUP);
  pinMode(PIN_IR, INPUT_PULLUP);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_R, OUTPUT);
  pinMode(PIN_LED_G, OUTPUT);
  pinMode(PIN_LED_B, OUTPUT);
  pinMode(PIN_RELAY, OUTPUT);
  Serial.println("{\"ack\":\"UNO_12IN1_BOOT\",\"board\":\"Arduino Uno 12-in-1 Shield\"}");
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n') { handleCmd(rxBuf); rxBuf = ""; }
    else if (c != '\r') rxBuf += c;
  }

  static unsigned long lastSend = 0;
  if (millis() - lastSend >= 1500) {
    lastSend = millis();
    dhtOk = readDHT11();

    // Double-read ADC pins to let AVR internal S/H capacitor settle (eliminates crosstalk)
    analogRead(PIN_POT);  delayMicroseconds(100); int potRaw  = analogRead(PIN_POT);
    analogRead(PIN_LDR);  delayMicroseconds(100); int ldrRaw  = analogRead(PIN_LDR);
    analogRead(PIN_LM35); delayMicroseconds(100); int lm35Raw = analogRead(PIN_LM35);
    analogRead(PIN_GAS);  delayMicroseconds(100); int gasRaw  = analogRead(PIN_GAS);
    int irState = (digitalRead(PIN_IR) == LOW) ? 1 : 0;
    int btn1    = (digitalRead(PIN_BTN1) == LOW) ? 1 : 0;

    float lm35Temp = (lm35Raw * 500.0) / 1024.0;
    float bestTemp = (dhtOk && dhtTemp > 1.0 && dhtTemp < 65.0) ? dhtTemp : lm35Temp;
    int   potPct   = map(potRaw, 0, 1023, 0, 100);
    int   ldrPct   = map(ldrRaw, 0, 1023, 0, 100);

    Serial.print("{\"board\":\"Arduino Uno 12-in-1\",\"temp\":"); Serial.print(bestTemp, 1);
    Serial.print(",\"lm35\":"); Serial.print(lm35Temp, 1);
    Serial.print(",\"hum\":"); Serial.print(dhtOk ? dhtHum : 0.0, 1);
    Serial.print(",\"ldr\":"); Serial.print(ldrRaw);
    Serial.print(",\"lightPct\":"); Serial.print(ldrPct);
    Serial.print(",\"rotary\":"); Serial.print(potPct);
    Serial.print(",\"ir\":"); Serial.print(irState);
    Serial.print(",\"pir\":"); Serial.print(irState || btn1);
    Serial.print(",\"gas\":"); Serial.print(gasRaw);
    Serial.print(",\"fan\":"); Serial.print(fanOn ? 1 : 0);
    Serial.println("}");
  }
}
