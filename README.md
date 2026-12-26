# Costa GT Rally · NIKODEM 3D

**A browser arcade racer built on Nikodem Szymański’s own NIKODEM 3D engine.** The playable build uses direct WebGL 2, custom GLSL shaders and JavaScript. No Three.js, Unity or Unreal runtime is required. A separate experimental Three.js comparison and a native RTX/DLSS branch are not part of this repository.

![Costa GT Rally gameplay](docs/costa-gt-gameplay.jpg)

## In-engine trailer

[![Costa GT Rally in-engine trailer preview](media/trailer-preview.gif)](https://raw.githubusercontent.com/nikodemszymanski/costa-gt/main/media/trailer.mp4)

[Download the full 20-second trailer](https://raw.githubusercontent.com/nikodemszymanski/costa-gt/main/media/trailer.mp4) (MP4, no audio). Cinematic footage rendered in the same NIKODEM 3D engine used by the game.

## Play locally

1. Install Node.js 22 or newer and run `node projekt.cjs`.
2. Open the generated `index.html` in current Chrome or Edge with WebGL 2. The game runs offline without a server or a package install. `Jezioro-Lume.html` starts with Lake Lume selected.
3. Pick a route and press **Enter**. Use **WASD** or **arrows** to drive, **Space** for the handbrake, **C** for the camera, **R** to recover and **Esc** to pause. **Q/E** switch routes in the garage; **G** opens graphics settings and **M** toggles the synthesized effects. Touch controls are included.

Four cup venues plus a separate Lake Lume circuit, five opponents, surface-dependent grip, variable weather, drift boosts and three cameras.

## What the engine does

- `src/gpu.js`, `src/shadery-hd.js`: WebGL 2 draw pipeline, shadow maps, car and road reflections, surfaces, particles and optional shader-based ray queries.
- `src/geometria.js`, `src/bryly.js`, `src/nadwozie.js`: procedural track-side geometry and vehicle meshes.
- `src/rajd.js`: vehicle dynamics, opponents and race timing at a fixed 120 Hz simulation step.
- `src/kamera.js`, `src/widoki.js`, `src/odtwarzacz.js`: cameras, frame loop, controls and HUD.
- `src/dzwiek.js`: live Web Audio synthesis for engine, tyre and weather effects. The public snapshot does not contain the soundtrack.

## Tests

```sh
node projekt.cjs
node geometria-test.cjs
node test-zoom.cjs
node test-trasy.cjs
node test-przeszkody.cjs
node test-wypchniecie.cjs
node test-okolica.cjs
node test-lod.cjs
node test-teren.cjs
node test-pobocze.cjs
```

See [third-party credits](THIRD-PARTY-NOTICES.md). Third-party notices apply to their respective components; this snapshot does not declare a project-wide open-source license.

[Nikodem Szymański’s portfolio](https://www.nikodemszymanski.es)
