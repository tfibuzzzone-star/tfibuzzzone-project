# Real Hall View: technical plan

**Status:** approved by the owner on 7 December 2026. This is the specification for task group **RH** on [docs/TASKS.md](../../docs/TASKS.md). It implements and raises the target of aspect **G-12 Immersive** in [docs/GOAL.md](../../docs/GOAL.md).

## Mobile 2DGS revision

The browser path uses three independently budgeted, zero-order SPZ tiers. The seat map starts Tier 0 in an idle worker and takes ownership of the decoded result when viewers open. Tier 1 downloads after the first draw. Tier 2 is eligible after two seconds in the viewer on higher-tier GPUs or Wi-Fi/Ethernet, subject to data-saving settings.

| Level | Transfer ceiling | Capture target |
| --- | --- | --- |
| Tier 0 (`files.coarse`) | 400 KB | 25,000 splats |
| Tier 1 (`files.detail`) | 2 MB | 120,000 splats |
| Tier 2 (`files.full`) | 6 MB | 350,000 splats |

The capture processor prunes against the conservative union of calibrated seat view cones and strips higher-order SH before delivery. Measure compressed savings against the original capture. Savings vary with capture density, original SH degree and how much was outside view.

Planar splats use perspective-correct tangent disks. Legacy volumetric primitives use EWA. WebGPU compute sorting is opportunistic, with stable worker radix sorting for WebGL-only devices. Sorts run after changes greater than 1.5° in camera orientation or equivalent positional parallax. DPR is 0.75 in motion and 1.0 at rest.

Use `seatingBlocks` to calibrate measured floor anchors and ordered seat keys. The camera interpolates the block floor and applies a 1.12 m standard eye height or 1.18 m recliner height. The short viewport axis is 70° to preserve rectilinear proportions. Seat changes glide over 400 ms, or apply immediately with reduced motion. Yaw is ±35° and pitch is ±20° relative to the neutral seat pose.

The video is muted and loops by default. The viewer accepts MP4 and HLS, using native HLS where available and loading an HLS adapter on demand elsewhere. It updates the 4×4 light grid every third video frame and integrates single scattering through the projector frustum. A manifest can specify the projector in hall metres.

Mobile acceptance targets Tier 0 in under 500 ms and at least 30 drawn frames/s at 390×844 on Slow 4G and 4× CPU throttle. The 8 December 2026 Playwright run used desktop Chromium with SwiftShader, 150 ms RTT, 1.6 Mbit/s down and 4× CPU throttling. The warmed synthetic fixture presented Tier 0 in 1,285 ms at 2.6 fps. The comparison, booking CTA, static sort count and zero console-error assertions passed. The timing and FPS assertions failed. The packaged synthetic assets total 153,681 / 370,686 / 698,546 bytes by tier. Production framing and capture-size savings still require an original capture and measured reference photos. The synthetic fixture validates camera math and browser behavior.

## Outcome

A customer picks a seat and feels they are **sitting in that real hall**. They see:

- the real auditorium from that seat's seated eye level, darkened as it is during a show;
- the film's trailer playing on the real screen, its light falling on the seats and walls;
- the trailer's sound coming from the screen and moving as they turn their head or their phone;
- how far they must look up or turn, and whether anything blocks their view.

The current drawn 3D view (`platform/seatview`) stays as the fallback for halls without a capture and for devices without WebGL.

## 1. Capture and processing (owner + Agent 2 Data researcher)

- **Capture:** film each screen with a phone, house lights fully on, using a free capture app (Scaniverse, Polycam or Luma AI). An iPhone Pro with LiDAR is preferred because it also gives real measurements.
  - Film for 5–10 minutes, walking every second row and both aisles.
  - Film the screen with nothing projected.
  - Measure five points: the screen corners and three seat reference points.
  - The step-by-step guide is `docs/CAPTURE-GUIDE.md` (English and Telugu).
- **Training:** turn the capture into a Gaussian Splat. The owner can use the app's own cloud processing, or a free desktop tool on a GPU computer.
- **Clean-up:** crop to the auditorium, remove floaters, and cap the splat count (see budget below).
- **Alignment:** register the splat to the hall's layout (`platform/shared/src/layout.ts`) using the measured screen corners and seat references. The result is a 4×4 transform stored in a hall manifest (`halls/<screen-id>/manifest.json`), which also records:
  - capture date and capture method;
  - screen corners in hall metres;
  - per-row floor height;
  - accuracy check results.

### Hall manifest schema (final, implemented by the viewer)

One file per screen, `schemaVersion: 1`, as written by the Data researcher in [`halls/TEMPLATE/manifest.json`](../../halls/TEMPLATE/manifest.json) (RH-01). The viewer reads it as written (`platform/seatview/src/realhall/manifest.ts`, `parseManifest`); the synthetic test hall uses the same schema (`platform/app/public/halls/demo-tbz-imax-hyderabad-s1/manifest.json`).

