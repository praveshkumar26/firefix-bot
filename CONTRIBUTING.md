# Contributing

1. Fork the repository if you plan to propose changes, then clone your fork and create a branch. Follow the [setup instructions](README.md#run-the-simulator) and run `npm test` before editing.
2. Put firmware changes in the `.ino` file, arena or sensor changes in `engine.mjs`, and display changes in `app.mjs` or `page.html`. Rebuild `firmware.hex` whenever you change the sketch.
3. Run `npm test` and `npm run build`. If the change affects the browser, try the relevant scenario in the generated HTML. Keep the setup and wiring notes current when changing dependencies or pins.
4. Push your branch to your fork and open a pull request against `main`. Include the layout number or the checks that reproduce your result.

For a behavior report, include the arena type, the layout number from the simulation, expected behavior, and what happened. Include the relevant IR readings, distance, or fan state when they help explain the issue. Say whether the result came from the simulator or the physical robot. For a change proposal, describe the behavior you're changing and the checks you ran.

Keep generated HTML, `.build/`, and `node_modules/` out of version control. The checked-in HEX is the firmware fixture that the tests and browser build use, so include it with sketch changes. Update `package-lock.json` when changing JavaScript dependencies.
