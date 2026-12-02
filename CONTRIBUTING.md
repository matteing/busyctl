# Contributing

Thanks for helping improve busyctl and its BUSY Bar apps.

## Development

Run these tasks from the repository root:

```sh
mise install
mise run check
mise run build
```

Run raw Go commands from `busyctl/`. Use `mise run cli:check` for Go-only changes and `mise run onboard:check` for the JavaScript workspace. See [onboard development](onboard/README.md) for the edit/run loop.

Keep pull requests focused and include tests for new behavior. Run `gofmt` on
changed Go files before opening a pull request.

### Codex workflows

Codex automatically discovers the repository-local skills for the
[BUSY Bar emulator workflow](.agents/skills/busybar-emulator/SKILL.md) and the
[canonical README screenshot workflow](.agents/skills/busybar-screenshots/SKILL.md).
Use them when developing or visually documenting an app so emulator safety,
deterministic fixtures, transparent shell treatment, and cleanup stay
consistent.

## Releases

The CLI module path is `github.com/matteing/busyctl/busyctl`. After merging, tag the same release commit twice. The nested tag lets Go resolve the module; the root tag drives GoReleaser. For example, for release 0.3.0:

```sh
git tag -a busyctl/v0.3.0 -m 'Go module v0.3.0'
git tag -a v0.3.0 -m 'busyctl v0.3.0'
git push --atomic origin busyctl/v0.3.0 v0.3.0
```

After publication, install the new module with `go install github.com/matteing/busyctl/busyctl/cmd/busyctl@latest`. Earlier releases use the historical module path. From a checkout, `cd busyctl && go install ./cmd/busyctl` works before publication. Run a local archive check with `goreleaser release --snapshot --clean` from `busyctl/`. Onboard app versions come from their individual manifests.

## Reporting bugs

Open a GitHub issue with the macOS version, BUSY Bar connection
type, steps to reproduce, and any relevant terminal output. Remove device API
tokens and other private information before posting logs.

By contributing, you agree that your contributions will be licensed under the
MIT License.
