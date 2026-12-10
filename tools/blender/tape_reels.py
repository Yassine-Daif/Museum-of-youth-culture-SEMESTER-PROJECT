# Split the two reels of the Tripo tape recorder into their own objects, pivot at the hub, so they can spin.
# Centres measured on a front orthographic render of public/models/tape.glb (front of the machine = +X).
# blender -b --factory-startup -P tools/blender/tape_reels.py -- public/models/tape.glb
import bpy, sys, bmesh
from mathutils import Vector
path = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
REELS = {'reel_l': (-0.1497, 0.309), 'reel_r': (0.0756, 0.309)}
R, X0, X1 = 0.097, -0.128, -0.095
for name, (cy, cz) in REELS.items():
    bm = bmesh.new(); bm.from_mesh(body.data)
    inside = lambda v: X0 < v.co.x < X1 and (v.co.y - cy) ** 2 + (v.co.z - cz) ** 2 < R * R
    keep = [f for f in bm.faces if all(inside(v) for v in f.verts)]
    print(name, len(keep), 'faces')
    piece = bm.copy()
    ids = {f.index for f in keep}
    bmesh.ops.delete(piece, geom=[f for f in piece.faces if f.index not in ids], context='FACES')
    bmesh.ops.delete(bm, geom=keep, context='FACES')
    me = bpy.data.meshes.new(name); piece.to_mesh(me); piece.free()
    bm.to_mesh(body.data); bm.free()
    for m in body.data.materials: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    xs = [v.co.x for v in me.vertices] or [X0]
    hub = Vector(((min(xs) + max(xs)) / 2, cy, cz))
    me.transform(__import__('mathutils').Matrix.Translation(-hub)); ob.location = hub
body.name = 'recorder'
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_image_format='WEBP', export_image_quality=82,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
print('DONE')
