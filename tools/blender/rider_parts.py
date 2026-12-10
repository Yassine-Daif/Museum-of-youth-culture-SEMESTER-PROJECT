# Split the two wheels out of the Tripo rider + Triton (public/models/rider.glb, made by tripo_web.py with the front
# facing +X, lateral Y, up Z) so the ride can spin them. Each wheel is found from the geometry itself: the lowest
# point of the tyre gives the hub's x, the front-most (or rear-most) point at hub height gives the radius.
# Run:  blender -b --factory-startup -P rider_parts.py -- --glb public/models/rider.glb
import sys, math
import bpy, bmesh
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2)}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=opt['glb'])
body = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
body.name = 'bike'
mw = body.matrix_world
V = [mw @ v.co for v in body.data.vertices]
MID = 0.035  # the tyre's centre plane


def hub(front):
    side = [v for v in V if (v.x > 0.25 if front else v.x < -0.25)]
    low = min(v.z for v in side)
    contact = [v for v in side if v.z < low + 0.006 and abs(v.y) < MID]
    hx = sum(v.x for v in contact) / len(contact)
    # first guess of the radius, then the extreme point of the tyre at hub height
    r = 0.3
    for _ in range(3):
        ring = [v for v in side if abs(v.z - (low + r)) < 0.02 and abs(v.y) < MID]
        edge = max(v.x for v in ring) if front else min(v.x for v in ring)
        r = abs(edge - hx)
    return Vector((hx, 0.0, low + r)), r


bpy.context.view_layer.objects.active = body
for name, front in (('wheel_front', True), ('wheel_rear', False)):
    c, r = hub(front)
    print(name, 'hub', [round(x, 4) for x in c], 'r', round(r, 4))
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(body.data)
    for f in bm.faces:
        f.select = all(math.hypot(v.co.x - c.x, v.co.z - c.z) < r * 0.97 and abs(v.co.y) < 0.055 for v in f.verts)
    bmesh.update_edit_mesh(body.data)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    part = next(o for o in bpy.context.selected_objects if o is not body)
    part.name = name
    bpy.context.scene.cursor.location = c
    bpy.ops.object.select_all(action='DESELECT')
    part.select_set(True)
    bpy.context.view_layer.objects.active = part
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    part.select_set(False)
    bpy.context.view_layer.objects.active = body
    print(name, 'faces', len(part.data.polygons))

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=opt['glb'], export_format='GLB', export_yup=True,
                          export_image_format='WEBP', export_image_quality=80,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
print('GLB', opt['glb'])
