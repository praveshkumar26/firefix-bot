import {
  CPU, avrInstruction, AVRIOPort, portBConfig, portCConfig, portDConfig,
  AVRADC, adcConfig, AVRTimer, timer0Config, timer1Config, timer2Config,
  AVRUSART, usart0Config, PinState,
} from 'avr8js';
import firmware from './firmware.hex';

const frequency = 16_000_000;
const intervalMs = 8;
const width = 248;
const depth = 204;
const sensorOffset = 9;
const robotRadius = 13;
const standRadius = 5.6;
const obstacleLayout = [{ x: -103, z: 73, radius: 7 }, { x: 103, z: -73, radius: 7 }];
const wheelSpacing = 17;
const fullSpeedCmPerSecond = 75;
const radians = Math.PI / 180;
const angle = (value) => Math.atan2(Math.sin(value), Math.cos(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function circleRange(x, z, dx, dz, object, padding = 0) {
  const ox = object.x - x;
  const oz = object.z - z;
  const along = ox * dx + oz * dz;
  const discriminant = (object.radius + padding) ** 2 - (ox * ox + oz * oz - along * along);
  if (discriminant < 0) return Infinity;
  const span = Math.sqrt(discriminant);
  return along + span < 0 ? Infinity : Math.max(0, along - span);
}

function loadFirmware(hex) {
  const bytes = new Uint8Array(32768);
  for (const row of hex.trim().split(/\r?\n/)) {
    const size = parseInt(row.slice(1, 3), 16);
    const address = parseInt(row.slice(3, 7), 16);
    if (row.slice(7, 9) !== '00') continue;
    for (let index = 0; index < size; index++) {
      bytes[address + index] = parseInt(row.slice(9 + index * 2, 11 + index * 2), 16);
    }
  }
  return Uint16Array.from({ length: bytes.length / 2 }, (_, index) =>
    bytes[index * 2] | (bytes[index * 2 + 1] << 8));
}

const program = loadFirmware(firmware);

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function placeFires(seed) {
  const random = createRandom(seed);
  return Array.from({ length: 6 }, (_, index) => {
    const bearing = (index * 60 + (random() - 0.5) * 38) * radians;
    const range = 53 + random() * 33;
    return {
      x: range * Math.cos(bearing), z: range * Math.sin(bearing),
      kind: Math.floor(random() * 3), phase: random() * Math.PI * 2, radius: standRadius,
      exposure: 0, active: true,
    };
  });
}

export class Simulation {
  static width = width;
  static depth = depth;
  static intervalMs = intervalMs;
  static obstacleLayout = obstacleLayout;

  constructor(seed, { candles = true } = {}) {
    this.seed = seed;
    this.fires = candles ? placeFires(seed) : [];
    this.obstacles = obstacleLayout.map((object) => ({ ...object }));
    this.x = 0;
    this.z = 0;
    this.heading = 0;
    this.time = 0;
    this.left = 0;
    this.right = 0;
    this.fan = false;
    this.bumper = false;
    this.distance = null;
    this.echoTarget = null;
    this.targetDistance = null;
    this.ir = [0, 0, 0];
    this.firmwareMode = 'Moving forward to scan';
    this.events = [];
    this.cpu = new CPU(program);
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    new AVRIOPort(this.cpu, portCConfig);
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    this.adc = new AVRADC(this.cpu, adcConfig);
    new AVRTimer(this.cpu, timer0Config);
    new AVRTimer(this.cpu, timer1Config);
    new AVRTimer(this.cpu, timer2Config);
    const serial = new AVRUSART(this.cpu, usart0Config, frequency);
    serial.onLineTransmit = (line) => {
      if (line.startsWith('MODE ')) {
        this.firmwareMode = line.slice(5).trim();
        if (this.firmwareMode === 'Comparing flame distances') this.targetDistance = null;
      } else if (line.startsWith('TARGET ')) {
        this.targetDistance = Number(line.slice(7).trim()) / 58;
      }
    };

    this.triggerStartedAt = null;
    this.portB.addListener((pins, previous) => {
      if ((pins ^ previous) & 8) this.handleTrigger(Boolean(pins & 8));
    });
  }

  get extinguished() { return this.fires.filter((fire) => !fire.active).length; }

  bearingTo(fire, forwardOffset = 0) {
    const dx = fire.x - this.x - forwardOffset * Math.cos(this.heading);
    const dz = fire.z - this.z - forwardOffset * Math.sin(this.heading);
    return { range: Math.hypot(dx, dz), offset: angle(Math.atan2(dz, dx) - this.heading) };
  }

  updateIr() {
    this.ir.fill(0);
    const directions = [-44, 0, 44];
    const halfWidths = [51, 14, 51];
    const originX = this.x + sensorOffset * Math.cos(this.heading);
    const originZ = this.z + sensorOffset * Math.sin(this.heading);
    for (const fire of this.fires) {
      if (!fire.active) continue;
      const { range, offset } = this.bearingTo(fire, sensorOffset);
      const ray = this.heading + offset;
      const dx = Math.cos(ray);
      const dz = Math.sin(ray);
      if (this.obstacles.some((object) => circleRange(originX, originZ, dx, dz, object) < range) ||
          this.fires.some((stand) => !stand.active && circleRange(originX, originZ, dx, dz, stand, 3) < range)) continue;
      for (let index = 0; index < 3; index++) {
        const error = Math.abs(angle(offset - directions[index] * radians)) / (halfWidths[index] * radians);
        const forwardFactor = 1 - 0.43 * Math.abs(offset) / (95 * radians);
        const sensorFactor = index === 1 ? 1 - 0.26 * error : forwardFactor;
        const reading = error >= 1 || range > 139 ? 0 : Math.round(1023 * sensorFactor * (1 - 0.13 * range / 139));
        this.ir[index] = Math.max(this.ir[index], reading);
      }
    }
    for (let index = 0; index < 3; index++) this.adc.channelValues[index] = this.ir[index] * 5 / 1024;
  }

  measureAhead() {
    const x = this.x + sensorOffset * Math.cos(this.heading);
    const z = this.z + sensorOffset * Math.sin(this.heading);
    let range = Infinity;
    let target = null;
    for (let degrees = -18; degrees <= 18; degrees += 3) {
      const heading = this.heading + degrees * radians;
      const dx = Math.cos(heading);
      const dz = Math.sin(heading);
      const wallX = dx === 0 ? Infinity : (Math.sign(dx) * width / 2 - x) / dx;
      const wallZ = dz === 0 ? Infinity : (Math.sign(dz) * depth / 2 - z) / dz;
      const wall = Math.min(wallX, wallZ);
      if (wall < range) {
        range = wall;
        target = 'Wall';
      }
      for (const object of this.obstacles) {
        const hit = circleRange(x, z, dx, dz, object);
        if (hit < range) {
          range = hit;
          target = 'Solid obstacle';
        }
      }
    }
    for (const fire of this.fires) {
      const candle = this.bearingTo(fire, sensorOffset);
      if (Math.abs(candle.offset) < 19 * radians && candle.range - 3.3 < range) {
        range = candle.range - 3.3;
        target = 'Candle stand';
      }
    }
    // Include geometry in the path of the chassis, even beside the center ray.
    const dx = Math.cos(this.heading);
    const dz = Math.sin(this.heading);
    const noseMargin = robotRadius - sensorOffset;
    const wallX = dx === 0 ? Infinity : (Math.sign(dx) * (width / 2 - robotRadius) - this.x) / dx;
    const wallZ = dz === 0 ? Infinity : (Math.sign(dz) * (depth / 2 - robotRadius) - this.z) / dz;
    const wallClearance = Math.min(wallX, wallZ) + noseMargin;
    if (wallClearance < range) {
      range = wallClearance;
      target = 'Wall';
    }
    for (const [objects, label] of [[this.obstacles, 'Solid obstacle'], [this.fires, 'Candle stand']]) {
      for (const object of objects) {
        const clearance = circleRange(this.x, this.z, dx, dz, object, robotRadius) + noseMargin;
        if (clearance < range) {
          range = clearance;
          target = label;
        }
      }
    }
    this.distance = range <= 400 ? Math.max(2, range) : null;
    this.echoTarget = this.distance === null ? null : target;
  }

  handleTrigger(high) {
    if (high) {
      this.triggerStartedAt = this.cpu.cycles;
      return;
    }
    if (this.triggerStartedAt === null || this.cpu.cycles - this.triggerStartedAt < 8 * 16) return;
    this.triggerStartedAt = null;
    this.measureAhead();
    if (this.distance === null) return;
    const pulseCycles = Math.round(this.distance * 58 * 16);
    this.cpu.addClockEvent(() => {
      this.portB.setPin(4, true);
      this.cpu.addClockEvent(() => this.portB.setPin(4, false), pulseCycles);
    }, 220 * 16);
  }

  step() {
    this.updateIr();
    const end = this.cpu.cycles + intervalMs * 16000;
    while (this.cpu.cycles < end) {
      avrInstruction(this.cpu);
      this.cpu.tick();
    }
    const isHigh = (port, pin) => port.pinState(pin) === PinState.High;
    const compareModes = this.cpu.data[timer0Config.TCCRA];
    // Read the two Timer0 duty commands, rather than sampling partial PWM periods.
    const leftDuty = compareModes & 0x20 ? this.cpu.data[timer0Config.OCRB] / 255 : Number(isHigh(this.portD, 5));
    const rightDuty = compareModes & 0x80 ? this.cpu.data[timer0Config.OCRA] / 255 : Number(isHigh(this.portD, 6));
    this.left = leftDuty * (Number(isHigh(this.portD, 7)) - Number(isHigh(this.portB, 0)));
    this.right = rightDuty * (Number(isHigh(this.portB, 1)) - Number(isHigh(this.portB, 2)));
    this.fan = isHigh(this.portD, 3);
    this.move();
    this.updateFire();
    this.time += intervalMs;
  }

  move() {
    const stepDistance = fullSpeedCmPerSecond * intervalMs / 1000;
    const turn = (this.left - this.right) * stepDistance / wheelSpacing;
    const distance = (this.left + this.right) * 0.5 * stepDistance;
    const proposedX = this.x + Math.cos(this.heading + turn * 0.5) * distance;
    const proposedZ = this.z + Math.sin(this.heading + turn * 0.5) * distance;
    const limitX = width / 2 - robotRadius;
    const limitZ = depth / 2 - robotRadius;
    if (turn !== 0) this.heading = angle(this.heading + turn);
    this.bumper = Math.abs(proposedX) > limitX || Math.abs(proposedZ) > limitZ ||
      this.obstacles.some((object) => Math.hypot(proposedX - object.x, proposedZ - object.z) < robotRadius + object.radius) ||
      this.fires.some((fire) => Math.hypot(proposedX - fire.x, proposedZ - fire.z) < robotRadius + fire.radius);
    if (!this.bumper) {
      this.x = proposedX;
      this.z = proposedZ;
    }
  }

  updateFire() {
    for (const [index, fire] of this.fires.entries()) {
      if (!fire.active) continue;
      const { range, offset } = this.bearingTo(fire, sensorOffset);
      if (this.fan && range < 31 && Math.abs(offset) < 26 * radians) {
        fire.exposure += intervalMs;
        if (fire.exposure >= 950 + fire.kind * 230) {
          fire.active = false;
          this.events.push({ time: this.time, label: `Fire ${index + 1} extinguished` });
        }
      } else {
        fire.exposure = Math.max(0, fire.exposure - intervalMs * 0.25);
      }
    }
  }
}
