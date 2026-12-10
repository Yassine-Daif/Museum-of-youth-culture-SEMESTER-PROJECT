# Triton from Tripo (image -> 3D, "generate by parts", geometry only) to a web model.
# blender -b --factory-startup -P triton_tripo.py -- --src triton_parts_raw.glb --glb public/models/triton-tripo.glb [--render out.png]
# The source must be decoded first (tools/blender/unmeshopt.mjs): Blender cannot read EXT_meshopt_compression.
# Result: real size (front tyre ~0.66 m), front towards +X (three.js +X), ground at 0, origin midway between axles.
# Nodes: frame, front_end, wheel_front, wheel_rear, engine (with kickstart), tank, seat, clipons, pipes.
import bpy, sys, math, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv), 2)}

GROUPS = {
    'engine': [2, 10, 11, 28, 12, 20, 59, 66, 46, 63, 70, 51, 77, 78, 79, 57, 37, 61],
    'tank': [25, 67],
    'seat': [18, 41],
    'clipons': [31, 45, 50, 62, 72, 68],
    'pipes': [29, 33, 52, 69, 73, 24, 14],
    'front_end': [9, 30, 39, 40, 21, 43, 38, 34, 76, 47, 48],
    'wheel_front': [0, 3, 5, 15, 42],
    'wheel_rear': [1, 8, 22, 19, 32, 71, 58, 23, 44],
}  # everything else is frame
NAMES = {61: 'kickstart', 60: 'gear_lever', 25: 'tank_body', 67: 'filler_cap', 18: 'seat_pad', 41: 'seat_hump',
         30: 'headlamp', 39: 'clock_speedo', 40: 'clock_tacho', 0: 'tyre_front', 8: 'tyre_rear', 3: 'rim_front', 1: 'rim_rear',
         29: 'header_left', 33: 'header_right', 24: 'silencer_left', 14: 'silencer_right', 20: 'primary_cover', 10: 'barrels', 2: 'cylinder_head'}
# finish per part; default by group
FINISH = {
    'chrome': [3, 1, 30, 29, 33, 24, 14, 69, 73, 52, 67, 39, 40, 27, 13, 47, 48, 50, 62, 72, 21, 43],
    'alu': [25, 12, 20, 59, 66, 46, 63, 2, 51, 77, 11, 28, 5, 22, 15, 42, 41, 70, 78, 79],
    'rubber': [0, 8, 38, 34, 35],
    'leather': [18],
    'steel': [36, 16, 19, 32, 71, 58, 23, 44, 60, 61, 64, 65, 55],
    'iron': [10],
    'grip': [31, 45],
}
TRI_BUDGET = 200_000
KEEP = {3: 26000, 1: 26000, 0: 9000, 8: 9000, 25: 9000, 10: 9000, 7: 8000, 4: 7000}

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=opt['src'])
parts = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    parts[int(o.name.replace('tripo_part_', ''))] = o
total = sum(len(o.data.polygons) for o in parts.values())
print('PARTS', len(parts), 'TRIS', total)

# bake transforms, then scale / turn / ground everything together
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        for c in o.children:
            mw = c.matrix_world.copy(); c.parent = None; c.matrix_world = mw
        bpy.data.objects.remove(o, do_unlink=True)
S = 0.66 / parts[0].dimensions.z  # front tyre height -> 0.66 m
M = Matrix.Rotation(math.radians(90), 4, 'Z') @ Matrix.Scale(S, 4)
for o in parts.values():
    o.data.transform(M @ o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
def box(objs):
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        for v in o.data.vertices:
            lo = Vector(map(min, lo, v.co)); hi = Vector(map(max, hi, v.co))
    return lo, hi
lo, hi = box(parts.values())
fw = sum(box([parts[0]]), Vector()) / 2; rw = sum(box([parts[8]]), Vector()) / 2
shift = Vector(((fw.x + rw.x) / 2, (lo.y + hi.y) / 2, lo.z))
for o in parts.values():
    o.data.transform(Matrix.Translation(-shift))
print('SIZE', tuple(round(v, 3) for v in (hi - lo)), 'WHEELBASE', round(fw.x - rw.x, 3), 'SCALE', round(S, 3))

# diet
rest = TRI_BUDGET - sum(KEEP.values())
others = sum(len(o.data.polygons) for k, o in parts.items() if k not in KEEP)
for k, o in parts.items():
    n = len(o.data.polygons)
    target = KEEP.get(k) or max(600, int(n * rest / others))
    if n > target:
        m = o.modifiers.new('web', 'DECIMATE'); m.ratio = target / n
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='web') if o.modifiers else None
    o.select_set(False)
