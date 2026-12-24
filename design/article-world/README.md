# Article world sample: Dada

A private sample for the owner's review. It is not connected to the live site.

- `index.html` is the finished page.
- Eye control also needs an `eyes/` folder beside it, taken from `@mediapipe/tasks-vision` 1.3.0: `vision_bundle.mjs`, `vision_wasm_internal.js` and `vision_wasm_internal.wasm`. It also needs Google's `face_landmarker.task` model. They are left out of the repository because they total about 19 MB.
- The page needs HTTPS for the camera, motion and microphone.

## Tested
- 390 and 1280 pixel widths in Chromium: 120 options, five rows of six circles, no page errors, no sideways scrolling.
- Eye control with simulated eye signals: down, up, pause and resume. Reading movements did not scroll the page.
- Face detection with a still image.

## Not tested
- A real person's eyes, a real phone, Safari, tilt, microphone, spoken commands and sound.
- The Telugu text needs a native reader.
