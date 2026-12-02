# Onboard JavaScript API

This reference targets firmware **1.5.1**, HTTP API **27.16.0**, and emulator **v0.1.0-beta.8**. On a connected bar, read `GET /api/status/firmware` for the release and `GET /api/version` for the HTTP contract. The counter was exercised on both targets. The inventory below comes from the tagged firmware registrations and matching OpenAPI description. [Firmware 1.5.1](https://github.com/busy-app/busybar-firmware/tree/1.5.1) · [HTTP request and response schemas](https://github.com/busy-app/busybar-emulator/blob/v0.1.0-beta.8/packages/engine/build/1.5.1/docs/openapi.yaml)

## Runtime bindings

JerryScript executes the built entry script. Timers, an input subscription and active fetch work can keep it running after top-level code returns. Release them to finish. The default heap is 128 KiB; the manifest accepts `heap_size_kib` from 1 to 512. Individual scripts have a 250 KiB size limit. TypeScript's DOM declarations are a compile-time convenience; the following bindings describe the device. [JS runner](https://github.com/busy-app/busybar-firmware/tree/1.5.1/applications/services/js_runner) · [Manifest reader](https://github.com/busy-app/busybar-firmware/blob/1.5.1/lib/js_app/js_app_manifest.c)

| Call | Behavior on the device |
| --- | --- |
| `listen("input", handler) → unbind` | One handler at a time. Invoke the returned function to detach. For the wheel, read `key: "encoder"`, an action of `clockwise` or `counterclockwise`, and signed `delta`. For buttons, keys are `ok`, `back`, or `start`; actions are `press`, `release`, `short`, `long`, and `repeat`. A long Back is reserved for force-quit. |
| `setTimeout(fn, ms)`, `setInterval(fn, ms)` | Return a numeric timer ID. The minimum delay is 10 ms. Call `clearTimeout(id)` or `clearInterval(id)` during shutdown. |
| `localStorage` | App-scoped string values. Use `getItem(key)`, `setItem(key, value)`, `removeItem(key)`, `clear()`, `key(index)`, and `length`. Save at meaningful checkpoints; each update rewrites the store. |
| `console.log/info/warn/error(...values)` | Send output to the app log. Use the emulator console while iterating. |
| `fetch(urlOrRequest, init?) → Promise<Response>` | Use absolute HTTP(S) URLs. The device API is at `http://localhost/api/` and needs no token from the app. External requests require Wi-Fi. Check `response.ok` or `status` for HTTP failures and catch the rejected promise for transport failures. |
| `Request`, `Response`, `Headers`, `URL` | Construct a request with a URL and options such as method, headers and body. A fetched response has status, statusText, ok, url, type, headers and body. Headers support get, set, has, forEach, keys, values, entries and iteration. URL parses absolute URLs and exposes read-only components and toString(). |
| Response body | Consume once with `text()`, `json()`, `bytes()` or `arrayBuffer()`. A streamed body supports async iteration, cancellation and `getReader().read()`. The firmware rejects `blob()` and `formData()` as unimplemented. |
| Compatibility constructors | `AbortController`, `DOMException` and `FormData` are stubs in this firmware. A successfully constructed object does not establish support for browser cancellation or multipart upload. |

SDK helpers such as `device.DisplayDraw(...)` call the HTTP API. Layout helpers such as `render(...)` from `@busy-app/busy-lib` produce draw elements in application code. The sample uses the runtime's own fetch and listen functions so its device dependencies are visible in one file. [Upstream app walkthrough](https://docs.busy.app/bar/dev/js-apps/build)

## HTTP methods available to an onboard app

The table intersects the firmware's JS allowlist with registered routes. Paths below are relative to `http://localhost/api/`. The input column names query parameters and request-body schema types. The success column names the response schema or media type. Full fields, ranges and error bodies are in the versioned schema. Installation, launch, screen capture, and simulated input are host-side operations. [Firmware allowlist](https://github.com/busy-app/busybar-firmware/blob/1.5.1/applications/services/web_server/http_api/api_root.c) · [OpenAPI schemas](https://github.com/busy-app/busybar-emulator/blob/v0.1.0-beta.8/packages/engine/build/1.5.1/docs/openapi.yaml)

| Method and path | Purpose | Input | Success |
| --- | --- | --- | --- |
| `GET apps/settings` | Get application settings | app_id | AppSettingsDocument |
| `POST display/draw` | Draw on display | DisplayElements | SuccessResponse |
| `DELETE display/draw` | Clear display | application_name, DeletionParameters | SuccessResponse |
| `POST audio/play` | Play audio file | PlayAudio | SuccessResponse |
| `DELETE audio/play` | Stop audio playback | — | SuccessResponse |
| `GET busy/snapshot` | Get BUSY timer snapshot | — | BusySnapshot |
| `PUT busy/snapshot` | Set BUSY timer snapshot | BusySnapshot | SuccessResponse |
| `GET busy/profiles/{slot}` | Get BUSY timer profile | slot | BusyProfile |
| `PUT busy/profiles/{slot}` | Set BUSY timer profile | slot, BusyProfile | SuccessResponse |
| `GET access` | Get HTTP API access over Wi-Fi configuration | — | HttpAccessInfo |
| `GET name` | Get current device name | — | NameInfo |
| `GET display/brightness` | Get display brightness | — | DisplayBrightnessInfo |
| `POST display/brightness` | Set display brightness | value | SuccessResponse |
| `GET audio/volume` | Get audio volume | — | AudioVolumeInfo |
| `POST audio/volume` | Set audio volume | volume, silent | SuccessResponse |
| `POST storage/write` | Upload file to internal storage | path, append, application/octet-stream | SuccessResponse |
| `GET storage/read` | Download file from internal storage | path | application/octet-stream |
| `GET storage/list` | List files on internal storage | path | StorageList |
| `DELETE storage/remove` | Remove a file on internal storage | path | SuccessResponse |
| `POST storage/mkdir` | Create a directory on internal storage | path | SuccessResponse |
| `POST storage/rename` | Rename/move a file | path, new_path | SuccessResponse |
| `GET storage/status` | Show storage usage | — | StorageStatus |
| `GET version` | Get API version information | — | VersionInfo |
| `GET transport` | Get device network connection info | — | NetworkInterfaceInfo |
| `GET status` | Get device status | — | Status |
| `GET status/device` | Get device info | — | StatusDevice |
| `GET status/firmware` | Get firmware info | — | StatusFirmware |
| `GET status/system` | Get system status | — | StatusSystem |
| `GET status/power` | Get power status | — | StatusPower |
| `GET time` | Get current timestamp with timezone | — | TimestampInfo |
| `GET time/timezone` | Get timezone | — | TimezoneInfo |
| `GET time/tzlist` | Get list of supported time zones | — | TimezoneListResponse |
| `GET wifi/status` | Get Wi-Fi connection status | — | StatusResponse |

### Settings, persistence and rendering

Read `apps/settings?app_id=<your-manifest-id>` for your own app's schema version and values. Declare user preferences in `src/appmeta/settings.json` with `format_version: 1`, a numeric `version` and a `fields` object. Each field needs its type, label and type-specific properties. Types are boolean, integer, string, enum, color, time, geolocation and group. For example, a field with `{"type":"integer","label":"Step","default":1,"min":1,"max":10,"step":1}` creates an editable increment. The firmware supplies the settings UI; increasing the schema version discards previously stored values. The web interface supports all field types. [Settings schema](https://developer.busy.app/javascript-applications.html)

Use a path under `/ext/data` when calling storage routes from onboard JS. The launcher maps that virtual directory to the current app's data. Use localStorage for small state such as the saved counter and storage/read or storage/write for files. Installed app assets have a separate lifetime. [Storage mapping](https://github.com/busy-app/busybar-firmware/blob/1.5.1/applications/system/js_app_launcher/js_app_launcher_api.c)

Pass the app ID as `application_name` in display requests. Place elements on the 72×16 front display or use `display: "back"` for the 160×80 rear display. Batch changed elements into one draw, keep at most one request in flight, and inspect 409 responses when another display owner has priority. To play audio, POST a packaged sound asset according to the PlayAudio schema and DELETE audio/play during cleanup. [Counter draw implementation](../apps/counter/src/main.ts)
