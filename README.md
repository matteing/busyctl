# BUSY Bar apps

| Where the code runs | Start here |
| --- | --- |
| **On your computer.** Stream Apple Music, Minecraft, clock, Codex usage, or Muni updates to the bar over HTTP. | [Install busyctl and run a host-driven app](busyctl/README.md) |
| **On the BUSY Bar.** Build a JavaScript app, try it in the interactive device body, then install it in the Apps menu. | [Build an onboard app](onboard/README.md) |

## Develop from a checkout

Install [mise](https://mise.jdx.dev/getting-started.html). From the repository root:

```sh
mise trust
mise install
mise run check
mise run build
```

The Go module and CLI binary live under `busyctl/`. The Node workspace, lockfile and app packages live under `onboard/`. Run `mise tasks` to list the entry points. See [Contributing](CONTRIBUTING.md) for checks and release tags.
