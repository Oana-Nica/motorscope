# MotorScope

MotorScope is a React and TypeScript dashboard for investigating faults and energy losses across 600 industrial motors at six sites. A local Node.js simulator supplies all equipment, telemetry and forecasts. The project contains no customer data.

![Fleet overview with one-minute sensor traces](docs/fleet.png)

## Run locally

Use Node.js 24 or newer and npm. Run these commands from the project root.

```sh
npm ci
npm run demo
```

Open [MotorScope](http://localhost:5173) and select **Sign in → Demo engineer**. The simulator uses port 4000. Use `npm run dev` instead of `npm run demo` for hot reload. Run only one of those commands at a time. Both modes need the simulator, so serving the static build alone will leave sign-in and telemetry unavailable.

The demo provider lets anyone choose a role. Use only simulated data. Anyone with the demo URL can select a demo role. An operator can view the Eastfield site only. Engineers and administrators have access to all six sites. Sessions last 30 minutes. Restarting the simulator clears sessions and fault history.

## Render demo

The included `render.yaml` defines a single free Node web service. Connect this repository to a Render Blueprint, review its plan and use the generated HTTPS URL. The build command is `npm ci --include=dev && npm run build`. The start command is `npm start`. Render provides the port and external URL. The same process serves the client, mock identity provider, REST endpoints and WebSocket. The health endpoint is `/healthz`.

This is a public sandbox for synthetic data. Fault injections and alert acknowledgments affect the shared simulator. Simulated connection loss and session expiration are scoped to the current session. A restart clears in-memory state. For interviews, keep a local copy running as a backup.

## A quick tour

1. Sort **Winding °C** to find hot motors. Select the eye icon to preview a motor and its last minute of readings. Press ← or → to step through this page and Escape to return to the row. Open **Columns** to change the sensors and row density. This browser remembers the layout.
2. Check two motors and choose **Compare motors**. Select a motor in the chart legend to highlight its line. Change the measurement, switch time ranges and expand the chart. Live values update independently of the historical chart, which refreshes every 15 seconds.
3. Open [motor 1](http://localhost:5173/equipment/1?metrics=unbalance,temperature&range=15m) and select **Stator fault**. Watch the current unbalance and temperature traces for 45 seconds. Select **Stator** on the drive train to see the associated charts. A short simulation affects readings and alerts. The separate forecast comes from a longer simulated fault cycle.
4. Choose **100,000 samples** and drag across a spike to inspect a smaller time window. Press Escape during a drag to cancel.
5. Under **Demo**, choose **Drop connection for 8 s**. Only the current session disconnects. Wait for recovery and check the timestamps. Connection retries use backoff, so recovery can take longer than eight seconds.
6. Filter the fleet to one site and export CSV. The download includes all matching pages, all nine sensors, UTC timestamps and data quality. Hiding a column only changes the screen.
7. Open **Energy** and switch to **Last 7 days**. Use the peak and average controls to inspect the demand curve for one site.

8. Open **Maintenance**, select a developing fault and check the forecast against the last 24 hours with **Inspect motor trends**.

On the [voltage and temperature chart](http://localhost:5173/equipment/1?metrics=voltage,temperature), select either legend button to emphasize its line. Select it again to restore both. Separate the charts to see individual thresholds.

Use **Pause animations** in the header to keep the visuals still while readings continue to update. Motor rotation indicates motion only. The **Speed** card shows RPM.

### What the motion means

| Effect | Driven by |
|---|---|
| Motor glows and gives off heat haze | Winding temperature over its limit |
| Motor or bearing shakes | Vibration over its limit |
| Sparks at the terminal box | Current unbalance, voltage or harmonics outside limits |
| Drive line turns red and speeds up | Any critical part in the drive train |
| Charts lose their color | The live stream is reconnecting |
| Message slides in, lower left | A critical alert raised after the page loaded |
| Width of the energy branches | Each site's share of the energy used |

Effects live in `src/effects.css` and `src/motion.css`, behind the reduced-motion preference and the pause button. Count-up numbers write to the DOM directly, so they do not re-render the page.

![Two motors on a common temperature axis](docs/compare.png)

## Checks

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run e2e
```

The end-to-end suite builds the application and runs on port 4193. With Google Chrome installed, use `PW_CHANNEL=chrome npm run e2e` on macOS or Linux to skip the Chromium download. The outage test intentionally generates proxy disconnects.

See [architecture and local measurements](docs/architecture.md) for design decisions, trade-offs and performance methodology.

## How it works

| Concern | Approach | Code |
|---|---|---|
| Current values | REST snapshot, then live events, in one query cache. The higher sequence wins, whatever the source | `src/realtime/telemetryCache.ts` |
| Live connection | One WebSocket, subscribed only to the machines on screen. Capped backoff with jitter, silence detection, resync before "Live" returns | `src/realtime/liveSocket.ts` |
| Render cost | Events are collected and written to the cache at most 4 times a second; each row subscribes to its own machine | `src/realtime/telemetryCache.ts` |
| Large history | The server returns the lowest and highest value per bucket for the visible window. Zooming requests finer detail | `server/downsample.ts`, `src/features/equipment/TrendPanel.tsx` |
| Data quality | Zero, missing and stale are three separate states, with limits per metric | `src/ui/ReadingValue.tsx`, `shared/metrics.ts` |
| Sign-in | OpenID Connect, Authorization Code with PKCE, against a local stand-in provider | `src/auth/session.ts`, `server/oidc.ts` |
| Permissions | One matrix used by the UI to hide actions and by the server to refuse them, plus site scope | `shared/permissions.ts`, `server/index.ts` |
| Validation | Zod parses every response and live message | `shared/contracts.ts` |

## API integration

The client talks to the included Node.js simulator. It needs no external telemetry account or API key. The HTTP routes live in [server/index.ts](server/index.ts). Both sides share [Zod contracts](shared/contracts.ts).

| Interface | Purpose |
|---|---|
| `/oidc/` | Local demo identity provider for role selection and session tokens |
| `GET /api/equipment`, `GET /api/equipment/:id` | Paginated fleet and single motor snapshots |
| `GET /api/equipment/export` | All matching records as JSON. The browser builds the CSV |
| `GET /api/equipment/:id/telemetry` | Time series by metric and time window |
| `GET /api/alerts`, `POST /api/alerts/:id/acknowledge` | Alert log and acknowledgement |
| `GET /api/predictions`, `GET /api/equipment/:id/predictions` | Simulated maintenance forecasts |
| `GET /api/energy` | Energy totals and demand series for the selected sites |
| WebSocket `/ws` | Subscribe to visible motors, receive readings, changes in status and alert notifications |
| `POST /api/equipment/:id/fault`, `POST /api/demo/outage`, `POST /api/demo/expire-session` | Exercise the demo scenarios |

## Domain model

- **Measurements** voltage, current, active power, power factor, current unbalance, harmonic distortion, winding temperature, vibration and speed. Current is derived from power, voltage and power factor, so the values agree with each other.
- **Limits** can be high (temperature) or low (voltage). They are illustrative, not from a standard.
- **Developing faults** are grouped by where they start, including power, stator, rotor, motor or load.
- **Energy** is active power integrated over time. Avoidable loss is what an IE3 motor would have saved for the same work.

## Acceptance scenarios

| Scenario | Automated test | See it in the app |
|---|---|---|
| AT-01 Invalid payload | `ui.test.tsx`, `socket.test.ts` | |
| AT-02 Live update | `cache.test.ts` | Any motor page |
| AT-03 Ordering | `cache.test.ts` | |
| AT-04 Connection loss | `socket.test.ts`, `dashboard.spec.ts` | Demo > Drop connection |
| AT-05 Zero, missing, stale | `ui.test.tsx` | Motor page, "Simulate for 45 s" and `/equipment/17` for zero |
| AT-06 100,000 samples | `history.test.ts` | "100,000 samples", then drag to zoom |
| AT-07 Dual axes | `dashboard.spec.ts` | Highlight voltage or temperature, then separate and recombine the charts |
| AT-08 Permissions | `ui.test.tsx` | Operator opening `/maintenance` or `/equipment/1`; Demo > Expire my session |
| AT-09 Predictions | `ui.test.tsx` | Motor page without an estimate |
| AT-10 UI states | `ui.test.tsx` | Search for "zzz" |

## Limitations

- The local identity provider uses no passwords and issues unsigned tokens. Use it only with simulated data.
- The simulator generates estimates using rules. It does not run a trained prediction model.
- The project uses shared Zod contracts. Generated OpenAPI types, Storybook, access administration and hosted deployment are outside the demo.
- A formal accessibility audit is still needed to establish WCAG 2.2 AA conformance.
- At wide ranges, a gap shorter than one bucket can be invisible until you zoom in.
