# Capture guide: filming a cinema hall for Real Hall View

**Who this is for:** a cinema owner, cinema staff or the TBZ owner, on site, with one phone. No technical knowledge is needed.
**Time on site:** about 45 minutes per screen (10 min setting up, 10 min filming, 15 min measuring, 10 min photos and checks).
**Telugu version:** [CAPTURE-GUIDE.te.md](CAPTURE-GUIDE.te.md). **Technical plan:** [platform/docs/REAL-HALL-VIEW.md](../platform/docs/REAL-HALL-VIEW.md).

What you produce for each screen:

1. one 3D scan of the empty hall (a "Gaussian splat" file);
2. five measurements (four screen corners and three seats: see step 6) written into a small form;
3. three photos taken from real seats.

The 1-page checklist is at the end. Print it or keep it open on a second phone.

---

## 1. Ask permission first

Never film a hall without written permission from the cinema (owner or manager). A WhatsApp message or email reply is enough. Send this message and keep the reply:

> Hello. I am from TBZ (tfibuzzzone.com). We would like to make a 3D view of Screen **[name]** so customers can see the real view from each seat before they book.
> We would film the **empty** hall for about 10 minutes with a phone, with the house lights on and the projector off, and take a few measurements with a tape. We would not film any people, the projection room, ticket counters or cash areas.
> The 3D view will be shown on TBZ and in the TBZ app. You can ask us to remove it at any time.
> Can we visit on **[date, time]**, when the hall is empty and cleaned? Please reply "Yes, TBZ may film Screen [name]" to confirm.

Record in the form (`capture.consent`): who agreed, their role, the date, and where the reply is saved.

If anyone is in the hall, wait until they leave. If a person still appears in the scan, tell TBZ; they are removed before publishing.

## 2. Prepare the hall

- **House lights fully on.** All ceiling and wall lights, at full brightness. The scan needs light; the app darkens the hall later.
- **Projector off.** Nothing on the screen. A blank, white screen is what we want.
- **Empty hall.** No people, no cleaning trolleys, no bags. Leave every seat in its normal empty position (folding seats up, recliners closed), all the same way.
- **Doors closed.** Exit signs on (they are fine).
- **Phone ready:** charged above 80 %, at least 5 GB free storage, lens wiped clean with a soft cloth, flash off, screen brightness up.
- Bring: a 10 m tape measure (or a laser measure), a pen, and a printed copy of the checklist.

## 3. Choose the app

All three apps below are free to install. Use **Scaniverse** unless you have a reason not to: it is the only one that is free, works on both Android and iPhone, processes on the phone itself, and exports the files we need.

| | **Scaniverse** (recommended) | **Polycam** | **Luma AI (Luma 3D Capture)** |
|---|---|---|---|
| Phones | iPhone and Android | iPhone, Android and web | iPhone only |
| Free tier | Unlimited on-device splat capture and processing | Free plan: up to 150 images or 3 minutes of video per capture; Gaussian splats and splat export are listed for paid plans (Basic and up) | Free app |
| Splat export | **PLY** and **SPZ** | PLY / "Splat PLY" on paid plans; free plan lists GLTF only | Exports splats for Unreal, Unity and other tools; PLY not confirmed |
| Processing | On the phone (no upload needed) | Cloud | Cloud |
| LiDAR | Uses LiDAR on iPhone Pro when present; not required | Uses LiDAR when present | Not required |

Sources (checked 7 December 2026). The vendor sites could not be opened directly from our work environment, so these facts come from the vendors' pages as shown in search results. Check the app store page once more before your visit:

