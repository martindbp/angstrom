# ÅNGSTRÖM

A walkable street corner from a hypothetical game: a foggy, Stockholm-like city where concrete towers have been built in the courtyards of turn-of-the-century blocks, and extra storeys stacked on the old roofs.

**[Walk around in the browser](https://martindbp.com/angstrom/)**

![The junction](screenshot.jpg)

Everything is generated in code with three.js: geometry, surface textures, signs and sound. There are no model or texture files.

## Controls

WASD to move, mouse to look, Shift to run, Space to jump, C to crouch, R to return to the start, M to mute, Esc for the menu. If it runs slowly, lower Graphics in the menu. Needs WebGL 2.

### VR

Open the page in a headset browser (or a desktop browser with a connected headset) and choose **Enter VR**. Left stick walks, grip runs, right stick snap-turns. Hold the trigger or pinch to aim a jump and release to go. B returns to the start. You can also just walk around your room. In VR the scene renders without reflections and post-processing.

### Mobile renderer

Two renderers share the same city. **Full** computes surfaces and lights per pixel. **Mobile**, for standalone headsets and phones, bakes them once at load: every surface into a texture array, all lighting into the vertices. It then draws spatial chunks with about one texture fetch per pixel. Headset and phone browsers start in Mobile; everything else starts in Full.

Switch at any time under **Settings** in the menu, or in the headset with X or Y (left-hand pinch with hand tracking). The *Smooth*, *Balanced* and *Sharp* presets set the detail distance, texture size, wet sheen, halos, mist, foveation, refresh rate and resolution, and each can be changed on its own. Choices are remembered. `?mode=mobile` or `?mode=full` in the address forces one.

## Run locally

There is no build step. JavaScript modules need to be served over http:

```sh
./serve.sh        # http://localhost:8080
```

## Code

| File | Contents |
| --- | --- |
| `data/` | The world as data: city plan, building drawings, signs |
| `src/plan.js` | Loads the data, keeps track of who owns what, moves blocks |
| `src/kit.js` | Building types generated from a few numbers in the plan |
| `src/build.js` | Geometry kit: façades with real openings, mouldings, balconies |
| `src/city.js` | Street plan, buildings, towers, collision |
| `src/materials.js` | Procedural surface shaders, fog, sky |
| `src/props.js` | Street furniture, cables, neon, cameras |
| `src/player.js`, `src/audio.js` | Movement and synthesised sound |
| `src/mobile.js` | Baked mobile renderer |
| `src/settings.js`, `src/panel.js` | Options, presets and the in-headset panel |
| `src/vr.js` | WebXR rig, walking and teleport |
| `src/main.js` | Lighting, reflections, post-processing, input |

three.js is included in `vendor/three` under its MIT license.

## World tools

`tools/serve.py` starts the World Desk, a local page with the city plan, building drawings, reference overlay and notes: http://localhost:8090/tools/desk.html

`tools/plan.py widen north 3 ne` drafts a change to the plan and reports what follows, what adapts and what conflicts. Then `tools/plan.py apply` or `discard`. `tools/audit.py` looks for loose parts, buried parts, wires through walls and flickering surfaces. Both need Chrome. `tools/car.sh` takes close-up pictures of the parked car.
