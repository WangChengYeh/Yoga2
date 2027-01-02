# GLB Editor

Standalone, local browser editor for GLB meshes and base-color textures. The editor runs entirely on the user's device. Models and photos are selected locally and are never uploaded by the editor.

## Build

From this directory, run `npm ci`, `npm test`, then `npm run build`. Open `dist/GLB-Editor.html` in a WebGL-capable browser. The generated file includes Three.js and works offline.

## Use

Open a GLB, choose an editable mesh, and use rectangle, circle, lasso, or point growth. Selection outlines overlay the model without changing the exported texture. Toggle outlines and adjust their width and opacity in the selection panel. Point growth supports color sensitivity, expansion size, repeated steps and per-click selection undo. Preview uniform fill, neighboring-color smoothing or a local photo projection, then apply and save a new GLB.

Texture editing requires UV coordinates and an embedded base-color texture or a material without a base-color texture. Shared textures affect all meshes that use them. The current editor edits one texture target per session. UV seams can stop connected growth. Photo projection uses the current view. Keep the source GLB as a backup.

## Maintain

`editor.js` contains the viewer, selection, texture editing and GLB export logic. `layout.html` contains the interface and styles. `build.mjs` bundles the editor into a portable HTML file. Generated files and installed dependencies are excluded from Git. Do not commit personal GLBs, photos, or generated private textures.
