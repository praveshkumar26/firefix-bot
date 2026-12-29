import assert from 'node:assert/strict';
import {Simulation} from '../engine.mjs';
const sim = new Simulation(314159, {candles:false});
const sweeps = [];
let segment, previous = '';
let backup = false;
while (sim.time < 32000) {
  const heading = sim.heading;
  sim.step();
  assert(!sim.fan && !sim.bumper);
  if (sim.firmwareMode !== previous) {
    if (segment && Math.abs(segment.degrees)>30) sweeps.push(segment.degrees);
    previous = sim.firmwareMode;
    segment = previous === 'Scanning a different direction' ? {degrees:0} : null;
  }
  if (segment) {
    const change = sim.heading-heading;
    segment.degrees += Math.atan2(Math.sin(change),Math.cos(change))*180/Math.PI;
  }
  backup ||= sim.firmwareMode === 'Backing up to vary the search' && sim.left < 0 && sim.right < 0;
}
assert(new Set(sweeps.map(x=>Math.round(x/5))).size >= 3);
assert(backup);
console.log('Varied turns:', sweeps.map(x=>Math.round(x)).join(', '), 'backup observed:', backup);
