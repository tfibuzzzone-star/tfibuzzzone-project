# Article world sample: Dada

A private sample for the owner's review. It is not connected to the live site.

- `index.html` is the finished page. `s/` holds the official artwork, split into a background and a people layer.
- The areas hidden behind the people were filled in by software.
- Eye control also needs an `eyes/` folder beside it, taken from `@mediapipe/tasks-vision` 1.3.0: `vision_bundle.mjs`, `vision_wasm_internal.js` and `vision_wasm_internal.wasm`. It also needs Google's `face_landmarker.task` model. They are left out of the repository because they total about 19 MB.
- The page needs HTTPS for the camera, motion and microphone.

## Tested
- 390 and 1280 pixel widths in Chromium: 120 options, five rows of six circles, no page errors, no sideways scrolling.
- Eye control with simulated eye signals: down, up, pause and resume. Reading movements did not scroll the page.
- Face detection with a still image, on the previous version of the page.
- Rain, mist, look-around, words-only mode and leaving the story.

## Not tested
- A real person's eyes, a real phone, Safari, tilt, microphone, spoken commands and sound.
- The Telugu text needs a native reader.

## Current version
- Familiar article format. The first row of circles sits under the headline and changes the story itself.
- Free questions and extra languages use Claude inside the private sample. The live site would need its own AI service. Without it, questions fall back to matching lines in the story.
- All 120 options were opened in a test, except that eye, sensor and picture options were tested separately or not at all. Tilt, microphone and spoken commands still need a real phone.