| Field | Meaning | Viewer use |
|---|---|---|
| `hallId` | Screen id (`screens.id`, for example `demo-tbz-imax-hyderabad-s1`) | Lookup from `platform/app/src/lib/halls.ts` |
| `coarseUrl`, `fullUrl` | Splat files, absolute or relative to the manifest. A `<…>` placeholder means "not hosted yet": without a coarse file the hall falls back to the drawn view | Loaded coarse first, then full |
| `files.coarse` / `files.full` | `format` (`spz` v2/v3 or `splat`), `bytes`, `splats`, `sha256`; optional `fallback: { name, format: "splat" }` for browsers without `DecompressionStream` | Format, progress, size budget |
| `stills` (optional) or `stillUrlPattern` (`{row}`) | First-frame WebP per reference row (`[{ row, seat, url, bytes }]`) | Shown at once; the stills are also listed in `halls.ts` so they show before the manifest loads |
| `transform.fileToHall.rowMajor` | 16 numbers, row-major, `hall = M × [x, y, z, 1]`, similarity (rotation, translation, uniform scale). File axes stay as captured (PLY: Y down); the viewer applies no other axis conversion | Applied to every splat in the worker |
| `screen.corners` | `{ topLeft, topRight, bottomRight, bottomLeft }`, hall metres (an array in that order is also read) | Trailer quad, mask, light grid, audio panners |
| `screen.maskCapturedScreen`, `screen.maskMargin` (optional, default 0.12 m) | Remove captured screen splats within the margin of the quad | Mask in the worker |
| `seatedEyeHeight` | Default 1.12 m | Eye height above the row floor |
| `rows[]` | `{ label, distance, floorHeight, seats[{ key, x }] }`; **`distance` is screen → seat back** (top centre of the backrest) | Eye depth = `distance − 0.10`, floor, seat x (section 5) |
| `emitters[]` | `{ kind: "exit-sign" \| "step-light", position }` | Re-emitted lights in the dark room |
| `room.boundsHall` | Interior box | Reverb volume |
| `accuracy.badge` | `approximate` / `verified` | Badge (RH-07) |
| `layoutId` (optional) | Layout the alignment was fitted to | Information |


## 2. Compressed formats and loading (requirement 1)

- **Format:** `.spz` (open, about 10× smaller than PLY). A compressed `.splat` is the fallback when an SPZ loader is unavailable.
- **Size budget per hall:**

  | Level | Size | Content |
  |---|---|---|
  | Full detail | ≤ 8 MB | About 400,000 splats, spherical harmonics degree 0–1, pruned outside the auditorium |
  | Coarse preview | ≤ 1.5 MB | About 60–80,000 splats |

- **Time budget, honestly stated:**
  - An 8 MB file cannot download in 1.5 s on Indian 4G. Even at 20 Mbit/s it takes about 3.2 s, and on the Lighthouse 4G profile it takes about 7 s.
  - So the 1.5 s target is for the **first view**, the coarse preview from the seat. Full detail then streams in the background and swaps in without a jump.
  - The first frame shows within 300 ms: a pre-rendered still from that seat (WebP, ≤ 60 KB), so the screen is never blank.
- **Targets:**
  - first frame ≤ 0.3 s;
  - interactive coarse view ≤ 1.5 s;
  - full detail ≤ 6 s;
  - all on a mid-range Android at 20 Mbit/s with 4× CPU throttle.
  - Reported every time, also on the Lighthouse 4G profile.
- **Hosting:** splat files are not in the WordPress plugin ZIP (2 MB upload limit). They come from a file host with HTTP range and cache support: GitHub Release assets for the pilot, later a CDN. The URL is in the hall manifest.
- **Loading:**
  - Loaded only when the customer opens "View from seat".
  - The viewer code is lazy-loaded.
  - Decoding runs in a Web Worker.
  - The file is prefetched when the customer pauses on a seat.

## 3. Dark-room simulation and screen glow (requirement 2)

The capture is bright, so the viewer re-lights it as a darkened auditorium with a single moving light source: the screen.