- Scaniverse, App Store: <https://apps.apple.com/us/app/scaniverse-3d-scanner/id1541433223> (free; "unlimited on-device Gaussian splat capture and processing"; exports SPZ, PLY, GLB, FBX).
- Scaniverse, Google Play: <https://play.google.com/store/apps/details?id=com.nianticlabs.scaniverse> (Android; free tier with unlimited on-device splats; export includes SPZ).
- Scaniverse documentation: <https://www.nianticspatial.com/docs/scaniverse/> (New Scan → Splat → Process; export PLY or SPZ).
- SPZ format (open source, MIT): <https://dev.scaniverse.com/news/spz-gaussian-splat-open-source-file-format> and <https://github.com/nianticlabs/spz>.
- Polycam pricing: <https://poly.cam/pricing>; export formats by plan: <https://learn.poly.cam/hc/en-us/articles/27756102599572-What-File-Types-Can-Polycam-Export>; free capture limits and splat availability by plan: <https://learn.poly.cam/hc/en-us/articles/27425185907348-How-to-Use-Object-Mode>.
- Luma 3D Capture, App Store: <https://apps.apple.com/us/app/luma-3d-capture/id1615849914> (free; "only for iPhone"; exports NeRFs and Gaussian splats to Unreal, Unity and other tools).

**Why an iPhone Pro with LiDAR is better:** LiDAR is a small depth sensor next to the camera on iPhone 12 Pro and later Pro models. It measures real distances, so the scan comes out at the correct size and the walls and floor are straighter. Without LiDAR the scan still works, but its size is only approximate; your tape measurements (step 6) then set the true size. LiDAR is a bonus, not a requirement.

In Scaniverse: tap **New Scan**, choose **Splat**, and choose the largest scan size or "area" option if the app asks.

## 4. Film the hall (5–10 minutes)

Hold the phone **upright at chest height** (about 1.2–1.4 m from the floor), screen facing you, camera facing out. Hold it with both hands, elbows against your body.

**Walk slowly:** about one step every two seconds. Turn your whole body, not just the phone. If the app shows a warning ("too fast", "too dark"), stop, step back a little and continue.

**Route** (see the drawing):

```
            SCREEN  (film it straight on, then from both front corners)
   ┌───────────────────────────────────────────────┐
   │  1 → → → → → → → → → → → → → → → → → → → 2   │  front: walk the full width, camera on the screen
   │  ↑                                         ↓   │
   │  ↑  row B  · · · · · · · · · · · · · · ·   ↓   │
   │  ↑  row D  ← ← ← ← ← ← ← ← ← ← ← ← ← ← ←  3   │  every 2nd row: walk along the row,
   │  ↑  row F  → → → → → → → → → → → → → → →   ↓   │  camera pointing at the screen, then
   │  ↑  row H  ← ← ← ← ← ← ← ← ← ← ← ← ← ← ←   ↓   │  turn and film the seats behind you
   │  ↑     ... continue to the last row ...       ↓   │
   │  6 ← ← ← ← back wall, camera on the seats ← ← 5   │
   └───────────────────────────────────────────────┘
     left aisle (walk it twice: up and down)   right aisle (same)
```

1. **Screen wall first.** Stand in the middle at the front. Film the whole screen straight on, then walk slowly to the left front corner and to the right front corner, keeping the screen in view. Include the screen edges, the floor in front of it and the side walls.
2. **Both aisles.** Walk up the left aisle to the back, then back down. Do the same on the right aisle (and any middle aisle). Point the camera across the seats and towards the screen.
3. **Every second row.** Walk along row B, D, F, ... (every second row) from one end to the other. On the way, point the camera at the screen; at the end of the row, turn around and film back along the seats. This is the most important part: the view from the seats must be sharp.
4. **Back wall.** At the back, walk the full width filming towards the screen, so the whole hall is in one view.
5. **Overlap.** Each part of the hall should be seen at least twice, from different places. Never jump: move smoothly from one area to the next.

**Avoid:**

- **Motion blur:** stop before you turn; never swing the phone. If a frame looks blurry on the phone screen, go back over that area.
- **Reflections:** glass doors, shiny railings and the screen surface reflect light. Film them at an angle, not straight on, and do not stand in the reflection.
- **Your own shadow** and **people**: keep the hall empty; keep fingers off the lens.
- **Zoom:** always use the normal 1× lens. Never zoom.

When you finish, tap **Done / Process**. On Scaniverse the processing runs on the phone (it can take several minutes; keep the app open and the phone charging). Look at the result: if there are holes or blurry patches in the seating area, film again; it is easier than a second visit.

## 5. Name the scan

