import assert from 'node:assert/strict';
import { Simulation } from '../engine.mjs';

for (const wall of [false, true]) {
  const sim = new Simulation(314159, { candles: false });
  sim.obstacles = wall ? [] : [{ x: 35, z: 0, radius: 7 }];
  if (wall) sim.x = Simulation.width / 2 - 30;
  let reversed = false, turned = false;
  while (sim.time < 2000) {
    sim.step();
    assert(!sim.bumper && !sim.fan);
    reversed ||= sim.firmwareMode === 'Backing away from obstacle' && sim.left < 0 && sim.right < 0;
    turned ||= reversed && sim.firmwareMode === 'Turning to rescan' && sim.left * sim.right < 0;
    if (turned && sim.firmwareMode === 'Roaming and scanning') break;
  }
  assert(reversed && turned && sim.firmwareMode === 'Roaming and scanning');
}
for (const side of [-1, 1]) {
  const sim = new Simulation(314159, { candles: false });
  sim.fires = [{ x: 67, z: side * 35, radius: 5.6, active: true, exposure: 0, kind: 0 }];
  let turned = false, approached = false, fanOn = false;
  let pauseFrames = 0;
  while (sim.time < 10000 && !(sim.extinguished && !sim.fan && sim.firmwareMode === 'Scanning 180 degrees')) {
    sim.step();
    turned ||= side * (sim.left - sim.right) > 0;
    approached ||= sim.firmwareMode === 'Approaching flame' && sim.left > 0 && sim.left === sim.right;
    if (sim.fan) {
      fanOn = true;
      assert(sim.left === 0 && sim.right === 0 && sim.distance <= 18.1);
    }
    if (sim.firmwareMode === 'Pausing after flame clears') {
      assert(!sim.fan && sim.left === 0 && sim.right === 0);
      pauseFrames++;
    }
  }
  assert(turned && approached && fanOn && pauseFrames >= 290 && sim.extinguished === 1 && !sim.fan && sim.firmwareMode === 'Scanning 180 degrees');
}
console.log(`Verified both flame approaches, fan cycle, and wall/post avoidance.`);