for o in parts.values():
    o.select_set(True)
bpy.context.view_layer.objects.active = next(iter(parts.values()))
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
bpy.ops.object.select_all(action='DESELECT')
print('TRIS_AFTER', sum(len(o.data.polygons) for o in parts.values()))

# materials: real finishes, not baked colour
def mat(name, color, metal, rough, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if coat:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.05
    return m
MATS = {
    'chrome': mat('chrome', (0.92, 0.92, 0.94), 1.0, 0.08),
    'alu': mat('polished_alloy', (0.86, 0.86, 0.85), 1.0, 0.22),
    'paint': mat('black_enamel', (0.012, 0.012, 0.013), 0.0, 0.3, coat=1.0),
    'rubber': mat('rubber', (0.025, 0.025, 0.025), 0.0, 0.88),
    'leather': mat('black_leather', (0.03, 0.026, 0.024), 0.0, 0.55),
    'steel': mat('dark_steel', (0.35, 0.35, 0.36), 1.0, 0.45),
    'iron': mat('cast_iron_fins', (0.55, 0.55, 0.56), 0.9, 0.45),
    'grip': mat('grip', (0.04, 0.04, 0.04), 0.0, 0.7),
}
finish = {k: f for f, ids in FINISH.items() for k in ids}
for k, o in parts.items():
    o.data.materials.clear()
    o.data.materials.append(MATS[finish.get(k, 'paint')])

# groups
member = {k: g for g, ids in GROUPS.items() for k in ids}
root = bpy.data.objects.new('TritonTripo', None); bpy.context.scene.collection.objects.link(root)
nodes = {}
for g in ['frame', *GROUPS]:
    e = bpy.data.objects.new(g, None); bpy.context.scene.collection.objects.link(e); e.parent = root; nodes[g] = e
for k, o in parts.items():
    o.name = NAMES.get(k, f'p{k:02d}')
    o.data.name = o.name
    o.parent = nodes[member.get(k, 'frame')]
# kickstart pivots at the end nearest the engine
ks = parts[61]
l2, h2 = box([ks]); eng = sum(box([parts[k] for k in GROUPS['engine'] if k != 61]), Vector()) / 2
piv = Vector((l2.x if abs(l2.x - eng.x) < abs(h2.x - eng.x) else h2.x, (l2.y + h2.y) / 2, (l2.z + h2.z) / 2))
ks.data.transform(Matrix.Translation(-piv)); ks.location = piv
for g, e in nodes.items():
    print('GROUP', g, len(e.children))

if 'glb' in opt:
    os.makedirs(os.path.dirname(os.path.abspath(opt['glb'])), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=opt['glb'], export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10)
    print('GLB', opt['glb'], os.path.getsize(opt['glb']))

if 'render' in opt:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.5, 0.5, 0.52, 1); bg.inputs[1].default_value = 0.6
    for loc, e in [((2.5, -3, 3), 900), ((-3, 2, 2), 400), ((0, 3, 1.5), 300)]:
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = e; l.data.size = 2; l.location = loc
        l.rotation_euler = (Vector((0, 0, 0.5)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(l)
    bpy.ops.mesh.primitive_plane_add(size=20)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (2.2, -3.4, 1.15); cam.data.lens = 50
    cam.rotation_euler = (Vector((0, 0, 0.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = opt['render']
    bpy.ops.render.render(write_still=True)
