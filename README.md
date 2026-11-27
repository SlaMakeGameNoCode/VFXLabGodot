# VFX.LAB for Godot

A browser tool for drawing stylized 3D game effects, extended so an AI agent can build them over MCP and export them straight into Godot 4.

Based on [VFX.LAB](https://github.com/spellbound-labs/vfx.lab) by Spellbound Labs (SB.Labs), MIT licence.

## What it does

- **Effects on a path.** Draw a 3D path in the viewport; particles, ribbons and shader meshes follow it.
- **Layers and a timeline.** Each effect is a stack of layers (particles, ribbon, shader mesh, screen flash and shake, occluder, media, manga overlay, SFX lettering), each with its own start, duration and curves. Every frame is a pure function of time, so the timeline scrubs cleanly.
- **Starter effects**, from Arcane Comet and Crescent Slash to Manga Impact and Heart Flutter, plus Fire & Ice Slash and Dr Strange.
- **16 looks** and **10 palettes**, one click each.
- **Your own media and textures** as backdrops, cards, particle sprites (sprite sheets too) or surface patterns.
- **AI control over MCP**: an agent reads the field spec, edits layers, renders frames to look at, swaps textures, saves and exports.
- **Godot export**: a cropped sprite sheet with alpha plus a ready `.tscn` scene.

## Requirements

- Node.js 18 or newer (no npm packages needed).
- A browser with WebGL2. Three.js r128 and the fonts load from public CDNs, so the first load needs a connection.
- Optional: `godot` (4.x) on the PATH to check exported scenes, `ffmpeg` for video export.

## Run it

```sh
git clone https://github.com/SlaMakeGameNoCode/VFXLabGodot
cd VFXLabGodot
node app/server.mjs --open      # serves http://127.0.0.1:8137/ and opens it
```

The editor also works as a plain static page (`python3 -m http.server`), without the AI control channel.

## Connect an AI over MCP

The repository ships no MCP configuration of its own. Add the server to your AI client yourself; [`mcp.example.json`](mcp.example.json) is a blank template.

`app/mcp.mjs` is a stdio MCP server. When a tool needs the editor and none is open, it starts `app/server.mjs` and opens the editor in your default browser.

**Claude Code**

```sh
claude mcp add vfx-lab -- node /ABSOLUTE/PATH/TO/VFXLabGodot/app/mcp.mjs
```

**Claude Desktop, Cursor and other clients** that read an `mcpServers` block: copy `mcp.example.json` into the client's config and replace the path.

**opencode** (`opencode.json`):

```json
{ "mcp": { "vfx-lab": { "type": "local", "command": ["node", "/ABSOLUTE/PATH/TO/VFXLabGodot/app/mcp.mjs"], "enabled": true } } }
```

Then ask the agent for an effect, for example "make a one-shot ice slash seen from a top-down camera and export it to my Godot project at /path/to/game". The server tells the agent to read the rules first.

### Tools

| Tool | What it does |
| --- | --- |
| `get_guide` | The VFX rules in [`rules/vfx-rules.md`](rules/vfx-rules.md): workflow, which starter effect to begin from, brightness and timing budgets, texture and Godot export rules |
| `get_schema` | Every field of a layer type with range, options and hint |
| `list_effects`, `open_effect`, `new_effect`, `get_effect` | Library and the open effect |
| `edit` | Batched layer, path, camera, look and palette operations; one undo step; all-or-nothing |
| `render` | Renders frames and returns a labelled contact sheet image |
| `import_texture` | Imports an image or video and puts it on a layer as a sprite or a pattern |
| `save_effect` | Saves to `effects/<name>.json`; saved effects appear at the top of the library |
| `export_godot` | Sprite sheet + Godot 4 scene (see below) |
| `export_video` | MP4 for review (needs ffmpeg) |
| `status` | App and editor connection |

### Settings (environment variables, all optional)

| Variable | Default | Meaning |
| --- | --- | --- |
| `VFXLAB_PORT` | `8137` | Port of the app server |
| `VFXLAB_DATA` | `~/.vfx-lab` | Renders, videos and logs |
| `VFXLAB_WRITE_ROOTS` | your home folder | Folders the tools may write to (`:`-separated) |
| `VFXLAB_READ_ROOTS` | home + temp folder | Folders textures and effect files may be read from |
| `VFXLAB_GODOT` | `godot` | Godot binary used to check exports |
| `VFXLAB_FFMPEG` | `ffmpeg` | ffmpeg binary |
| `VFXLAB_LAUNCH` | none | Your own command that starts the app and opens an editor window |

Put them in the `env` block of your MCP configuration. The server only listens on 127.0.0.1 and refuses requests from other web origins.

## Game effect library

The `library/` folder ships the 14 effects built into the Castle Journey game (explosions, hits, smoke, dust, shield, portal, lightning, healing and more). The editor lists them under **Library**, and the MCP tools `list_effects` / `open_effect {name, group}` reach them. They are approximations rebuilt from the game's own settings and can be edited and exported to Godot like any other effect. See [`library/README.md`](library/README.md).

You can add your own: put effects in a `library-private/` folder with the same layout (`index.json`, `fx/`, `textures/`, `meshes.json`). It is read next to `library/` and is ignored by git, so game assets you are not allowed to publish stay on your machine. Imported 3D models are drawn by `mesh` layers with `prim: "custom"`.

## Godot export

`export_godot` bakes the timeline from the effect's camera into a cropped sprite sheet with alpha and writes, in `res://vfx/<name>/` by default:

| File | Content |
| --- | --- |
| `<name>.png` | Sprite sheet |
| `<name>.tscn` | `Node2D` root with an `AnimatedSprite2D` (or `Node3D` with a billboard `AnimatedSprite3D`). Its built-in script plays on ready, has `play()`, emits `finished` and `screen_event(shake, freq, flash, duration)` for the effect's screen shake and flash, and frees one-shot effects when done |
| `<name>.vfxlab.json` | The source effect, to reopen, edit and export again over the same paths |

Alpha comes from brightness (`luma`, with additive blending) for glowing effects, or from rendering on black and white (`dual`, normal blending) for solid smoke and ink. When `godot` is on the PATH, the tool imports the files and loads the scene headless to check it.

```gdscript
var fx = preload("res://vfx/ice_slash/ice_slash.tscn").instantiate()
fx.position = hit_position
fx.screen_event.connect(func(shake, freq, flash, dur): camera_shake(shake * fx.PX_PER_UNIT, dur))
add_child(fx)
```

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell and styles |
| `js/engine.js` | Rendering engine: effect layers, post-processing, looks |
| `js/presets.js` | Layer defaults, path templates, starter effects, looks, palettes |
| `js/my-effects.js` | Extra starter effects (Fire & Ice Slash, Dr Strange) |
| `js/editor.js` | Editor UI: viewport tools, timeline, inspector, library, export |
| `js/control.js` | Control channel inside the page, used by the MCP tools |
| `app/server.mjs` | App server: static files, control channel, tool implementations |
| `app/mcp.mjs`, `app/tools.mjs` | MCP stdio server and tool definitions |
| `app/godot.mjs` | Godot scene writer |
| `rules/vfx-rules.md` | Rules the agent follows (Vietnamese) |
| `effects/` | Your saved effects (not committed) |

Work in the editor is autosaved in the browser's local storage.

## License

[MIT](LICENSE) © 2026 Spellbound Labs.
