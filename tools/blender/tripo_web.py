# Make one Tripo model ready for the web: real-world size, standing on the ground, centred, lighter mesh and textures.
# Tripo GLBs come meshopt-compressed: decode first with  node tools/unmeshopt.mjs in.glb raw.glb
# blender -b --factory-startup -P tools/blender/tripo_web.py -- --src raw.glb --glb assets/tripo/x.glb (or public/models/x.glb when the site loads it directly)
#         [--height 1.2 | --length 2.0 | --width 0.6] [--yaw 90] [--tris 40000] [--tex 1024] [--render out.png]
import bpy, sys, os, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv), 2)}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=opt['src'])
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']

# one object, transforms applied, so sizes and pivots are honest
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
for o in list(bpy.context.scene.objects):
    if o is not obj:
        bpy.data.objects.remove(o)
obj.name = os.path.splitext(os.path.basename(opt['glb']))[0]

# Tripo faces the camera along -Y; turn it if asked (degrees around Z)
if 'yaw' in opt:
    obj.data.transform(Matrix.Rotation(math.radians(float(opt['yaw'])), 4, 'Z'))

def bounds():
    vs = [v.co for v in obj.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return lo, hi

lo, hi = bounds()
size = hi - lo
s = 1.0
if 'height' in opt: s = float(opt['height']) / size.z
elif 'length' in opt: s = float(opt['length']) / size.x
elif 'width' in opt: s = float(opt['width']) / size.y
centre = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
obj.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation(-centre))
obj.data.update()

# lighter mesh
tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
target = int(opt.get('tris', 40000))
if tris > target:
    m = obj.modifiers.new('web', 'DECIMATE'); m.ratio = target / tris
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))

# lighter textures
cap = int(opt.get('tex', 1024))
for im in bpy.data.images:
    if im.size[0] > cap:
        im.scale(cap, max(1, int(im.size[1] * cap / im.size[0])))

lo, hi = bounds()
print('SIZE', tuple(round(v, 3) for v in (hi - lo)), 'TRIS', sum(len(p.vertices) - 2 for p in obj.data.polygons))

os.makedirs(os.path.dirname(os.path.abspath(opt['glb'])), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=opt['glb'], export_format='GLB', export_yup=True, export_apply=True,
                          export_image_format='WEBP', export_image_quality=80,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
print('GLB', opt['glb'], os.path.getsize(opt['glb']))

if 'render' in opt:  # quick look, to check scale and orientation without opening the site
    sc = bpy.context.scene
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 800, 600
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[1].default_value = 1.0
    d = max(hi - lo) * 2.2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = Vector((d * 0.75, -d, d * 0.55))
    cam.rotation_euler = (Vector((0, 0, (hi.z - lo.z) / 2)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = opt['render']
    bpy.ops.render.render(write_still=True)
