import { execFileSync } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const cli = process.env.ARDUINO_CLI || 'arduino-cli';
const output = resolve('.build', 'firmware');
await mkdir(output, { recursive: true });
execFileSync(cli, [
  'compile', '--fqbn', 'arduino:avr:uno', '--build-path', output,
  resolve('firmware', 'SimpleFireRobot'),
], { stdio: 'inherit' });
await copyFile(resolve(output, 'SimpleFireRobot.ino.hex'), resolve('firmware.hex'));
