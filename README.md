# ÅNGSTRÖM

A walkable street corner from a hypothetical game: a foggy, Stockholm-like city where concrete towers have been built in the courtyards of turn-of-the-century blocks, and extra storeys stacked on the old roofs.

**[Walk around in the browser](https://martindbp.com/angstrom/)**

![The junction](screenshot.jpg)

Everything is generated in code with three.js: geometry, surface textures, signs and sound. There are no model or texture files.

## Controls

WASD to move, mouse to look, Shift to run, Space to jump, C to crouch, R to return to the start, M to mute, Esc for the menu. If it runs slowly, lower Graphics in the menu. Needs WebGL 2.

### VR

Open the page in a headset browser (or a desktop browser with a connected headset) and choose **Enter VR**. Left stick walks, grip runs, right stick snap-turns. Hold the trigger or pinch to aim a jump and release to go. B returns to the start. You can also just walk around your room. In VR the scene renders without reflections and post-processing.

## Run locally

There is no build step. JavaScript modules need to be served over http:

```sh
./serve.sh        # http://localhost:8080
```

## Code

| File | Contents |
| --- | --- |
| `src/build.js` | Geometry kit: façades with real openings, mouldings, balconies |
| `src/city.js` | Street plan, buildings, towers, collision |
| `src/materials.js` | Procedural surface shaders, fog, sky |
| `src/props.js` | Street furniture, cables, neon, cameras |
| `src/player.js`, `src/audio.js` | Movement and synthesised sound |
| `src/vr.js` | WebXR rig, walking and teleport |
| `src/main.js` | Lighting, reflections, post-processing, input |

three.js is included in `vendor/three` under its MIT license.
