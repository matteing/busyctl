# Package and install an app

From a prepared checkout, run:

```sh
mise run onboard:pack counter
```

The task type-checks the app, runs `busy-cli build`, lists the archive contents and prints the path. Wheel Counter produces `onboard/apps/counter/dist/app.busyctl.counter.tgz`. Inspect the manifest directly:

```sh
archive=onboard/apps/counter/dist/app.busyctl.counter.tgz
tar -tzf "$archive"
tar -xOzf "$archive" app.busyctl.counter/appmeta/manifest.json
```

| Source in the app | Path inside the gzip-compressed tar archive |
| --- | --- |
| `src/appmeta/manifest.json` | `app.busyctl.counter/appmeta/manifest.json` |
| `src/main.ts` | `app.busyctl.counter/scripts/main.js` |

The archive has one top-level folder named for the app ID. Use a stable ID of up to 32 ASCII letters, digits, dots, hyphens or underscores; start with a letter, digit or underscore. Set the app release in `version` and the minimum HTTP API in `api_version`. Optional `settings.json`, `icon_front_8x8.png` and `icon_back_11x11.png` go alongside the manifest. The front icon is 8×8 with transparency and the back icon is 11×11 single gray with transparency. Put app assets under the app's source tree and inspect the built archive to confirm their deployed paths. The firmware enumerates installed apps under `/ext/user_assets/<id>/`. [Application layout and schemas](https://developer.busy.app/javascript-applications.html)

## Install the exact archive you tested

Use the same file for both targets. From the repository root:

```sh
archive=onboard/apps/counter/dist/app.busyctl.counter.tgz
mise run onboard:deploy "$archive" --addr 127.0.0.1:8640
mise run onboard:deploy "$archive" --addr 10.0.4.20
```

Deployment installs the archive. On the device, move the selector to **Apps**, select **Wheel Counter**, then **Start**. Alternatively use the local web interface's **Apps** tab to install a .tgz and launch it there. With the SDK installed, the equivalent host commands from the onboard directory are:

```sh
npm exec -- busy-cli app install apps/counter/dist/app.busyctl.counter.tgz --addr 10.0.4.20
npm exec -- busy-cli app run app.busyctl.counter --addr 10.0.4.20
```

USB uses the device address directly. For Wi-Fi, enable HTTP API access on the bar and pass its LAN address and, if enabled, its HTTP API password using the CLI's `--password` option. For an incompatible-app message, compare the manifest's minimum with `GET /api/version`. For startup errors, rebuild with `--no-minify` and inspect the app console or the device log. Every branch push and pull request builds an individual installable .tgz artifact for each app. Tagged GitHub Releases include the .tgz files alongside the CLI archives. [Official install workflow](https://docs.busy.app/bar/dev/js-apps/build)