Rename the scan: `<cinema>-<screen>-<YYYY-MM-DD>`, for example `ravi-theatre-screen1-2026-12-20`.

## 6. Measure five reference points

These measurements let TBZ place the 3D scan exactly on the seat map. Use a tape measure (or a laser distance meter). On an iPhone Pro you can also use Apple's free **Measure** app, which uses LiDAR. Measure in **metres**, to the nearest centimetre (for example `9.42`).

**The words used below:**

- *Screen wall:* the wall the screen hangs on, or the screen surface itself.
- *Centre line:* an imaginary line from the middle of the screen straight to the back of the hall. Find it by measuring the screen width and marking half.
- *Floor at the screen:* the floor level directly below the screen.

**A. The screen (counts as four points: its corners).** Measure the visible white picture area, not the frame or the black border:

| What | How |
|---|---|
| Screen width | Left edge to right edge of the white area, along the bottom |
| Screen height | Bottom edge to top edge of the white area, in the middle |
| Screen bottom height | From the floor directly below the screen up to the bottom edge of the white area |

The four corners follow from these three numbers (the screen is centred on the centre line).

**B. Three seat reference points.** Choose three seats spread across the hall:

1. a **front-row seat at the left end** (facing the screen),
2. a **middle-row seat at the right end**,
3. a **back-row seat in the middle**.

For each seat, measure to the **top centre of the seat back** (the middle of the top edge of the backrest):

| What | How |
|---|---|
| Distance | From the screen wall, straight back (along the floor) to the seat back |
| Sideways | From the centre line to the seat back's centre; write **left** or **right** (as you face the screen) |
| Height | From the floor **at the screen** up to the top of the seat back. In a sloped (stadium) hall, add the step heights: measure the height of the seat back above its own floor, and the total rise of the steps from the front floor to that row's floor. |

Also note, for **every row**, how high its floor is above the floor at the screen (count the steps and measure one step; or measure the total rise for each row). Flat halls: write 0 for every row.

**Write it down** in the form below (paper is fine; TBZ types it in). TBZ puts the numbers into the hall's manifest file, `halls/<screen-id>/manifest.json`, which follows the template [`halls/TEMPLATE/manifest.json`](../halls/TEMPLATE/manifest.json).

```
Cinema / screen: ______________________   Date: __________   Filmed by: ______________
Phone model: __________________   LiDAR: yes / no   App + version: __________________
Permission from: ______________ (role: ________)   Saved where: ______________________

SCREEN          width ______ m    height ______ m    bottom above floor ______ m

SEAT 1 (front left)   seat no. ______   distance ______ m   sideways ______ m L/R   height ______ m
SEAT 2 (middle right) seat no. ______   distance ______ m   sideways ______ m L/R   height ______ m
SEAT 3 (back centre)  seat no. ______   distance ______ m   sideways ______ m L/R   height ______ m

ROW FLOOR HEIGHTS (above the floor at the screen):
row ___ : ____ m   row ___ : ____ m   row ___ : ____ m   row ___ : ____ m   row ___ : ____ m
row ___ : ____ m   row ___ : ____ m   row ___ : ____ m   row ___ : ____ m   row ___ : ____ m

EXIT SIGNS / STEP LIGHTS (approximate): ____________________________________________

PHOTOS: front seat ______   middle seat ______   back seat ______
```

### How the form fills the manifest (for TBZ staff and agents)

The template has the same fields. All lengths are metres. Coordinates are **hall coordinates** `[X, Y, Z]`:
**X** = sideways from the centre line (positive to the **right** when facing the screen), **Y** = height above the floor at the screen, **Z** = distance from the screen wall towards the seats. This is the same frame as the seat map (`platform/shared/src/layout.ts`).

