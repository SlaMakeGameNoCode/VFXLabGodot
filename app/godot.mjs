// Writes a Godot 4 scene (.tscn) that plays a baked VFX.LAB flipbook.

const q = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const f = v => { const n = Math.round(v * 10000) / 10000; return Number.isInteger(n) ? n.toFixed(1) : String(n); };
function color(hex, a = 1) {
  const h = String(hex || '#ffffff').replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, c => c + c) : h, 16);
  return `Color(${f(((n >> 16) & 255) / 255)}, ${f(((n >> 8) & 255) / 255)}, ${f((n & 255) / 255)}, ${f(a)})`;
}
export const snake = s => String(s || 'effect').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'effect';
export const pascal = s => snake(s).split('_').map(w => w[0].toUpperCase() + w.slice(1)).join('').replace(/^(\d)/, 'Vfx$1');

function script(mode, meta) {
  const base = mode === '3d' ? 'Node3D' : 'Node2D', spr = mode === '3d' ? 'AnimatedSprite3D' : 'AnimatedSprite2D';
  const ev = meta.events.map(e => `\t{"t": ${f(e.t)}, "dur": ${f(e.dur)}, "shake": ${f(e.shake || 0)}, "freq": ${f(e.freq || 0)}, "flash": ${color(e.flash, e.flashAmt || 0)}},`).join('\n');
  return `extends ${base}
## ${meta.title} — exported from VFX.LAB (${meta.frames} frames, ${meta.fps} fps, ${meta.loop ? 'looping' : 'one-shot'}).
## Spawn it where the effect happens. It plays on ready; one-shot effects free themselves when done.
## Connect screen_event to your camera for the shake and flash that were in the effect.

signal finished
signal screen_event(shake: float, freq: float, flash: Color, duration: float)

@export var autoplay := true
@export var free_on_finish := true
@export var speed_scale := 1.0

## Screen shake and flash from the effect's screen layers. shake is in world units (1 unit = 1 m in VFX.LAB),
## multiply by PX_PER_UNIT for a 2D camera offset. flash.a is the flash strength.
const EVENTS := [
${ev}
]
## Pixels of the baked frames per VFX.LAB world unit at the anchor point.
const PX_PER_UNIT := ${f(meta.pxPerUnit)}
const LOOPING := ${meta.loop ? 'true' : 'false'}

@onready var sprite: ${spr} = $Sprite


func _ready() -> void:
\tsprite.animation_finished.connect(_on_finished)
\tif autoplay:
\t\tplay()


func play() -> void:
\tsprite.speed_scale = speed_scale
\tsprite.stop()
\tsprite.play(&"default")
\tfor e in EVENTS:
\t\tget_tree().create_timer(e["t"] / speed_scale, false).timeout.connect(_emit_event.bind(e))


func _emit_event(e: Dictionary) -> void:
\tscreen_event.emit(e["shake"], e["freq"], e["flash"], e["dur"] / speed_scale)


func _on_finished() -> void:
\tfinished.emit()
\tif free_on_finish and not LOOPING:
\t\tqueue_free()
`;
}

export function sceneText({ title, resPng, mode = '2d', blend = 'add', meta }) {
  const out = ['[gd_scene format=3]', '', `[ext_resource type="Texture2D" path=${q(resPng)} id="1_sheet"]`, ''];
  for (let i = 0; i < meta.frames; i++) {
    const x = (i % meta.cols) * meta.cellW, y = Math.floor(i / meta.cols) * meta.cellH;
    out.push(`[sub_resource type="AtlasTexture" id="AtlasTexture_f${i}"]`, 'atlas = ExtResource("1_sheet")', `region = Rect2(${x}, ${y}, ${meta.cellW}, ${meta.cellH})`, '');
  }
  const frames = Array.from({ length: meta.frames }, (_, i) => `{\n"duration": 1.0,\n"texture": SubResource("AtlasTexture_f${i}")\n}`).join(', ');
  out.push('[sub_resource type="SpriteFrames" id="SpriteFrames_vfx"]', `animations = [{\n"frames": [${frames}],\n"loop": ${meta.loop},\n"name": &"default",\n"speed": ${f(meta.fps)}\n}]`, '');
  out.push('[sub_resource type="GDScript" id="GDScript_vfx"]', `script/source = ${q(script(mode, Object.assign({ title }, meta)))}`, '');
  const useAdd = mode === '2d' && blend === 'add';
  if (useAdd) out.push('[sub_resource type="CanvasItemMaterial" id="CanvasItemMaterial_add"]', 'blend_mode = 1', '');
  const root = pascal(title);
  if (mode === '3d') {
    out.push(`[node name=${q(root)} type="Node3D"]`, 'script = SubResource("GDScript_vfx")', '',
      '[node name="Sprite" type="AnimatedSprite3D" parent="."]', `offset = Vector2(${f(meta.offset[0])}, ${f(-meta.offset[1])})`,
      `pixel_size = ${f(1 / Math.max(1e-6, meta.pxPerUnit))}`, 'billboard = 1', 'sprite_frames = SubResource("SpriteFrames_vfx")', '');
  } else {
    out.push(`[node name=${q(root)} type="Node2D"]`, 'script = SubResource("GDScript_vfx")', '',
      '[node name="Sprite" type="AnimatedSprite2D" parent="."]');
    if (useAdd) out.push('material = SubResource("CanvasItemMaterial_add")');
    out.push('sprite_frames = SubResource("SpriteFrames_vfx")', `offset = Vector2(${f(meta.offset[0])}, ${f(meta.offset[1])})`, '');
  }
  return out.join('\n');
}

// Godot-side check: load the scene, instance it, report frame count. Run with: godot --headless --path <proj> -s <this file>
export const VERIFY_GD = (resScene) => `extends SceneTree
func _init() -> void:
\tvar ps = load(${q(resScene)})
\tif ps == null:
\t\tprint("VFXLAB_VERIFY FAIL cannot load scene")
\t\tquit(1)
\t\treturn
\tvar n = ps.instantiate()
\tvar s = n.get_node("Sprite")
\tvar sf = s.sprite_frames
\tvar t = sf.get_frame_texture(&"default", 0)
\tprint("VFXLAB_VERIFY OK root=%s type=%s frames=%d fps=%s loop=%s frame_size=%s" % [n.name, n.get_class(), sf.get_frame_count(&"default"), sf.get_animation_speed(&"default"), sf.get_animation_loop(&"default"), t.get_size()])
\tn.free()
\tquit(0)
`;
