# Build an onboard app

Wheel Counter runs inside the bar. Turn its wheel to change a number on the front display. The back display shows the control hint. A short Back saves the count and closes the app. Start it again to resume.

From the repository root, with mise installed:

```sh
mise trust
mise install
mise run onboard:setup
mise run onboard:sim
```

Leave the simulator running. In a second terminal at the same root:

```sh
mise run onboard:dev counter
```

Open [the simulator window](http://127.0.0.1:8640/emulator). Select **3D** to see the body shell. Edit the hint in [main.ts](apps/counter/src/main.ts) and save. The development task type-checks, rebuilds, installs and launches the app on loopback. Ctrl-C stops the watcher.

## How the counter works

1. The firmware reads [the manifest](apps/counter/src/appmeta/manifest.json) and starts the bundled JavaScript. Node, TypeScript and the BUSY CLI run on the development computer.
2. The app reads its previous count from `localStorage`. It sends a JSON frame to `POST http://localhost/api/display/draw`. Inside the app, localhost is the bar. The draw request uses the manifest ID for ownership and stable element IDs to update each display.
3. `listen("input", handler)` keeps the app alive. Each encoder event carries a signed delta. If a draw is in flight, the next draw uses the latest count. This keeps wheel input responsive when the bar processes requests slowly.
4. A short Back writes the count and detaches the listener. When pending work finishes the runtime exits. Holding Back force-quits, bypassing the save handler.

## Add another app

```sh
mise run onboard:new my-clock
mise run onboard:dev my-clock
mise run onboard:pack my-clock
```

The first task starts the official generator under `onboard/apps/`. Choose an author, a permanent ID such as `app.yourname.my_clock`, a display name, and a minimum HTTP API version. The onboard workspace uses one lockfile and installs app dependencies locally so the upstream builder can find each app’s font maps. Commit the app source and updated workspace lockfile. Each app owns its manifest version and can be packaged independently.

- [Runtime and HTTP API reference](docs/runtime-api.md)
- [Run the simulator and operate the body shell](docs/simulator.md)
- [Inspect a package and install it on hardware](docs/packaging.md)

## Muni Arrivals

Install Muni Arrivals, then open its settings in the bar’s Apps web console. Enter a Jam key with `muni:read` and a grant for the commute. Choose **Work** or **Home** under **Starting direction**. These select Jam’s **To work** and **To home** boards (also accepts **Work** and **Home** labels). Give the reader key a grant for each direction you use. Save and launch the app. Upgrading from the stop-code version requires this one-time setup.

Each front row follows the CLI layout: line badge, destination, right-aligned ETA. A single leg is centered; two legs appear in transfer order. **Now** pulses in the final minute. With no upcoming train, the row shows the stop and **Zzz**. **…** means waiting and **old** means the feed is stale (45 seconds since its last success). Turn the wheel clockwise for Home or counterclockwise for Work. The rear identifies the selected trip. OK refreshes and Back exits.

The app reads `GET /v1/muni/commutes` and `GET /v1/muni/commutes/{id}/arrivals` from Strawberry over HTTPS using the `items` collection. It refreshes every 15 seconds and updates the countdown between requests. The key lives in the device settings. Use `mise run onboard:dev muni` for the simulator or `mise run onboard:pack muni` to build the installable archive.

## Jam Music

Install the Jam Music package from the bar’s Apps web console. Open its settings, paste a Jam key with the Music website reader role into **Jam reader key**, choose **Titles** or **Visualizer**, save, and launch the app. Relaunch after editing the settings. OK switches views for the current session. A short Back exits.

The app polls `GET /v1/music/playback?view=compact` every ten seconds. While playing, it scrolls titles or shows the native 55×14 spectrum beside the 14×14 album cover. Titles follow the CLI’s six-second title scroll, three-second rest, six-second artist scroll and three-second rest. Pausing holds the selected view and track in grayscale. The visualizer freezes its frame and resumes from that point. The spectrum is a deterministic album-colored animation. Track changes swap the cover and content together. While artwork is loading or unavailable the cover area stays clear, the rear screen reports its status, and the app retries. The firmware plays the bundled 90-frame animation at 15 fps over colors sampled from the album. On a healthy cold start with recent listening history, the front shows the last track in grayscale. An empty healthy feed leaves the front blank and reports **Idle** on the rear. In Titles, setup, authentication, network, and Jam sync errors scroll across the front in gray and appear on the rear. Visualizer holds the last cover and spectrum in grayscale during errors and stays idle if it has no track yet. A successful poll clears the error.

Run `mise run onboard:dev music` against the simulator or `mise run onboard:pack music` to produce `onboard/apps/music/dist/app.busyctl.music.tgz`. Simulator and hardware settings are independent. The package contains an empty key field. Jam’s matching `/v1/music/bar-scene?track_id=…` endpoint uses the Go renderer in `busyctl/cmd/jam-render`.

## Twitter Followers

Twitter Followers tracks **@matteing** using the public FxTwitter profile endpoint. The front shows a blue bird, floating gold favorite stars and a compact follower count. Each successful refresh compares the exact count with the previous reading. A green up arrow marks a net gain, a coral down arrow marks a net loss, and a blue dash marks an unchanged count. The back shows the exact count, signed change and refresh status. Press **OK** to refresh. The app refreshes every five minutes and retries after 30 seconds if the profile is unavailable. A dim count is the last successful reading saved on the bar.

Run `mise run onboard:dev twitter` for the simulator or `mise run onboard:pack twitter` to build `app.busyctl.twitter.tgz`. No login or API key is needed.

## Jam Net Traffic

Display one machine’s live network rates and switch sources in the app’s Device setting. See the [relay and picker setup](apps/net-traffic/README.md).
