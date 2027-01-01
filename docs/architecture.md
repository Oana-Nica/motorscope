# MotorScope architecture

## Loading the dashboard

The entry point restores the session before loading the router and query cache. Signed-out visits render the sign-in screen. The fleet is the initial authenticated route. Detail, comparison, energy, maintenance and alerts load on demand. Recharts loads with the first route that uses it. A short delay keeps the loading screen out of fast session restores.

## From a sensor to a table cell

```mermaid
flowchart LR
  Simulator --> REST
  Simulator --> WebSocket
  REST --> Zod
  WebSocket --> Zod
  Zod -->|Snapshots| Cache[TanStack Query]
  Zod -->|Events| Buffer[250 ms buffer]
  Buffer --> Cache
  Cache --> Fleet
  Cache --> Comparison
  Cache --> Detail
```

The local server filters the fleet to the signed-in user's sites before sorting, pagination and export. It also checks each equipment request and WebSocket subscription. The list updates counts and order every 15 seconds. Individual readings can change between sorts. This keeps rows stable while someone selects equipment.

Each motor has a cache entry keyed by ID. The REST snapshot seeds it and the WebSocket updates only equipment in view. Each metric has a sequence number. An older REST result cannot overwrite a newer reading. A shared clock also refreshes freshness indicators each second, including during silence.

## Recovery

The WebSocket authenticates, subscribes and watches for five seconds of silence. Reconnection uses capped backoff and jitter. On reconnection, subscriptions resume and active REST queries refresh. If a snapshot fails after retries, is paused or takes longer than eight seconds, the banner shows **Degraded**. The socket keeps receiving readings while the client retries synchronization after five seconds. Only a successful resync for the current socket can return it to **Live**. Late completions from a timed-out attempt cannot change connection status. Initial socket readiness and individual page loading errors are tracked separately.

## Historical charts

At the widest range, the simulator groups 100,000 samples into 400 intervals and returns two extrema per interval in their original order. A brief spike can survive aggregation. Its plotted time is approximate, and short missing periods can disappear within a bucket. Zoom requests a new window from the server. Drill into a narrow interval before inferring timing or causality.

The comparison screen requests the same metric and time bounds for both motors. Solid and dashed lines distinguish them even without color. The snapshot cards show current values. The min and max labels refer to the chart interval. A stopped motor can legitimately report zero. Missing measurements remain gaps.

The absolute difference uses the same precision as the two visible readings. It requires a live connection, matching timestamps and fresh values from both motors. History can still be inspected while the stream reconnects.

## Motion and live updates

A moving shaft represents a fresh positive speed reading on a connected motor. The rotation is illustrative. Use the speed card for measured RPM. The header pause button disables effects without interrupting telemetry. The app also follows the operating system’s reduced motion setting.

The miniature charts share one request for the last minute and use the existing WebSocket buffer for new values. When a measurement is missing, the line breaks. Each trace has its own scale. Open the detailed chart to inspect the scale and thresholds.

The initial chart animation runs on a persistent container because Recharts can replace SVG paths when data changes. Route transitions change opacity so controls stay in place during navigation.

## Live diagnostics

Open **Demo** to see the last 24 batch delays and the 95th percentile over up to 200 batches. The timer starts when the browser receives the first message in a batch and stops at the next animation frame after the cache write. It includes time spent buffering. It excludes transport time and cannot confirm when pixels reached the display.

## Local measurement

Five Playwright runs used the built client, headless Chrome at 1280 × 800 and a simulator on the same machine. Each run signed in before the timed reload. Values include automation and scheduling overhead.

| Interaction | Five runs in ms | Median |
|---|---|---|
| Warm reload until 25 fleet rows were present | 45, 38, 36, 45, 36 | 38 ms |
| Switch one temperature chart to 100,000 samples | 165, 156, 154, 146, 155 | 155 ms |

The second timer starts before clicking the preset and ends two animation frames after the history summary reports 800 points. These are local observations. Production network latency, simultaneous users and cold startup require separate measurement.

```sh
npm run build
PW_CHANNEL=chrome npx playwright test -g 'measure built' --repeat-each=5
```

## Production considerations

Replace the demo identity provider with a real issuer and validate credentials on the backend. Define retention, telemetry contracts and suitable thresholds with the backend and domain teams. Move expensive historical aggregation to a time-series store before increasing throughput. For a much larger fleet, stream the export instead of loading all authorized records into browser memory. The simulator is deliberately limited to 600 motors.
