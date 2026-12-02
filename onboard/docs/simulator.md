# Run the local simulator

Run `mise run onboard:sim` at the repository root. On first use the task downloads the official BUSY emulator at v0.1.0-beta.8 and checks its Git revision. It starts the bundled WebAssembly firmware 1.5.1 on loopback. The emulator checkout and its persistent device state live in the ignored `onboard/.cache/` folder. Leave this terminal open while developing.

| Address | Purpose |
| --- | --- |
| [Device body](http://127.0.0.1:8640/emulator) | Interactive front and back displays, input controls and app console |
| [Local web interface](http://127.0.0.1:8640/) | Manage the simulated device and its installed apps |
| [API version](http://127.0.0.1:8640/api/version) | Check that the device API is listening on the intended port |

Run `mise run onboard:dev counter` in another terminal. In the simulator window select **3D** and use the **Front**, **Back**, **Top**, and **Side** camera controls. The 3D renderer needs WebGL2. The **2D** view has a device shell and dedicated wheel and Back controls. Use the left and right arrow keys to turn the wheel, Enter for OK, and Escape for Back. Click the device area first if a text field has focus.

![Wheel Counter selected in the Apps menu on the simulated BUSY Bar body](simulator.jpg)

Turn the wheel twice and check the number on the front. Press Back, select Wheel Counter in Apps and start it again. The saved number should reappear. Save a change to the source to rebuild and relaunch. Watch the app console for exceptions. For readable bundled code, build from the app directory with `npm run build -- --no-minify`.

The underlying source command is `node packages/server/index.mjs --firmware 1.5.1 --port 8640 --data <device-state-directory>` from the pinned emulator checkout. Ctrl-C stops it. The next run reuses stored apps and settings. If the port is occupied, check which simulator is running before starting another. The repository's existing port-8080 preview workflow is for host-driven display apps.

For a desktop window, install the official emulator for your OS and select firmware 1.5.1. Use one emulator on port 8640 at a time. The packaged desktop app maintains its own device state. Remote services, network timing and hardware audio can behave differently on a real bar. [Emulator releases](https://github.com/busy-app/busybar-emulator/releases) · [Documented hardware differences](https://github.com/busy-app/busybar-emulator/blob/v0.1.0-beta.8/public-docs/differences.md)
