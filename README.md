# Aetheria · The Sky Citadel

An interactive, real-time fantasy world above the clouds. The citadel diorama and the airship that sails around it are 3D models generated with **[Hi3D](https://www.hi3d.ai/)**.

Built for the **12.05 ATOX × Hi3D Workshop** (Malaysia, December 2026).

## What you can do
- **Cinematic camera:** a slow fly-around of the citadel. Drag at any time to take over, and scroll to zoom.
- **Day, sunset and night:** the sky, sun, clouds and fog blend smoothly. At night the stars come out and the lighthouses glow.
- **Explore:** fly to the Panorama, Castle, Meadow or From-below viewpoints, or **ride the airship** around the citadel.
- **Photo:** save a PNG of the current view.
- **Sound:** soft wind and wind chimes, generated live in the browser (no audio files).
- **Making of:** shows the Hi3D concept images the models were built from.

## How it was made
1. **One prompt, one concept:** Hi3D text-to-image (Nano-Banana-Pro) drew the whole world as a single diorama: a flower meadow with a glowing cube, waterfalls, a floating rock island, a gothic castle, a great oak, an angel statue, arched sky bridges and a lighthouse.
2. **One 3D model:** Hi3D v3.0 image-to-3D (geometry + PBR texture) turned that image into one complete model.
3. **A second Hi3D model, the airship:** a storybook airship concept (Nano-Banana-Pro), then Hi3D v3.0 image-to-3D. It sails a slow circuit around the citadel with a lantern that glows at night.
4. **Staged live with Three.js:**
   - Sacred stone: a custom shader turns only the white stone of the Hi3D texture into warm ivory marble with fine gold veins (the veins glow softly at night). Grass, tree and flowers keep their colours.
   - Holy light: golden god-rays fall on the citadel and a soft halo glows around the spire.
   - Sky and light: a gradient sky shader with stars at night; day, sunset and night lighting that blends smoothly; bloom and a vignette.
   - Moving details: drifting cloud banks, eight floating islets with trees and flowers, a flock of doves, falling blossom petals, light motes that become fireflies at night, a rainbow by day and shooting stars at night.
   - Camera: a slow cinematic orbit.

| Citadel concept | Airship concept |
|---|---|
| ![Hi3D citadel concept](public/refs/aetheria.png) | ![Hi3D airship concept](public/refs/airship.png) |

## Run locally
```bash
npm install
npm run dev
```

Deployed on Vercel and GitHub Pages.
