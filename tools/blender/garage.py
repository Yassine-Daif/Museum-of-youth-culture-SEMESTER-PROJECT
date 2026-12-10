# The Salt Box garage for room 5 (The Machine): a lock-up with a concrete floor and a painted brick wall, a
# workbench, tools and a crate for the engine. The furniture is generated with Tripo AI and made web-ready by
# tools/blender/tripo_web.py (public/models/*.glb, front facing +X); the floor and wall textures are CC0 from
# Poly Haven (polyhaven.com), downloaded into --src by tools/blender/ph_get.py.
# Run:  blender -b --factory-startup -P garage.py -- --src <folder> --glb <file> [--render <png>]
# The bike itself is not in this file: three.js loads triton.glb and stands it at the origin, along X.
import sys, math, os
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2) if argv[i].startswith('--')}
SRC = opt['src']

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def place(asset, name, x, y, z=None, rot=0.0, tilt=(0.0, 0.0), on=0.0, scale=(1, 1, 1)):
    """Import a Poly Haven glTF under one empty; stand it on height `on` (or at z) at x, y."""
    before = set(bpy.data.objects)
    path = asset if asset.endswith('.glb') else os.path.join(SRC, asset, f'{asset}.gltf')
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    # rigged assets: keep the meshes where they are, drop the armature and its widget shapes
    for o in [o for o in new if o.type == 'ARMATURE']:
        for c in list(o.children):
            mw = c.matrix_world.copy()
            c.parent = None
            c.matrix_world = mw
            for m in [m for m in c.modifiers if m.type == 'ARMATURE']:
                c.modifiers.remove(m)
        new.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
    for o in [o for o in new if o.name.startswith('Icosphere') or o.name.startswith('WGT')]:
        new.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.scale = scale
    root.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(rot))
    bpy.context.view_layer.update()
    lo, hi = bounds(new)
    centre = (lo + hi) / 2
    root.location = (x - centre.x, y - centre.y, (on - lo.z) if z is None else z)
    bpy.context.view_layer.update()
    lo, hi = bounds(new)
    print(f'{name:10s} size {hi.x - lo.x:.2f} x {hi.y - lo.y:.2f} x {hi.z - lo.z:.2f}  top {hi.z:.2f}')
    return root, hi.z


def textured(name, tex, size, tile, verts):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new()
    for i, (u, v) in enumerate([(0, 0), (tile[0], 0), (tile[0], tile[1]), (0, tile[1])]):
        uv.data[i].uv = (u, v)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    img = lambda f, data: nt.nodes.new('ShaderNodeTexImage')
    d = nt.nodes.new('ShaderNodeTexImage'); d.image = bpy.data.images.load(os.path.join(SRC, tex, 'diff.jpg'))
    nt.links.new(d.outputs['Color'], bsdf.inputs['Base Color'])
    r = nt.nodes.new('ShaderNodeTexImage'); r.image = bpy.data.images.load(os.path.join(SRC, tex, 'rough.jpg'))
    r.image.colorspace_settings.name = 'Non-Color'
    nt.links.new(r.outputs['Color'], bsdf.inputs['Roughness'])
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(SRC, tex, 'nor.jpg'))
    n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    ob.data.materials.append(mat)
    return ob


W, D, H = 8.0, 6.0, 3.0  # floor width (x), depth (y), wall height
BACK = 2.2               # back wall plane, y
LEFT = -4.0              # left wall plane, x
textured('floor', 'garage_floor', None, (4, 3), [(-W / 2, -D + BACK, 0), (W / 2, -D + BACK, 0), (W / 2, BACK, 0), (-W / 2, BACK, 0)])
textured('wall_back', 'painted_worn_brick', None, (3.2, 1.2), [(-W / 2, BACK, 0), (W / 2, BACK, 0), (W / 2, BACK, H), (-W / 2, BACK, H)])
textured('wall_left', 'painted_worn_brick', None, (2.4, 1.2), [(LEFT, -D + BACK, 0), (LEFT, BACK, 0), (LEFT, BACK, H), (LEFT, -D + BACK, H)][::-1])

# Tripo furniture faces +X: rot=-90 turns it to face the room (-Y)
M = 'assets/tripo/'  # build inputs, not shipped with the site
place(M + 'bench.glb', 'bench', -2.35, BACK - 0.45, rot=-90)          # bench with vice, toolbox, spanners, oil tin
place(M + 'stool.glb', 'stool', -1.25, BACK - 1.25, rot=20)
place(M + 'chest.glb', 'chest', 2.4, BACK - 0.35, rot=-90)
place(M + 'clutter.glb', 'clutter', 1.3, BACK - 0.45, rot=-70)        # tyre, jerrycan, oil can
# the crate the engine waits on, in front of the bike
crate, crate_top = place(M + 'crate.glb', 'crate', 1.4, -0.95, rot=-104)
print('CRATE_TOP', round(crate_top, 3))
# the lamp over the bike
lamp, _ = place(M + 'lamp.glb', 'lamp', 0.1, 0.0, z=None, on=1.9)

if 'glb' in opt:
    # web diet: no mesh over ~12k triangles, no texture over 1024 px, Draco geometry, WebP images
    total = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if tris > 12000:
            m = o.modifiers.new('web', 'DECIMATE')
            m.ratio = 12000 / tris
            tris = 12000
        total += tris
    for img in bpy.data.images:
        if img.size[0] > 1024 or img.size[1] > 1024:
            k = 1024 / max(img.size)
            img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))
    print('TRIS', total)
    bpy.ops.export_scene.gltf(filepath=opt['glb'], export_format='GLB', export_apply=True, export_yup=True,
                              export_image_format='WEBP', export_image_quality=78,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    print('GLB', opt['glb'])

if 'render' in opt:
    sc = bpy.context.scene
    try:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    except TypeError:
        sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    cam.location = (2.6, -5.2, 1.9)
    cam.rotation_euler = (math.radians(76), 0, math.radians(26))
    sc.camera = cam
    bulb = bpy.data.objects.new('bulb', bpy.data.lights.new('bulb', 'POINT'))
    bulb.data.energy = 900
    bulb.data.color = (1.0, 0.78, 0.5)
    bulb.location = (0.1, 0, 1.85)
    sc.collection.objects.link(bulb)
    fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'AREA'))
    fill.data.energy = 120
    fill.data.size = 4
    fill.location = (0, -4, 2.6)
    fill.rotation_euler = (math.radians(60), 0, 0)
    sc.collection.objects.link(fill)
    sc.render.filepath = opt['render']
    bpy.ops.render.render(write_still=True)
    print('RENDER', opt['render'])
