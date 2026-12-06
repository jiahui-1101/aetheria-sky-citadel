# Aetheria · The Sky Citadel

An interactive, real-time fantasy world above the clouds. The whole world is a single 3D model generated with **[Hi3D](https://www.hi3d.ai/)**.

Built for the **12.05 ATOX × Hi3D Workshop** (Malaysia, December 2026).

## What you can do
- **Cinematic camera:** a slow fly-around of the citadel. Drag at any time to take over, and scroll to zoom.
- **Day, sunset and night:** the sky, sun, clouds and fog blend smoothly. At night the stars come out and the lighthouses glow.
- **Making of:** shows the Hi3D concept image the model was built from.

## How it was made
1. **One prompt, one concept:** Hi3D text-to-image (Nano-Banana-Pro) drew the whole world as a single diorama: a flower meadow with a glowing cube, waterfalls, a floating rock island, a gothic castle, a great oak, an angel statue, arched sky bridges and a lighthouse.
2. **One 3D model:** Hi3D v3.0 image-to-3D (geometry + PBR texture) turned that image into one complete model.
3. **Staged live with Three.js:**
   - Sky and light: a gradient sky shader with stars at night; day, sunset and night lighting that blends smoothly; bloom and a vignette.
   - Moving details: drifting cloud banks with a cloud cushion under the diorama, a flock of doves and floating light motes.
   - Camera: a slow cinematic orbit.

![Hi3D concept](public/refs/aetheria.png)

## Run locally
```bash
npm install
npx vite
```
