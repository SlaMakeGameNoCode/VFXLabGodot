// VFX.LAB MCP tool definitions, shared by the bridge (app/mcp.mjs) and the server (app/server.mjs).

export const VERSION = '0.1.0';

export const INSTRUCTIONS = `VFX.LAB builds stylized game VFX (particles, ribbons, shader meshes) on a timeline and exports them to Godot.
Before building or changing an effect, call get_guide once and follow its rules. Call get_schema with a layer type before
setting fields you have not used yet. Work in a loop: edit → render → look at the contact sheet → fix. Never report an effect
as done without looking at a render. Export to Godot with export_godot only after the renders look right.`;

const num = { type: 'number' }, str = { type: 'string' }, bool = { type: 'boolean' };
const vec3 = { type: 'array', items: num, minItems: 3, maxItems: 3 };
const camSchema = {
  type: 'string', enum: ['project', 'view'],
  description: '"project" (default) renders from the effect\'s saved camera; "view" uses whatever the user is looking at in the editor.'
};

export const TOOLS = [
  {
    name: 'status', editor: false,
    description: 'Is the VFX.LAB app running, how many editor windows are connected, and which effect is open.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'get_guide', editor: false,
    description: 'The VFX rules: how the engine works, recipes for common game effects, brightness and timing budgets, texture rules and the Godot export contract. Read it before building an effect. Pass section to get one heading only.',
    inputSchema: { type: 'object', properties: { section: { ...str, description: 'Part of a heading, e.g. "Godot" or "recipes". Omit for the whole guide.' } } }
  },
  {
    name: 'get_schema', editor: true,
    description: 'Field spec of a layer type (every field with kind, range, options, hint, when it applies, and the defaults). Without type: layer types, sprites, patterns, curve presets, path templates, looks, palettes, surface styles, camera presets.',
    inputSchema: { type: 'object', properties: { type: { type: 'string', enum: ['particles', 'ribbon', 'mesh', 'screen', 'occluder', 'media', 'manga', 'text'] } } }
  },
  {
    name: 'list_effects', editor: true,
    description: 'Effects in the library: the starter effects, the ones in js/my-effects.js and the saved ones in effects/*.json.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'open_effect', editor: true,
    description: 'Open an effect by library name, or from a .json effect file on disk. Replaces what is open (the user can undo).',
    inputSchema: { type: 'object', properties: { name: str, group: { ...str, description: 'Library group id when the name is not unique, e.g. cj-procedural, rpg-sword (see list_effects).' }, path: { ...str, description: 'Absolute path of a VFX.LAB .json effect file.' } } }
  },
  {
    name: 'new_effect', editor: true,
    description: 'Start an empty effect.',
    inputSchema: {
      type: 'object', required: ['name'], properties: {
        name: str, duration: { ...num, description: 'Seconds, 0.2–30. Default 1.2.' }, loop: { ...bool, description: 'false for one-shot effects (hits, slashes); true for auras and loops.' },
        bg: str, figure: { ...bool, description: 'Show the 1.75-unit mannequin for scale.' },
        camera: { type: 'object', description: 'Camera: {preset: front|top-down|three-quarter|side|iso} and/or {theta, phi, dist, target:[x,y,z]}.' }
      }
    }
  },
  {
    name: 'get_effect', editor: true,
    description: 'Summary of the open effect (camera, paths, media, layers with key fields). Pass layer or path (id or name) for that object\'s full JSON, or full:true for the whole effect.',
    inputSchema: { type: 'object', properties: { layer: str, path: str, full: bool } }
  },
  {
    name: 'edit', editor: true,
    description: `Apply a batch of operations as one undo step. If any op fails, nothing changes. Ops:
- {op:"add_layer", type, props, before?|after?|index?} — props are layer fields (see get_schema). Later layers draw on top.
- {op:"set_layer", layer, props}   - {op:"remove_layer", layer}   - {op:"duplicate_layer", layer, props?}   - {op:"move_layer", layer, before?|after?|index?}
- {op:"add_path", name, points:[[x,y,z],...] | template:"Arc" | arc:{center, radius, from, to (degrees), plane: ground|upright|side, scale?:[sx,sy], segments?}, closed?}
- {op:"set_path", path, points|template|arc, closed?, name?}   - {op:"remove_path", path}
- {op:"set_project", name?, duration?, loop?, bg?, exposure?, bloom?:{strength,radius,threshold}, figure?}
- {op:"set_camera", preset?, theta?, phi?, dist?, target?}   - {op:"set_look", name?, props?}   - {op:"recolor", palette}   - {op:"remove_media", media}
Shorthands inside props: grad as ["#hex",...] (even spacing) or [[t,"#hex"],...]; curves (alphaCurve, sizeCurve, visCurve) as a preset name ("flat","up","down","bell","pop","fade","inOut","grow") or [[t,v],...]; pathId and mediaId accept names. Units: 1 unit = 1 metre, y is up, the mannequin is 1.75 tall. Returns created ids and warnings (unknown fields, out-of-range values, layers that end after the effect).`,
    inputSchema: { type: 'object', required: ['ops'], properties: { ops: { type: 'array', items: { type: 'object' } } } }
  },
  {
    name: 'render', editor: true,
    description: 'Render frames of the open effect and return a labelled contact sheet image to look at. PNG frames are also written to disk. Use it after every meaningful edit.',
    inputSchema: {
      type: 'object', properties: {
        times: { type: 'array', items: num, description: 'Seconds to render. Default: count frames spread over the effect.' },
        count: { ...num, description: 'Frames when times is omitted. Default 9.' },
        width: { ...num, description: 'Default 960.' }, height: { ...num, description: 'Default 540.' },
        clean: { ...bool, description: 'Default true: black background, no flash or shake, no backdrop. false keeps backdrops, flash and shake as in the editor.' },
        figure: { ...bool, description: 'Show the mannequin (default: the effect\'s setting).' },
        camera: camSchema,
        out_dir: { ...str, description: 'Where to write the PNG frames. Default <VFXLAB_DATA>/renders/<effect>/<time>/ (VFXLAB_DATA defaults to ~/.vfx-lab).' },
        save_frames: { ...bool, description: 'Default true.' }
      }
    }
  },
  {
    name: 'import_texture', editor: true,
    description: 'Import an image or video file as a texture of the open effect, and optionally put it on a layer: as a particle sprite (sprite sheets supported) or as the surface pattern of a ribbon or mesh.',
    inputSchema: {
      type: 'object', required: ['path'], properties: {
        path: { ...str, description: 'Absolute path of a PNG, JPG, WebP, MP4 or WebM file.' }, name: str,
        apply: {
          type: 'object', description: 'Put it on a layer.', properties: {
            layer: str, as: { type: 'string', enum: ['sprite', 'pattern'] },
            cols: { ...num, description: 'Sprite sheet columns.' }, rows: { ...num, description: 'Sprite sheet rows.' }, fps: { ...num, description: 'Sprite sheet fps; 0 plays it once over each particle life.' },
            blackIsClear: { ...bool, description: 'Sprite: black is see-through (for textures on black).' }, useColors: { ...bool, description: 'Keep the texture colours instead of the layer gradient.' }
          }
        }
      }
    }
  },
  {
    name: 'save_effect', editor: true,
    description: 'Save the open effect to effects/<name>.json in the VFX.LAB folder. Saved effects appear at the top of the library in every window.',
    inputSchema: { type: 'object', properties: { name: { ...str, description: 'Defaults to the effect name.' } } }
  },
  {
    name: 'export_godot', editor: true,
    description: 'Bake the open effect into a cropped sprite-sheet flipbook with alpha and write a Godot 4 scene that plays it: <name>.png, <name>.tscn (root script: play(), finished signal, screen_event signal for shake/flash, frees itself), and <name>.vfxlab.json (source, reopenable). Returns a preview of the sheet.',
    inputSchema: {
      type: 'object', properties: {
        godot_project: { ...str, description: 'Folder that holds project.godot.' },
        folder: { ...str, description: 'Folder inside the Godot project. Default vfx/<name>.' },
        out_dir: { ...str, description: 'Instead of godot_project+folder: an absolute folder inside a Godot project.' },
        name: { ...str, description: 'File base name, snake_case. Default from the effect name.' },
        mode: { type: 'string', enum: ['2d', '3d'], description: '2d (default): Node2D + AnimatedSprite2D. 3d: Node3D + billboard AnimatedSprite3D.' },
        fps: { ...num, description: 'Default 30.' }, max_cell: { ...num, description: 'Longest side of one frame in pixels. Default 256.' },
        width: { ...num, description: 'Render width before cropping. Default 1280.' }, height: { ...num, description: 'Default 720.' },
        anchor: { ...vec3, description: 'World point that becomes the node origin (where you spawn it in the game). Default [0,0,0].' },
        alpha: { type: 'string', enum: ['luma', 'dual'], description: 'luma (default): alpha from brightness, right for glowing additive effects. dual: renders on black and white to recover true alpha, for solid smoke, ink or paint.' },
        blend: { type: 'string', enum: ['add', 'mix'], description: 'Godot blend mode. Default add for luma, mix for dual. 3d always uses mix.' },
        loop: { ...bool, description: 'Default: the effect\'s loop setting.' },
        trim: { ...bool, description: 'Drop empty frames at the end of one-shot effects. Default true.' },
        camera: camSchema,
        verify: { ...bool, description: 'Run Godot headless to import the files and load the scene. Default true when a godot binary is found.' }
      }
    }
  },
  {
    name: 'export_video', editor: true,
    description: 'Render the whole effect to an MP4 for review (needs ffmpeg).',
    inputSchema: {
      type: 'object', properties: {
        path: { ...str, description: 'Output .mp4 path. Default <VFXLAB_DATA>/videos/<effect>.mp4.' },
        fps: num, width: num, height: num, clean: bool, figure: bool, camera: camSchema
      }
    }
  }
];