| Manifest field | Filled from |
|---|---|
| `capture.date`, `capture.app`, `capture.appVersion`, `capture.device`, `capture.lidar`, `capture.capturedBy` | Form header |
| `capture.consent` (`grantedBy`, `role`, `date`, `evidence`) | Step 1 permission reply |
| `screen.width`, `screen.height`, `screen.bottom` | Screen measurements |
| `screen.corners` | Computed: left X = −width/2, right X = +width/2, bottom Y = `bottom`, top Y = `bottom + height`, Z = 0 |
| `rows[].floorHeight` | Row floor heights |
| `referencePoints[]` (`seat`, `hall`) | Seat 1–3: `hall = [±sideways (left is minus), height, distance]` |
| `referencePoints[].file` | Filled by the alignment step: the same point picked in the 3D scan (in a splat editor) |
| `transform.fileToHall` | Computed by the alignment step from the five points (best-fit rotation, translation and scale) |
| `referencePhotos[]` | Step 7 |
| `accuracy` | Filled after the reference-photo comparison (plan section 6) |

## 7. Take three reference photos

These photos prove the 3D view matches reality.

1. Sit in a **front-row** seat near the middle. Note the seat number (for example `B7`).
2. Hold the phone at your **eye level while seated**, upright in landscape (sideways), level, pointing at the **centre of the screen**.
3. Use the normal **1× lens**. No zoom, no wide-angle (0.5×), no portrait mode, flash off.
4. Take the photo. Check that all four screen corners are inside the picture and sharp.
5. Repeat in a **middle-row** seat and a **back-row** seat, near the middle.

Write each seat number down (form: `PHOTOS: front ____ middle ____ back ____`). Do not crop or edit the photos. Send the originals (they contain the lens information TBZ needs).

## 8. Export and send the files

**From Scaniverse:**

1. Open the scan → **Share / Export**.
2. Export **PLY** (preferred: the full data) and, if offered, also **SPZ**.
3. Save to Files / Google Drive.

**From Polycam (paid plan):** Export → **Splat PLY**. **From Luma:** use the app's export of the Gaussian splat; send whatever splat file it gives.

**Send to TBZ:**

- the PLY (and SPZ) file,
- the three reference photos (originals, not WhatsApp-compressed: send as a **document** / file, or by Google Drive),
- a photo of the filled form,
- the permission reply.

Files are large (100–600 MB). Use **Google Drive** or **WeTransfer** on Wi-Fi and share the link with TBZ. Do not send the PLY by WhatsApp as a photo or video; it will be damaged.

TBZ then crops and compresses the scan to the sizes the app needs (`platform/scripts/splat/README.md`), aligns it with your measurements and sends you a preview for approval before anything goes live.

---

## 1-page checklist

**Before the visit**

- [ ] Written permission from the cinema (reply saved)
- [ ] Visit booked when the hall is empty and cleaned
- [ ] Phone charged > 80 %, ≥ 5 GB free, Scaniverse installed and opened once
- [ ] Tape measure (10 m) or laser measure, pen, printed form

**In the hall, before filming**

- [ ] House lights **fully on**
- [ ] Projector **off**, screen blank
- [ ] Hall **empty** (no people, trolleys or bags)
- [ ] Lens wiped, flash off, 1× lens

**Filming (5–10 min, phone upright at chest height, slow)**

- [ ] Screen straight on, then both front corners
- [ ] Left aisle up and down
- [ ] Right aisle (and middle aisle) up and down
- [ ] Every 2nd row, end to end, camera on the screen, then back along the seats
- [ ] Back wall, full width, towards the screen
- [ ] No fast turns, no zoom, reflections filmed at an angle
- [ ] Processed and checked: no holes in the seating area

**Measurements (metres, to 1 cm)**

- [ ] Screen width, height, bottom above floor
- [ ] Seat 1 front-left: seat no., distance, sideways L/R, height
- [ ] Seat 2 middle-right: seat no., distance, sideways L/R, height
- [ ] Seat 3 back-centre: seat no., distance, sideways L/R, height
- [ ] Floor height of every row (0 if flat)

**Reference photos (seated eye level, 1× lens, landscape, all 4 screen corners in view)**

- [ ] Front row, seat no. ____
- [ ] Middle row, seat no. ____
- [ ] Back row, seat no. ____

**Send to TBZ (Google Drive or WeTransfer)**

- [ ] PLY (+ SPZ) scan file, named `<cinema>-<screen>-<date>`
- [ ] 3 original photos (as files, not compressed)
- [ ] Photo of the filled form
- [ ] Permission reply
