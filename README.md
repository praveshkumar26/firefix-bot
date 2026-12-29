# FireFix Bot

This project pairs an Arduino Uno candle-extinguishing robot with a 3D browser simulator. The simulator runs the compiled sketch in an AVR emulator. [Project review, parts list, and wiring](PROJECT.md)

![Top-down simulation replay showing FireFix Bot approaching and extinguishing candles](docs/demo.gif)

The demo is a replay of the simulated Arduino run on layout `314159`. The green outline shows the robot, and the lines in front of it show when the fan is on.

## Run the simulator

Install Node.js 20 or newer with npm, then run:

```sh
git clone https://github.com/praveshkumar26/firefix-bot.git
cd firefix-bot
npm ci
npm test
npm run build
```

Open the generated **Fire Robot Simulation.html** in a browser with WebGL 2. The HTML can run locally without an internet connection. Select **No candles** to watch roaming or **Six candles** to watch flame tracking, then press **Start simulation**. **Randomize fires** changes the candle layout. To replay a layout, append `?scenario=candles&seed=314159` to the page address, replacing `314159` with the displayed layout number.

The checked-in `firmware.hex` lets you start without Arduino hardware or Arduino CLI. The automated checks exercise varied turns and short backups in a seeded arena, wall and post avoidance, and the complete fan cycle for a candle on either side. These are simulation checks. The model uses simplified sensing and traction, and a front-facing ultrasonic sensor gives the physical robot no rear distance readings.

## Rebuild the firmware

Install Arduino CLI and make `arduino-cli` available on your command path. Install the pinned AVR core, then compile, test, and rebuild the browser file:

```sh
arduino-cli core update-index
arduino-cli core install arduino:avr@1.8.8
npm run firmware
npm test
npm run build
```

`npm run firmware` compiles `firmware/SimpleFireRobot/SimpleFireRobot.ino` for `arduino:avr:uno` and refreshes `firmware.hex` using the image without the bootloader. An `ARDUINO_CLI` environment variable can point to an Arduino CLI executable outside your command path. To run the sketch on hardware, open the `.ino` in the Arduino IDE, select **Arduino Uno**, and check the [wiring and calibration notes](PROJECT.md).

## Where to make changes

| File | Responsibility |
| --- | --- |
| `firmware/SimpleFireRobot/SimpleFireRobot.ino` | Roaming, flame tracking, obstacle avoidance, and fan control |
| `engine.mjs` | AVR emulator, sensor readings, wheel motion, and arena collisions |
| `app.mjs`, `page.html` | 3D rendering, controls, and telemetry |
| `tests/` | Repeatable scenarios and expected behavior |
| `build.mjs` | Packages the browser app into one standalone HTML file |

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow. Project licensing is pending a decision by the project owner.
