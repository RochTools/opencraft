# OpenCraft v13 — Racing World

Extract the complete folder and open `OpenCraft/index.html` in a WebGL-capable browser. Keep all files together. The game and both worlds work offline.

## Racing

Enter the glowing Race World portal in the original world. The track loads while the travelling screen is shown. On a portrait touch screen, both the travelling screen and game rotate into landscape, like the original world.

Choose either the small car or monster truck and select **Drive** (R on desktop); the other is the AI rival. Both player vehicles can reach **250 km/h** under suitable conditions. First to cross the finish wins; exiting the car ends the race. **OK** closes the winner screen but keeps you in the racing world. Return through a glowing **HOME** portal.

The checkered wall immediately before the finish has been removed. The finish arch and finish line remain. The racing world retains the original game controls, full bag, building, furniture, doors and day/night, and its saves remain separate from the original world. The original-world vehicle speed is unchanged.

## Files and track

The track streams from 192 small local section files; they are game assets, not extras, and must stay in the folder. Obsolete previous-version racing code and notes were removed.

The supplied track originated as one 3D model rather than an editable voxel world. Its road and terrain have a derived block surface that can be dug, and original blocks and objects can be placed normally. Some decorative model details such as the built-in trees and signs are not individually editable; subsurface materials are approximated.

## v15 fixes
Returning from Race World now stops/frees the racing page and clears stuck touch state, so gas + steering work together again.

## v16
Beds are now exactly 2x3 blocks. Floor furniture snaps to the block grid (small items to half-blocks), so each item occupies only its own space.

## v17
Added Monster Racer (Vehicles category) - works in home world and race world. Model merged to 30 draw calls; wheels spin and steer.

## v18
Added StepTuDeen 786 Monster Racer with working lights: headlamp/tail-lamp glow, light beams, and headlights that really light the terrain at night (shader). "Lights" button (or L key) toggles; lights turn on automatically when you get in.

## v19
PWA: app icon, manifest.webmanifest, favicon, apple-touch-icon, minimal service worker (installable).