- **Dimming:** multiply splat colour by a house-light factor. The default is 0.08 during a show; a "lights up" toggle restores the real look. Exit signs and step lights are re-emitted from manifest positions.
- **Screen light bounce:**
  - Each frame, downsample the current trailer frame to an 8×4 grid of average colours.
  - Treat the screen as 32 area lights at those colours.
  - Add each splat's received light, with:
    - inverse-square falloff from each light;
    - a facing term (approximate normals from each splat's shortest axis);
    - a cheap occlusion term for seat backs (distance along the screen-to-splat line through the row volumes from the layout).
  - Run this in the splat shader. Light updates at 24 fps even if rendering runs faster.
- **Screen:** the trailer is drawn on the measured screen quad, slightly emissive, with a mild bloom. The original captured screen splats are masked out.
- **Device tiers:** low-end devices get a 4×2 grid, no occlusion and no bloom. The detected tier is recorded in telemetry.
- **Acceptance check:** reviewers compare against a reference photo taken in the real hall during a dark show, where allowed. A screenshot set for front, middle and back rows is reviewed by the owner.

## 4. 3D spatial audio (requirement 3)

- **Sound source:** WebAudio `PannerNode` with `panningModel: 'HRTF'` and `distanceModel: 'inverse'`, placed at the screen centre. Long screens use three panners (left, centre, right) at the screen's left, centre and right thirds for a stereo spread.
- **Room sound:** a short convolution reverb using a generated small-hall impulse, scaled by hall volume from the layout.
- **Listener:** the `AudioListener` position equals the seated eye position. Its forward and up vectors follow the camera every frame, so turning your head or phone moves the sound.
- **Sound off by default:** it starts only after a tap, because iOS and Android require a user gesture. Mute, close and backgrounding stop and close every audio node; this reuses the M-5 and L-7 fixes.
- **Demo audio:** the demo trailer's generated soundtrack is used until licensed trailers exist.

## 5. Seated ergonomics and gyroscope (requirement 4)

- **Seated eye height:**
  - Eye = row floor height (layout or LiDAR) + 1.12 m (seated eye height for an adult, recorded in the manifest so it can be changed).
  - Lateral position: the seat centre `x` from the layout.
  - Depth: 0.10 m in front of the seat back (head forward of the backrest). Two conventions meet here, and the viewer handles both:
    - a manifest row's `distance` is screen → **seat back**, so eye depth = `distance − 0.10 m`;
    - `platform/shared/src/layout.ts` `Row.distance` is screen → **eye** already, so rows the manifest does not list (and the drawn 3D view) use it unchanged.
  - No free walking: the camera stays at the seat; customers can only look around and lean ±0.15 m.
- **Field of view:** a natural human view. Horizontal FOV is 75° in landscape; in portrait the vertical FOV is capped at 90°.
- **Comfort readouts:**
  - screen fill angle (horizontal);
  - vertical look-up angle to the screen centre;
  - turn angle;
  - head-in-front obstruction percentage (from taken seats).
  - Plain-language comfort notes, for example: "Front rows: you'll look up about 22°, comfortable for under 2 hours for most people."
- **Look-around:**
  - Touch drag and mouse drag, plus arrow keys for keyboard users.
  - On phones, gyroscope via `DeviceOrientationEvent`. iOS needs `requestPermission()` on a tap, so offer a "Look around by moving your phone" button.
  - Rotation is smoothed with quaternion slerp and a low-pass filter, and recentres with a double-tap.
  - Yaw and pitch are clamped to what a seated person can do (yaw ±100°, pitch −35° to +50°).
  - Gyroscope and drag combine; drag adds an offset.
  - Respect `prefers-reduced-motion`: no fly-in, gyroscope off by default.
- **Accessibility:**
  - All facts are available as text.
  - Esc closes the view.
  - Focus starts on Close.

## 6. Verified accuracy badge

- **Reference photos:** the owner or cinema staff take 3 photos (front, middle and back row; phone held at seated eye level, 1× lens), with the seat number recorded.
- **Automatic comparison:** the screen's corners are detected in the photo and in our render from the same seat. Screen width and height in the image (angle) must match within **5 %**.
- **Badge:** if all three pass, the hall shows "Verified view (date)". Otherwise it shows "Approximate view".

## 7. Performance and quality targets (checked by QA)

| Check | Target |
|---|---|
| Splat full detail size | ≤ 8 MB per hall |
| Coarse preview size | ≤ 1.5 MB per hall |
| First frame (still) | ≤ 0.3 s |
| Coarse interactive | ≤ 1.5 s at 20 Mbit/s, mid Android CPU |
| Full detail loaded | ≤ 6 s at 20 Mbit/s |
| Frame rate | ≥ 30 fps on a mid-range phone (real device or a measured software proxy, clearly labelled) |
| Seat-to-seat switch | ≤ 300 ms |
| Spatial audio | Turning 90° right moves the source to the left ear (gain difference ≥ 6 dB, measured offline with `OfflineAudioContext`) |
| Seated eye height | Camera Y = row floor + 1.12 m (± 1 cm) for every row |
| Gyroscope | Simulated orientation events rotate the camera within 1 frame; values clamped; works with drag |
| Dark room | Hall darkened; screen-light test: a red trailer frame makes nearby seats measurably redder than far seats |
| Memory | No WebGL context or audio node left after 10 open/close cycles |
| Accuracy (with real capture) | Screen angle within 5 % of reference photos |

## 8. Pilot

1. Use a free public sample splat (a room or stage with suitable licence) to build and test the pipeline before a real capture exists.
2. Then do the first real hall. Ravi Theatre is proposed; it needs the owner's permission from the cinema. The owner films it with the capture guide.
