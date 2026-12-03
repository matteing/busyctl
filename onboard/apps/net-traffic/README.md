# Jam Net Traffic

Open **Apps → Jam Net Traffic → Settings → Device** on the bar’s web interface. Choose **Custom relay** and enter another reachable `host:port` to change machines. The dial picks up saved changes during polling.

Each relay serves one machine. On the relay host run `JAM_KEY_FILE=/path/to/machine-read-key jam bar --strawberry https://your-strawberry-host --listen USB_IP:8792`. Use a separate port and machine-scoped reader key per additional machine. The relay exposes unauthenticated rates on its listening interface. Bind it to the BUSY USB interface for a private link. Keys stay on the relay host.

The firmware stores picker options in the installed app package. To give several machines names in the picker, generate a local schema from this app directory, then package and install it through the normal busyctl onboard workflow. The first device is the default for a fresh install.

```sh
node devices.mjs 'Studio=usb.example:8792' 'Laptop=usb.example:8793' > settings.local.json
mv settings.local.json src/appmeta/settings.json
mise run onboard:pack net-traffic
```

The gauge, animations and artwork come from [mrlunev/busybar-net-traffic](https://github.com/mrlunev/busybar-net-traffic/tree/3e6fc3f217866f6f2e12f565e2d036dfe18dbeb4), distributed under the included MIT license.
