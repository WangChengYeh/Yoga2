# GLB Editor

Standalone, local browser editor for GLB meshes and base-color textures. The editor runs entirely on the user's device. Models and photos are selected locally and are never uploaded by the editor.

## Build

From this directory, run `npm ci`, `npm test`, then `npm run build`. Open `dist/GLB-Editor.html` in a WebGL-capable browser. The generated file includes Three.js and works offline.

## Use

Open a GLB, choose an editable mesh, and use rectangle, circle, lasso, or point growth. Point growth supports color sensitivity, expansion size, repeated steps and per-click selection undo. Preview uniform fill, neighboring-color smoothing or a local photo projection, then apply and save a new GLB. In photo preview, adjust scale, rotation, position and edge feather. Feather blends inward from the selection boundary in texture pixels, leaving pixels outside the selection unchanged.

Texture editing requires UV coordinates and an embedded base-color texture or a material without a base-color texture. Shared textures affect all meshes that use them. The current editor edits one texture target per session. UV seams can stop connected growth. Photo projection uses the current view. Keep the source GLB as a backup.

## Maintain

`editor.js` contains the viewer, selection, texture editing and GLB export logic. `layout.html` contains the interface and styles. `build.mjs` bundles the editor into a portable HTML file. Generated files and installed dependencies are excluded from Git. Do not commit personal GLBs, photos, or generated private textures.

## Verify

From `tools/glb-editor`:

```sh
npm ci
npm test
npm run build
npm run test:browser
```

The browser test requires Google Chrome at its standard macOS location. Set
`CHROME_PATH` to the Chrome executable on other systems. It generates a
synthetic UV plane and photo, checks projection orientation and feathering,
then checks exported texture pixels, unchanged geometry and UV buffers, and
reloads the exported GLB. No personal model or photo is included in the test.

Feather distance is measured in UV texture pixels. UV seams and overlapping
UV islands can affect the result because shared texels are shared by all
surfaces using the texture. Inspect the model from multiple angles before saving.
