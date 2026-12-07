/**
 * Universal Board Registry — Single Source of Truth
 * Users pick ANY board here (or define a Custom / Unmapped board via AI Expert).
 * Each board defines its default baud, flash method, and online browser flasher URL.
 */

export const BOARD_PROFILES = [
  {
    id: 'arduino_uno',
    name: 'Arduino Uno / Nano / Mega',
    family: 'AVR',
    defaultBaud: 9600,
    flashTarget: 'uno_12in1',
    onlineFlasherName: 'Arduino Cloud Editor',
    onlineFlasherUrl: 'https://app.arduino.cc/',
    notes: 'Connect via USB Serial (9600 baud). Works with 12-in-1 Shield or any custom wiring.'
  },
  {
    id: 'esp32',
    name: 'ESP32 / ESP32-S3 / ESP32-CAM',
    family: 'Espressif',
    defaultBaud: 115200,
    flashTarget: 'esp32cam',
    onlineFlasherName: 'ESP Web Tools (Browser Flasher)',
    onlineFlasherUrl: 'https://esphome.github.io/esp-web-tools/',
    notes: 'Supports Wi-Fi HTTP/MQTT/Camera & direct browser flashing via ESP Web Tools.'
  },
  {
    id: 'esp8266',
    name: 'ESP8266 NodeMCU / Wemos D1',
    family: 'Espressif',
    defaultBaud: 115200,
    flashTarget: null,
    onlineFlasherName: 'ESP Web Tools (Browser Flasher)',
    onlineFlasherUrl: 'https://esphome.github.io/esp-web-tools/',
    notes: 'Wi-Fi telemetry via HTTP Relay, ThingSpeak, or MQTT.'
  },
  {
    id: 'stm32',
    name: 'STM32 Nucleo / Blue Pill / Black Pill',
    family: 'STM32 ARM',
    defaultBaud: 115200,
    flashTarget: null,
    onlineFlasherName: 'STM32 Web DFU / CubeProgrammer',
    onlineFlasherUrl: 'https://www.st.com/en/development-tools/stm32cubeprog.html',
    notes: '12-bit ADC JSON telemetry over UART 115200 or ST-Link / Web DFU.'
  },
  {
    id: 'rp2040',
    name: 'Raspberry Pi Pico / Pico W (RP2040)',
    family: 'RP2040',
    defaultBaud: 115200,
    flashTarget: null,
    onlineFlasherName: 'RP2040 UF2 Bootloader (Drag & Drop)',
    onlineFlasherUrl: 'https://www.raspberrypi.com/documentation/microcontrollers/c_sdk.html',
    notes: 'Hold BOOTSEL to mount as USB drive & drag-and-drop UF2 firmware.'
  },
  {
    id: 'particle',
    name: 'Particle Spark Core / Photon / Argon',
    family: 'Particle',
    defaultBaud: 115200,
    flashTarget: 'spark',
    onlineFlasherName: 'Particle Web IDE & DFU',
    onlineFlasherUrl: 'https://build.particle.io/',
    notes: 'Streams 16-field CSV over USB/UART or Particle Cloud REST API.'
  },
  {
    id: 'custom',
    name: 'Custom / Unmapped Board (AI-Guided)',
    family: 'Any MCU',
    defaultBaud: 115200,
    flashTarget: null,
    onlineFlasherName: 'Ask AI Expert for Toolchain',
    onlineFlasherUrl: '',
    notes: 'Paste your board datasheet/docs in AI Expert to generate firmware & live UI automatically.'
  }
];

export function getBoardProfile(id) {
  return BOARD_PROFILES.find((b) => b.id === id) || BOARD_PROFILES[0];
}
