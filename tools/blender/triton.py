# Triton cafe racer (Triumph twin in a Norton Featherbed frame) + rider, modelled entirely by script.
# Run:  blender -b --factory-startup -P triton.py -- --out <dir> [--render] [--views a,b] [--glb <file>] [--no-rider]
# Blender axes: X forward, Y left, Z up. glTF export: Y up, Blender +Y (left) becomes three.js -Z.
# Animated nodes for three.js: wheel_front / wheel_rear (spin about axle), front_end (steer about its local Z = steering axis),
# needle_speedo / needle_tacho (rotate about local Z), kickstart (swing), headlamp_lens (emissive), back_patch (texture slot).
import bpy, bmesh, sys, os, math
from math import radians, sin, cos, pi
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
OUT = os.path.abspath(arg('--out', os.path.dirname(os.path.abspath(__file__))))
GLB = arg('--glb')
RENDER = '--render' in argv
RIDER = '--no-rider' not in argv
VIEWS = arg('--views', 'three_quarter,side,rear_chase').split(',')
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection
def refresh():
    bpy.context.view_layer.update()

# ------------------------------------------------------------------ materials
MATS = {}
def mat(name, base=(0.8, 0.8, 0.8), metal=0.0, rough=0.5, coat=0.0, coat_rough=0.05, emit=None, emit_strength=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = emit_strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'BLENDED'
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
    MATS[name] = m
    return m

CHROME = mat('chrome', (0.92, 0.92, 0.93), 1, 0.06)
POLISH = mat('polished_alloy', (0.86, 0.87, 0.88), 1, 0.17)
CAST = mat('cast_alloy', (0.6, 0.61, 0.62), 1, 0.45)
BLACK = mat('black_enamel', (0.012, 0.012, 0.013), 0, 0.22, coat=1)
PAINT = mat('tank_paint', (0.30, 0.008, 0.018), 0.2, 0.3, coat=1, coat_rough=0.03)
GOLD = mat('gold_leaf', (0.95, 0.68, 0.26), 1, 0.25)
RUBBER = mat('rubber', (0.02, 0.02, 0.02), 0, 0.85)
DARK_METAL = mat('dark_metal', (0.05, 0.05, 0.055), 1, 0.45)
LEATHER = mat('leather', (0.016, 0.015, 0.015), 0, 0.42, coat=0.35, coat_rough=0.3)
DENIM = mat('denim', (0.04, 0.065, 0.11), 0, 0.85)
HELMET = mat('helmet', (0.84, 0.80, 0.68), 0, 0.3, coat=1)
GLASS_DARK = mat('goggle_glass', (0.03, 0.035, 0.04), 0, 0.05, coat=1)
SKIN = mat('skin', (0.55, 0.36, 0.27), 0, 0.55)
LAMP = mat('headlamp_lens', (0.95, 0.93, 0.85), 0, 0.05, emit=(1.0, 0.86, 0.62), emit_strength=6)
TAIL = mat('tail_lens', (0.5, 0.0, 0.0), 0, 0.2, emit=(1.0, 0.05, 0.02), emit_strength=2)
DIAL = mat('dial_face', (0.02, 0.02, 0.022), 0, 0.5)
NEEDLE = mat('needle', (0.95, 0.45, 0.12), 0, 0.4, emit=(0.95, 0.45, 0.12), emit_strength=0.6)
PLATE = mat('plate_black', (0.01, 0.01, 0.01), 0, 0.6)
SILVER = mat('plate_silver', (0.8, 0.8, 0.8), 1, 0.3)
GLASS = mat('clock_glass', (0.9, 0.95, 1.0), 0, 0.02, alpha=0.15)
PATCH = mat('back_patch', (0.6, 0.05, 0.05), 0, 0.8)

# ------------------------------------------------------------------ helpers
# Two parenting rules:
#   link(obj, parent)  -> obj.location is LOCAL to parent (used when building inside a sub-assembly)
#   adopt(obj, parent) -> keeps the object where it is in the world (used for parts built in world coords)
def link(obj, parent=None):
    col.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj

def adopt(ob, parent):
    if parent is None:
        return ob
    refresh()
    mw = ob.matrix_world.copy()
    ob.parent = parent
    ob.matrix_parent_inverse.identity()
    ob.matrix_world = mw
    return ob

def empty(name, loc=(0, 0, 0), parent=None, local=False, rot=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    col.objects.link(e)
    if local:
        e.parent = parent
        e.location = loc
        if rot:
            e.rotation_euler = rot
    else:
        e.location = loc
        if rot:
            e.rotation_euler = rot
        adopt(e, parent)
    return e

def mesh_obj(name, bm, material, parent=None, smooth=True, sharp=40):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    if material:
        ob.data.materials.append(material)
    link(ob, parent)
    if smooth:
        me.shade_smooth()
        if sharp:
            me.set_sharp_from_angle(angle=radians(sharp))
    return ob

def to_mesh(ob, parent=None):
    """Bake a curve / text / modified object into a plain mesh object, same name, same world placement."""
    refresh()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    name, mw = ob.name, ob.matrix_world.copy()
    mats = [s.material for s in ob.material_slots]
    bpy.data.objects.remove(ob)
    new = bpy.data.objects.new(name, me)
    col.objects.link(new)
    new.matrix_world = mw
    if not me.materials:
        for m in mats:
            me.materials.append(m)
    return adopt(new, parent)

def join(name, objs, parent=None, origin=None):
    """Merge mesh objects (world placement kept). Origin defaults to the parent's world position."""
    objs = [o for o in objs if o and o.type == 'MESH']
    refresh()
    bm = bmesh.new()
    mats = []
    for o in objs:
        m = o.data.copy()
        m.transform(o.matrix_world)
        remap = []
        for mt in m.materials:
            if mt not in mats:
                mats.append(mt)
            remap.append(mats.index(mt))
        for p in m.polygons:
            p.material_index = remap[p.material_index] if remap else 0
        bm.from_mesh(m)
        bpy.data.meshes.remove(m)
    for o in objs:
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for mt in mats:
        me.materials.append(mt)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if origin is None and parent is not None:
        refresh()
        origin = parent.matrix_world.translation
    if origin is not None:
        o = Vector(origin)
        me.transform(Matrix.Translation(-o))
        ob.location = o
    return adopt(ob, parent)

def tube(name, pts, r, material, parent=None, closed=False, res=10, sides=12, kind='NURBS'):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = max(2, sides // 4)
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new(kind)
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    if kind == 'NURBS':
        sp.use_endpoint_u = not closed
        sp.order_u = min(4, len(pts))
    sp.use_cyclic_u = closed
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(material)
    col.objects.link(ob)
    ob = to_mesh(ob, parent)
    ob.data.shade_smooth()
    return ob

def poly_tube(name, pts, r, material, parent=None, sides=12, closed=False):
    return tube(name, pts, r, material, parent, closed=closed, sides=sides, kind='POLY')

def cyl_between(name, a, b, r1, material, parent=None, r2=None, segs=24, caps=True):
    """Cylinder/cone from a to b. Coordinates are local to `parent` (world if parent is the bike root)."""
    a, b = Vector(a), Vector(b)
    r2 = r1 if r2 is None else r2
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=(b - a).length)
    ob = mesh_obj(name, bm, material, parent, sharp=50)
    d = (b - a).normalized()
    ob.rotation_mode = 'QUATERNION'
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    ob.location = (a + b) / 2
    return ob

def rbox(name, center, size, bevel, material, parent=None, segs=3, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=segs, affect='EDGES', profile=0.5)
    ob = mesh_obj(name, bm, material, parent, sharp=35)
    ob.location = center
    if rot:
        ob.rotation_euler = rot
    return ob

def lathe(name, profile, material, parent=None, segs=40, axis='X', sharp=40, loc=(0, 0, 0)):
    """Surface of revolution. profile: (radius, position along axis) pairs."""
    bm = bmesh.new()
    rings = []
    for k in range(segs):
        t = 2 * pi * k / segs
        ring = []
        for r, h in profile:
            c, s = r * cos(t), r * sin(t)
            co = {'X': (h, c, s), 'Y': (c, h, s), 'Z': (c, s, h)}[axis]
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for k in range(segs):
        a, b = rings[k], rings[(k + 1) % segs]
        for j in range(len(profile) - 1):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, material, parent, sharp=sharp)
    ob.location = loc
    return ob

def torus(name, R, r, material, parent=None, major=64, minor=16, axis='Y', loc=(0, 0, 0)):
    """Torus whose ring lies in the plane perpendicular to `axis`."""
    bm = bmesh.new()
    verts = []
    for i in range(major):
        u = 2 * pi * i / major
        ring = []
        for j in range(minor):
            v = 2 * pi * j / minor
            p, q, n = (R + r * cos(v)) * cos(u), (R + r * cos(v)) * sin(u), r * sin(v)
            co = {'Y': (p, n, q), 'Z': (p, q, n), 'X': (n, p, q)}[axis]
            ring.append(bm.verts.new(co))
        verts.append(ring)
    for i in range(major):
        a, b = verts[i], verts[(i + 1) % major]
        for j in range(minor):
            bm.faces.new((a[j], b[j], b[(j + 1) % minor], a[(j + 1) % minor]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, material, parent, sharp=None)
    ob.location = loc
    return ob

def profile_extrude(name, pts2d, y0, y1, bevel, material, parent=None):
    """Closed side profile drawn in the XZ plane (x, z), extruded across Y from y0 to y1 with rounded edges."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = max(0.0005, (y1 - y0) / 2 - bevel)
    cu.bevel_depth = bevel
    cu.bevel_resolution = 4
    cu.resolution_u = 16
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts2d) - 1)
    for p, (x, z) in zip(sp.points, pts2d):
        p.co = (x, z, 0, 1)
    sp.use_cyclic_u = True
    sp.order_u = 4
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(material)
    col.objects.link(ob)
    ob.rotation_euler = (radians(90), 0, 0)   # curve XY plane -> world XZ plane
    ob.location = (0, (y0 + y1) / 2, 0)
    ob = to_mesh(ob, parent)
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=radians(55))
    return ob

def text_obj(name, body, size, material, loc, rot, extrude=0.001):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.size = size
    cu.extrude = extrude
    tx = bpy.data.objects.new(name, cu)
    tx.data.materials.append(material)
    col.objects.link(tx)
    tx.rotation_euler = rot
    tx.location = loc
    return tx

# ------------------------------------------------------------------ dimensions
REAR = Vector((0.0, 0.0, 0.33))
FRONT = Vector((1.42, 0.0, 0.33))
RAKE = radians(27)
FORK = Vector((-sin(RAKE), 0, cos(RAKE)))   # up the steering axis
def along(s, y=0.0):
    p = FRONT + FORK * s
    return Vector((p.x, y, p.z))
TANK_Z = 0.86

root = empty('Triton')
bike = empty('bike', parent=root)

# ------------------------------------------------------------------ wheels (origin on the axle: spin about local Y)
def wheel(name, center, drum_r, drum_w, side):
    w = empty(name, center, bike)
    torus(name + '_tyre', 0.285, 0.046, RUBBER, w, major=96, minor=20)
    lathe(name + '_rim', [(0.232, -0.017), (0.244, -0.019), (0.25, -0.012), (0.245, 0.0), (0.25, 0.012), (0.244, 0.019), (0.232, 0.017)], POLISH, w, segs=96, axis='Y', sharp=60)
    hub = lathe(name + '_hub', [(0.0, -drum_w / 2), (drum_r * 0.55, -drum_w / 2), (drum_r, -drum_w / 2 + 0.01), (drum_r, drum_w / 2 - 0.01), (drum_r * 0.6, drum_w / 2), (0.022, drum_w / 2 + 0.02), (0.0, drum_w / 2 + 0.02)], CAST, w, segs=48, axis='Y')
    fins = []
    for k in range(5):
        fins.append(torus(f'{name}_fin{k}', drum_r + 0.004, 0.004, CAST, w, major=48, minor=6, loc=(0, side * (-drum_w / 2 + 0.014 + k * 0.014), 0)))
    join(name + '_hubset', [hub] + fins, w)
    spokes = []
    n = 40
    for k in range(n):
        t = 2 * pi * k / n
        fy = 0.042 if k % 2 == 0 else -0.042
        off = radians(26) * (1 if (k // 2) % 2 == 0 else -1)
        a = center + Vector((0.055 * cos(t), fy, 0.055 * sin(t)))
        b = center + Vector((0.234 * cos(t + off), fy * 0.12, 0.234 * sin(t + off)))
        spokes.append(cyl_between(f'{name}_spoke{k}', a, b, 0.0022, CHROME, None, segs=6, caps=False))
    join(name + '_spokes', spokes, w)
    return w

wheel('wheel_front', FRONT, 0.1, 0.11, 1)
wheel('wheel_rear', REAR, 0.085, 0.09, -1)

# ------------------------------------------------------------------ front end: steers about its local Z (= steering axis)
front = empty('front_end', along(0.66), bike, rot=(0, -RAKE, 0))
parts = []
for s in (1, -1):
    y = 0.088 * s
    parts.append(cyl_between(f'slider{s}', along(-0.03, y), along(0.31, y), 0.027, POLISH))
    parts.append(cyl_between(f'stanchion{s}', along(0.29, y), along(0.71, y), 0.018, CHROME))
    parts.append(cyl_between(f'gaiter{s}', along(0.29, y), along(0.345, y), 0.024, RUBBER))
for s_, nm in ((0.5, 'yoke_bottom'), (0.66, 'yoke_top')):
    parts.append(rbox(nm, along(s_), (0.07, 0.23, 0.022), 0.009, POLISH, rot=(0, -RAKE, 0)))
parts.append(cyl_between('axle_front', FRONT + Vector((0, 0.11, 0)), FRONT + Vector((0, -0.11, 0)), 0.012, CHROME))
parts.append(cyl_between('brake_plate', FRONT + Vector((0, -0.06, 0)), FRONT + Vector((0, -0.075, 0)), 0.1, CAST, segs=40))
parts.append(cyl_between('brake_arm', FRONT + Vector((0.0, -0.08, 0.06)), FRONT + Vector((-0.13, -0.08, 0.12)), 0.007, POLISH, segs=8))
join('forks', parts, front)

# clip-on bars, grips, levers, cables, mirror
bars = []
for s in (1, -1):
    clamp = along(0.61, 0.088 * s)
    bars.append(cyl_between(f'clamp{s}', clamp + Vector((0, 0, -0.022)), clamp + Vector((0, 0, 0.022)), 0.027, POLISH))
    end = Vector((1.05, 0.34 * s, 0.845))
    mid = clamp + (end - clamp) * 0.35 + Vector((0, 0, -0.01))
    bars.append(poly_tube(f'bar{s}', [clamp, mid, end], 0.011, CHROME))
    g0 = clamp + (end - clamp) * 0.62
    bars.append(cyl_between(f'grip{s}', g0, end + (end - clamp).normalized() * 0.012, 0.0175, RUBBER, segs=20))
    piv = clamp + (end - clamp) * 0.45 + Vector((0.03, 0, 0.004))
    tip = end + Vector((0.065, 0.02 * s, -0.022))
    bars.append(tube(f'lever{s}', [piv, piv + (tip - piv) * 0.5 + Vector((0.02, 0, 0)), tip], 0.0055, POLISH))
    bars.append(tube(f'cable{s}', [piv, piv + Vector((0.06, -0.05 * s, -0.05)), Vector((1.3, 0.07 * s, 0.66)), Vector((1.2, 0.09 * s, 0.6))], 0.0032, RUBBER))
m0, m1 = Vector((1.05, -0.355, 0.85)), Vector((1.07, -0.41, 0.92))
bars.append(cyl_between('mirror_stalk', m0, m1, 0.006, CHROME, segs=10))
bars.append(lathe('mirror', [(0.0, -0.006), (0.045, -0.006), (0.05, 0.0), (0.045, 0.012), (0.0, 0.016)], CHROME, None, segs=32, axis='X', loc=m1 + Vector((0.0, 0, 0.0))))
join('clipons', bars, front)

# headlamp (sub-assembly, lens separate for glow)
lamp_c = Vector((1.31, 0.0, 0.80))
lamp = empty('headlamp', lamp_c, front)
refresh()
lamp_parts = [
    lathe('headlamp_shell', [(0.0, -0.11), (0.03, -0.108), (0.065, -0.09), (0.088, -0.05), (0.094, -0.01), (0.094, 0.0)], CHROME, None, segs=48, axis='X', loc=lamp_c),
    lathe('headlamp_rim', [(0.094, 0.0), (0.099, 0.004), (0.097, 0.012), (0.086, 0.016), (0.084, 0.012)], CHROME, None, segs=48, axis='X', loc=lamp_c),
]
for s in (1, -1):
    lamp_parts.append(cyl_between(f'lamp_ear{s}', along(0.47, 0.088 * s), lamp_c + Vector((-0.05, 0.088 * s, 0.0)), 0.009, CHROME, segs=12))
    lamp_parts.append(cyl_between(f'lamp_bolt{s}', lamp_c + Vector((-0.05, 0.078 * s, 0.0)), lamp_c + Vector((-0.05, 0.1 * s, 0.0)), 0.012, CHROME, segs=12))
join('headlamp_body', lamp_parts, lamp)
lens = lathe('headlamp_lens', [(0.0, 0.021), (0.05, 0.019), (0.085, 0.012)], LAMP, None, segs=48, axis='X', loc=lamp_c)
adopt(lens, lamp)

# Smiths-style clocks on the top yoke: speedo left, rev counter right; faces tilt back to the rider
clocks = empty('clocks', along(0.69) + Vector((0.03, 0, 0.035)), front)
tilt = radians(50)
for s, nm in ((1, 'speedo'), (-1, 'tacho')):
    g = empty('clock_' + nm, (0, 0.066 * s, 0), clocks, local=True, rot=(0, -tilt, 0))
    lathe(nm + '_case', [(0.0, -0.065), (0.044, -0.062), (0.05, -0.03), (0.05, 0.0)], CHROME, g, segs=40, axis='Z')
    torus(nm + '_bezel', 0.05, 0.0055, CHROME, g, major=48, minor=10, axis='Z')
    fb = bmesh.new()
    bmesh.ops.create_circle(fb, cap_ends=True, segments=48, radius=0.047)
    uv = fb.loops.layers.uv.new()
    for f in fb.faces:
        for l in f.loops:
            l[uv].uv = (l.vert.co.x / 0.094 + 0.5, l.vert.co.y / 0.094 + 0.5)
    face = mesh_obj('dial_' + nm, fb, DIAL, g, sharp=None)
    face.location = (0, 0, -0.004)
    lathe(nm + '_glass', [(0.0, 0.004), (0.047, 0.0)], GLASS, g, segs=40, axis='Z')
    nb = bmesh.new()
    bmesh.ops.create_cube(nb, size=1)
    bmesh.ops.scale(nb, vec=(0.04, 0.0035, 0.002), verts=nb.verts)
    bmesh.ops.translate(nb, vec=(0.014, 0, 0), verts=nb.verts)
    needle = mesh_obj('needle_' + nm, nb, NEEDLE, g, smooth=False)
    needle.location = (0, 0, -0.001)
    needle.rotation_euler = (0, 0, radians(-135))  # rest position, bottom-left of the dial
    cyl_between(nm + '_hubcap', (0, 0, -0.002), (0, 0, 0.002), 0.006, CHROME, g, segs=16)

# ------------------------------------------------------------------ frame: Norton Featherbed duplex cradle
frame_parts = []
loop = [(1.115, 0.905), (1.0, 0.85), (0.8, 0.805), (0.6, 0.775), (0.47, 0.765), (0.39, 0.72), (0.345, 0.6), (0.35, 0.47), (0.4, 0.33), (0.5, 0.2), (0.7, 0.175), (0.92, 0.19), (1.06, 0.27), (1.14, 0.45), (1.18, 0.66), (1.19, 0.77)]
for s in (1, -1):
    pts = []
    for x, z in loop:
        w = 0.105 if x < 1.0 else 0.105 - (x - 1.0) / 0.19 * 0.07
        pts.append(Vector((x, w * s, z)))
    frame_parts.append(tube(f'cradle{s}', pts, 0.0135, BLACK, res=14))
    frame_parts.append(tube(f'subframe{s}', [Vector((0.47, 0.1 * s, 0.765)), Vector((0.3, 0.095 * s, 0.775)), Vector((0.12, 0.09 * s, 0.79)), Vector((0.03, 0.08 * s, 0.8))], 0.011, BLACK))
    frame_parts.append(cyl_between(f'strut{s}', (0.35, 0.1 * s, 0.56), (0.15, 0.092 * s, 0.785), 0.01, BLACK))
frame_parts.append(tube('tail_loop', [Vector((0.03, 0.08, 0.8)), Vector((-0.02, 0.0, 0.81)), Vector((0.03, -0.08, 0.8))], 0.011, BLACK))
frame_parts.append(cyl_between('headstock', along(0.47), along(0.69), 0.03, BLACK))
frame_parts.append(cyl_between('pivot_tube', (0.37, 0.125, 0.4), (0.37, -0.125, 0.4), 0.02, BLACK))
frame_parts.append(cyl_between('seat_cross', (0.47, 0.1, 0.765), (0.47, -0.1, 0.765), 0.011, BLACK))
join('frame', frame_parts, bike)

# swing arm + rear shocks
sw = []
for s in (1, -1):
    sw.append(poly_tube(f'swing{s}', [Vector((0.37, 0.115 * s, 0.4)), Vector((0.2, 0.108 * s, 0.37)), Vector((0.0, 0.1 * s, 0.33))], 0.016, BLACK))
    lo, hi = Vector((0.065, 0.1 * s, 0.355)), Vector((0.165, 0.098 * s, 0.75))
    sw.append(cyl_between(f'damper{s}', lo, lo + (hi - lo) * 0.55, 0.019, BLACK))
    sw.append(cyl_between(f'shroud{s}', lo + (hi - lo) * 0.62, hi, 0.026, CHROME))
    d = (hi - lo).normalized()
    side = d.cross(Vector((0, 1, 0))).normalized()
    coil = []
    turns, steps = 7, 140
    for k in range(steps + 1):
        t = k / steps
        a = 2 * pi * turns * t
        c = lo + (hi - lo) * (0.12 + 0.5 * t)
        coil.append(c + side * cos(a) * 0.028 + Vector((0, 1, 0)) * sin(a) * 0.028)
    sw.append(poly_tube(f'spring{s}', coil, 0.0045, CHROME, sides=8))
sw.append(cyl_between('axle_rear', REAR + Vector((0, 0.12, 0)), REAR + Vector((0, -0.12, 0)), 0.013, CHROME))
sw.append(cyl_between('swing_cross', (0.3, 0.1, 0.39), (0.3, -0.1, 0.39), 0.012, BLACK))
join('swingarm', sw, bike)

# ------------------------------------------------------------------ engine: Triumph pre-unit twin + gearbox
engine = empty('engine', (0.8, 0, 0.4), bike)
ep = []
ep.append(rbox('crankcase', (0.8, 0, 0.335), (0.30, 0.18, 0.2), 0.055, POLISH))
ep.append(rbox('sump', (0.8, 0, 0.235), (0.22, 0.12, 0.04), 0.012, CAST))
ep.append(rbox('barrel', (0.82, 0, 0.52), (0.12, 0.165, 0.15), 0.02, CAST))
for k in range(9):
    ep.append(rbox(f'barrel_fin{k}', (0.82, 0, 0.455 + k * 0.016), (0.175 - k * 0.002, 0.215, 0.0055), 0.0025, CAST, segs=2))
ep.append(rbox('head', (0.83, 0, 0.625), (0.15, 0.19, 0.05), 0.012, POLISH))
for k in range(3):
    ep.append(rbox(f'head_fin{k}', (0.83, 0, 0.605 + k * 0.016), (0.19, 0.23, 0.0055), 0.0025, POLISH, segs=2))
for s in (1, -1):
    ep.append(rbox(f'rocker{s}', (0.835, 0.055 * s, 0.668), (0.12, 0.075, 0.04), 0.016, POLISH))
    ep.append(cyl_between(f'rocker_cap{s}', (0.865, 0.055 * s, 0.686), (0.865, 0.055 * s, 0.698), 0.013, POLISH, segs=16))
ep.append(cyl_between('pushrod_tube', (0.9, 0, 0.42), (0.895, 0, 0.6), 0.011, CHROME, segs=16))
ep.append(rbox('gearbox', (0.47, 0, 0.32), (0.16, 0.14, 0.2), 0.035, CAST))
ep.append(rbox('magneto', (0.9, 0, 0.43), (0.08, 0.07, 0.07), 0.025, BLACK))
pc = [(0.92, 0.33), (0.89, 0.41), (0.8, 0.44), (0.62, 0.47), (0.49, 0.47), (0.36, 0.42), (0.34, 0.3), (0.4, 0.22), (0.52, 0.21), (0.68, 0.24), (0.8, 0.23), (0.9, 0.26)]
ep.append(profile_extrude('primary_case', pc, 0.095, 0.145, 0.014, POLISH))
ep.append(cyl_between('timing_cover', (0.86, -0.09, 0.36), (0.86, -0.125, 0.36), 0.075, POLISH, r2=0.068, segs=40))
ep.append(cyl_between('gearbox_cover', (0.47, -0.07, 0.33), (0.47, -0.1, 0.33), 0.07, POLISH, r2=0.064, segs=40))
for s in (1, -1):
    y = 0.065 * s
    ep.append(rbox(f'carb{s}', (0.69, y, 0.6), (0.06, 0.045, 0.07), 0.012, CAST))
    ep.append(cyl_between(f'carb_tube{s}', (0.66, y, 0.6), (0.61, y, 0.595), 0.02, CAST, segs=20))
    ep.append(lathe(f'bellmouth{s}', [(0.02, 0.0), (0.022, -0.02), (0.03, -0.045), (0.042, -0.06), (0.046, -0.062)], CHROME, None, segs=32, axis='X', loc=(0.61, y, 0.595)))
    ep.append(cyl_between(f'float{s}', (0.69, y + 0.03 * s, 0.57), (0.69, y + 0.03 * s, 0.62), 0.012, CAST, segs=16))
join('engine_block', ep, engine)

# kick-start lever (right side), origin on its shaft so it can swing
kp = Vector((0.47, -0.1, 0.36))
kick = empty('kickstart', kp, bike)
k1 = cyl_between('kick_shaft', kp, kp + Vector((0, -0.03, 0)), 0.012, CHROME)
k2 = poly_tube('kick_arm', [kp + Vector((0, -0.03, 0)), kp + Vector((-0.08, -0.04, -0.05)), kp + Vector((-0.15, -0.045, -0.08))], 0.009, CHROME)
k3 = cyl_between('kick_pedal', kp + Vector((-0.15, -0.035, -0.08)), kp + Vector((-0.15, -0.09, -0.08)), 0.012, RUBBER)
join('kick_lever', [k1, k2, k3], kick)

# chain + sprockets (left)
ch = [cyl_between('rear_sprocket', REAR + Vector((0, 0.115, 0)), REAR + Vector((0, 0.123, 0)), 0.105, DARK_METAL, segs=48),
      cyl_between('gb_sprocket', (0.47, 0.11, 0.3), (0.47, 0.118, 0.3), 0.045, DARK_METAL, segs=32)]
pts = []
for k in range(0, 181, 15):
    a = radians(90 + k)
    pts.append(Vector((REAR.x + 0.107 * cos(a), 0.119, REAR.z + 0.107 * sin(a))))
for k in range(0, 181, 15):
    a = radians(270 + k)
    pts.append(Vector((0.47 + 0.047 * cos(a), 0.119, 0.3 + 0.047 * sin(a))))
ch.append(poly_tube('chain_loop', pts, 0.006, DARK_METAL, sides=6, closed=True))
join('chain', ch, bike)

# ------------------------------------------------------------------ exhausts: swept-back pipes with megaphones
for s in (1, -1):
    pts = [Vector((0.9, 0.065 * s, 0.625)), Vector((0.975, 0.1 * s, 0.585)), Vector((1.005, 0.125 * s, 0.45)), Vector((0.97, 0.14 * s, 0.29)), Vector((0.82, 0.155 * s, 0.215)), Vector((0.6, 0.165 * s, 0.24)), Vector((0.42, 0.17 * s, 0.3)), Vector((0.3, 0.172 * s, 0.35))]
    hdr = tube(f'header{s}', pts, 0.021, CHROME, res=24)
    a, b = Vector((0.3, 0.172 * s, 0.35)), Vector((-0.16, 0.185 * s, 0.5))
    meg = cyl_between(f'megaphone{s}', a, b, 0.021, CHROME, r2=0.054, segs=32, caps=False)
    endcap = cyl_between(f'meg_end{s}', b - (b - a).normalized() * 0.003, b, 0.051, DARK_METAL, segs=32)
    brk = cyl_between(f'meg_bracket{s}', (0.06, 0.1 * s, 0.45), (0.02, 0.165 * s, 0.45), 0.007, CHROME, segs=8)
    join('exhaust_' + ('left' if s > 0 else 'right'), [hdr, meg, endcap, brk], bike)

# ------------------------------------------------------------------ tank: long racing tank, painted, knee recesses
def tank_mesh():
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        t = (x + 1) / 2                        # 0 rear .. 1 front
        X = x * 0.315
        width = 0.15 * (0.7 + 0.3 * math.sin(min(1, t * 1.15) * pi / 2))
        Y = y * width
        top = 0.118 * (0.8 + 0.2 * t)
        Z = z * (top if z > 0 else 0.055)
        Z -= (1 - t) ** 2 * 0.035
        knee = max(0.0, 1 - abs(t - 0.28) / 0.22) * max(0.0, abs(y) - 0.35) * max(0.0, 1 - abs(z + 0.1) / 0.8)
        Y *= 1 - 0.32 * knee
        v.co = (X, Y, Z)
    return bm
tank = mesh_obj('tank', tank_mesh(), PAINT, None, sharp=None)
tank.location = (0.79, 0, TANK_Z)
sub = tank.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
tank = to_mesh(tank, bike)
deco = [lathe('filler_cap', [(0.0, 0.016), (0.03, 0.016), (0.036, 0.01), (0.036, -0.01), (0.0, -0.01)], CHROME, None, segs=32, axis='Z', loc=(0.93, 0.05, TANK_Z + 0.112))]
for s in (1, -1):
    # left side reads front-to-back seen from the left (+Y), right side the same seen from the right
    tx = text_obj('tank_text', 'TRITON', 0.048, GOLD, (0.84, 0.16 * s, TANK_Z + 0.012), (radians(90), 0, pi if s > 0 else 0))
    shw = tx.modifiers.new('wrap', 'SHRINKWRAP'); shw.target = tank; shw.wrap_method = 'PROJECT'
    shw.use_project_z = True; shw.use_negative_direction = True; shw.use_positive_direction = True; shw.offset = 0.0012
    deco.append(to_mesh(tx))
    deco.append(tube('pinstripe', [Vector((0.53, 0.112 * s, TANK_Z - 0.03)), Vector((0.7, 0.14 * s, TANK_Z - 0.045)), Vector((0.95, 0.15 * s, TANK_Z - 0.04)), Vector((1.08, 0.12 * s, TANK_Z - 0.015))], 0.0022, GOLD, sides=6))
refresh()
for s in (1, -1):
    # rubber knee pads in the tank's recesses, found by ray-casting onto the painted surface
    ok, kl, kn, _ = tank.ray_cast(tank.matrix_world.inverted() @ Vector((0.655, 0.4 * s, TANK_Z - 0.01)), Vector((0, -s, 0)))
    if ok:
        kl = tank.matrix_world @ kl
        pad = rbox(f'knee_pad{s}', kl + kn * 0.004, (0.11, 0.075, 0.008), 0.0035, RUBBER)
        pad.rotation_mode = 'QUATERNION'
        pad.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(kn)
        deco.append(pad)
join('tank_deco', deco, bike)

# ------------------------------------------------------------------ seat: racing pad + painted hump
seat = empty('seat', (0.3, 0, 0.8), bike)
profile_extrude('seat_pad', [(0.50, 0.785), (0.495, 0.83), (0.45, 0.852), (0.38, 0.846), (0.32, 0.842), (0.31, 0.79)], -0.12, 0.12, 0.028, LEATHER, seat)
profile_extrude('seat_hump', [(0.33, 0.79), (0.31, 0.86), (0.26, 0.935), (0.16, 0.95), (0.07, 0.9), (0.02, 0.83), (0.03, 0.79)], -0.115, 0.115, 0.03, PAINT, seat)

# side boxes, rearsets
misc = [rbox('oil_tank', (0.35, -0.115, 0.62), (0.13, 0.06, 0.15), 0.022, BLACK),
        rbox('battery_box', (0.35, 0.115, 0.62), (0.12, 0.055, 0.13), 0.02, BLACK)]
for s in (1, -1):
    misc.append(rbox(f'rearset_plate{s}', (0.36, 0.12 * s, 0.45), (0.1, 0.008, 0.06), 0.004, POLISH))
    misc.append(cyl_between(f'footrest{s}', (0.33, 0.12 * s, 0.43), (0.33, 0.21 * s, 0.43), 0.011, RUBBER, segs=16))
join('fittings', misc, bike)

def guard(name, center, a0, a1, R, width, parent):
    bm = bmesh.new()
    segs = 40
    rows = []
    for k in range(segs + 1):
        a = radians(a0 + (a1 - a0) * k / segs)
        row = []
        for y in (-width / 2, -width / 2 + 0.012, 0, width / 2 - 0.012, width / 2):
            rr = R + 0.012 * (1 - (2 * y / width) ** 2)
            row.append(bm.verts.new((center.x + rr * cos(a), y, center.z + rr * sin(a))))
        rows.append(row)
    for k in range(segs):
        for j in range(4):
            bm.faces.new((rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]))
    ob = mesh_obj(name, bm, POLISH, None, sharp=None)
    so = ob.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 0.003
    return to_mesh(ob, parent)
guard('guard_front', FRONT, 25, 125, 0.355, 0.1, front)
guard('guard_rear', REAR, 62, 140, 0.365, 0.11, bike)

# rear: UK black-and-silver plate, tail lamp
rear_parts = [rbox('number_plate', (-0.30, 0, 0.47), (0.004, 0.19, 0.085), 0.002, PLATE),
              cyl_between('plate_bracket', (-0.275, 0, 0.565), (-0.298, 0, 0.51), 0.006, CHROME, segs=8),
              cyl_between('tail_lamp', (-0.27, 0, 0.545), (-0.305, 0, 0.545), 0.028, TAIL, segs=24)]
pt = text_obj('plate_text', 'TON 59', 0.05, SILVER, (-0.3035, 0, 0.47), (radians(90), 0, radians(-90)), extrude=0.0006)
rear_parts.append(to_mesh(pt))
join('rear_light', rear_parts, bike)

# ------------------------------------------------------------------ rider: skin-modifier body, leathers, jeans, Cromwell helmet
if RIDER:
    SCARF = mat('silk_scarf', (0.86, 0.84, 0.78), 0, 0.45)
    rider = empty('rider', (0.45, 0, 0.95), root)

    def skin_body(name, nodes, edges, material):
        """nodes: {key: ((x, y, z), (rx, ry))}. Skin modifier + subdivision, baked to a mesh."""
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        vid = {k: bm.verts.new(co) for k, (co, _) in nodes.items()}
        for a, b in edges:
            bm.edges.new((vid[a], vid[b]))
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me)
        col.objects.link(ob)
        ob.modifiers.new('skin', 'SKIN')
        sv = me.skin_vertices[0].data
        for i, k in enumerate(nodes):
            sv[i].radius = nodes[k][1]
        sv[0].use_root = True
        sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
        ob = to_mesh(ob)
        ob.data.materials.clear(); ob.data.materials.append(material)
        ob.data.shade_smooth()
        return ob

    # waist-length leather jacket + gloved hands (one piece so the sleeves run into the gloves)
    up = {'hem': ((0.41, 0, 0.99), (0.15, 0.175)), 'spine': ((0.55, 0, 1.07), (0.155, 0.175)),
          'chest': ((0.69, 0, 1.135), (0.16, 0.19)), 'neck': ((0.81, 0, 1.19), (0.06, 0.06))}
    ue = [('hem', 'spine'), ('spine', 'chest'), ('chest', 'neck')]
    for s, n in ((1, 'L'), (-1, 'R')):
        up['sh' + n] = ((0.75, 0.175 * s, 1.15), (0.068, 0.068))
        up['el' + n] = ((0.88, 0.27 * s, 1.0), (0.057, 0.057))
        up['wr' + n] = ((0.995, 0.322 * s, 0.885), (0.046, 0.046))
        up['ha' + n] = ((1.045, 0.338 * s, 0.852), (0.038, 0.034))
        ue += [('chest', 'sh' + n), ('sh' + n, 'el' + n), ('el' + n, 'wr' + n), ('wr' + n, 'ha' + n)]
    jacket = skin_body('rider_jacket', up, ue, LEATHER)
    # jeans
    # one unbranched chain ankle-knee-hip-hip-knee-ankle (a branching root makes the skin modifier balloon)
    lo, le, prev = {}, [], None
    for k, (key, co, r) in enumerate([('anL', (0.3, 0.18, 0.56), 0.05), ('knL', (0.67, 0.165, 0.79), 0.062), ('hipL', (0.42, 0.085, 0.95), 0.1),
                                      ('hipR', (0.42, -0.085, 0.95), 0.1), ('knR', (0.67, -0.165, 0.79), 0.062), ('anR', (0.3, -0.18, 0.56), 0.05)]):
        lo[key] = (co, (r, r))
        if prev:
            le.append((prev, key))
        prev = key
    jeans = skin_body('rider_jeans', lo, le, DENIM)
    # boots: shaft up the shin, ball of the foot on the rearset
    boots = []
    for s, n in ((1, 'L'), (-1, 'R')):
        boots.append(skin_body('boot' + n, {'top': ((0.315, 0.18 * s, 0.6), (0.058, 0.058)), 'ank': ((0.27, 0.18 * s, 0.49), (0.052, 0.05)),
                                            'toe': ((0.42, 0.18 * s, 0.445), (0.04, 0.046))}, [('top', 'ank'), ('ank', 'toe')], LEATHER))
    refresh()
    hit, ploc, pnrm, _ = jacket.ray_cast(Vector((0.56, 0, 1.6)), Vector((0, 0, -1)))
    gear = [jacket, jeans] + boots

    # Cromwell-style "pudding basin" helmet with leather ear flaps, goggles, silk scarf
    hc = Vector((0.93, 0, 1.25))
    tilt = (0, radians(-25), 0)
    hb = bmesh.new()
    bmesh.ops.create_uvsphere(hb, u_segments=48, v_segments=24, radius=0.125)
    for v in hb.verts:
        if v.co.z < -0.015:
            v.co.z = -0.015 + (v.co.z + 0.015) * 0.12
    gear.append(mesh_obj('helmet', hb, HELMET, None, sharp=None)); gear[-1].location = hc; gear[-1].rotation_euler = tilt
    gear.append(torus('helmet_rim', 0.124, 0.007, LEATHER, None, major=64, minor=8, axis='Z', loc=hc + Vector((0.006, 0, -0.016)))); gear[-1].rotation_euler = tilt
    for s in (1, -1):
        gear.append(rbox(f'ear_flap{s}', hc + Vector((-0.005, 0.112 * s, -0.075)), (0.085, 0.018, 0.1), 0.008, LEATHER, rot=(0, radians(-25), 0)))
        lc = hc + Vector((0.108, 0.043 * s, -0.05))
        gear.append(cyl_between(f'goggle_rim{s}', lc, lc + Vector((0.026, 0, 0.005)), 0.031, CHROME, segs=24))
        gear.append(cyl_between(f'goggle_lens{s}', lc + Vector((0.021, 0, 0.004)), lc + Vector((0.028, 0, 0.005)), 0.027, GLASS_DARK, segs=24))
    gear.append(torus('goggle_strap', 0.127, 0.011, LEATHER, None, major=64, minor=8, axis='Z', loc=hc + Vector((0, 0, -0.04)))); gear[-1].rotation_euler = (0, radians(-12), 0)
    hd = bmesh.new()
    bmesh.ops.create_uvsphere(hd, u_segments=32, v_segments=16, radius=0.08)
    for v in hd.verts:
        v.co.x *= 1.08; v.co.z *= 1.12
    gear.append(mesh_obj('head', hd, SKIN, None, sharp=None)); gear[-1].location = hc + Vector((0.0, 0, -0.07))
    # scarf wrapped high round the neck and chin
    gear.append(torus('scarf_wrap', 0.07, 0.034, SCARF, None, major=40, minor=12, axis='Z', loc=(0.87, 0, 1.175)))
    gear[-1].rotation_euler = (0, radians(-50), 0)
    join('rider_gear', gear, rider)

    # scarf tail streaming back over the left shoulder: thin ribbon, separate node so three.js can ripple it
    pts = [Vector((0.84, 0.07, 1.2)), Vector((0.77, 0.13, 1.215)), Vector((0.69, 0.165, 1.225)), Vector((0.59, 0.175, 1.235)), Vector((0.49, 0.155, 1.25))]
    bm = bmesh.new()
    rows = []
    for i, p in enumerate(pts):
        w = 0.05 * (1 - 0.35 * i / (len(pts) - 1))
        wd = Vector((0, 0.55, 0.83)).normalized() * (w / 2)
        rows.append((bm.verts.new(p + wd), bm.verts.new(p - wd)))
    uvl = bm.loops.layers.uv.new()
    for i in range(len(rows) - 1):
        f = bm.faces.new((rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]))
    tail = mesh_obj('scarf_tail', bm, SCARF, None, sharp=None)
    so = tail.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 0.004
    sd = tail.modifiers.new('sub', 'SUBSURF'); sd.levels = 2
    tail = to_mesh(tail, rider)

    if hit:
        pb = bmesh.new()
        bmesh.ops.create_circle(pb, cap_ends=True, segments=40, radius=0.075)
        uvl = pb.loops.layers.uv.new()
        for f in pb.faces:
            for l in f.loops:
                l[uvl].uv = (l.vert.co.x / 0.15 + 0.5, l.vert.co.y / 0.15 + 0.5)
        patch = mesh_obj('back_patch', pb, PATCH, None, sharp=None)
        patch.rotation_mode = 'QUATERNION'
        patch.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(pnrm)
        patch.location = ploc + pnrm * 0.006
        adopt(patch, rider)
        print('PATCH at', tuple(round(c, 3) for c in ploc), 'normal', tuple(round(c, 3) for c in pnrm))

# ------------------------------------------------------------------ stats + export
refresh()
tris = 0
for o in scene.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print('OBJECTS', len(scene.objects), 'TRIS', tris)

if GLB:
    path = os.path.abspath(GLB)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_extras=True, export_cameras=False, export_lights=False)
    print('EXPORTED', path, os.path.getsize(path))

# ------------------------------------------------------------------ check renders (studio, not used on the site)
if RENDER:
    try:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    except TypeError:
        scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = int(arg('--samples', 32))
    if hasattr(scene.eevee, 'use_raytracing'):
        scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = 'AgX'
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try:
            scene.view_settings.look = look
            break
        except TypeError:
            pass
    scene.render.resolution_x, scene.render.resolution_y = int(arg('--w', 960)), int(arg('--h', 600))
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.11, 0.115, 0.13, 1); bg.inputs['Strength'].default_value = 1.0
    fb = bmesh.new(); bmesh.ops.create_grid(fb, x_segments=1, y_segments=1, size=8)
    mesh_obj('floor', fb, mat('floor', (0.05, 0.05, 0.055), 0, 0.3), None, smooth=False)
    def softbox(name, loc, size, strength, color=(1, 1, 1), target=(0.6, 0, 0.6)):
        b = bmesh.new(); bmesh.ops.create_grid(b, x_segments=1, y_segments=1, size=size / 2)
        o = mesh_obj(name, b, mat(name, (0, 0, 0), emit=color, emit_strength=strength), None, smooth=False)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        o.visible_camera = False
    softbox('sb_top', (0.7, -0.4, 3.0), 2.4, 6, (1, 0.97, 0.92))
    softbox('sb_side', (0.7, -3.0, 1.2), 2.0, 3, (0.85, 0.9, 1.0))
    softbox('sb_rim', (-2.2, 1.6, 1.6), 1.6, 8, (1, 0.7, 0.4))
    def light(name, loc, energy, color=(1, 1, 1), size=1.0, target=(0.6, 0, 0.6)):
        ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.color = color; ld.size = size
        lo = bpy.data.objects.new(name, ld); col.objects.link(lo); lo.location = loc
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    light('key', (2.2, -2.2, 3.0), 700, (1, 0.96, 0.9), 2.5)
    light('rim', (-1.8, 1.6, 2.2), 500, (1, 0.72, 0.4), 2.0)
    cam_d = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_d); col.objects.link(cam); scene.camera = cam
    shots = {
        'three_quarter': ((3.0, -2.5, 1.4), (0.6, 0, 0.62), 50),
        'side': ((0.6, -4.2, 0.72), (0.6, 0, 0.6), 50),
        'left': ((0.6, 4.2, 0.72), (0.6, 0, 0.6), 50),
        'rear_chase': ((-2.6, -1.0, 1.9), (0.7, 0, 0.75), 50),
        'front': ((3.6, -0.7, 1.0), (0.7, 0, 0.7), 50),
        'cockpit': ((0.8, 0.0, 1.42), (1.3, 0, 0.85), 26),
        'engine': ((1.3, -1.4, 0.7), (0.72, 0, 0.45), 50),
    }
    for v in VIEWS:
        loc, tgt, lens_mm = shots[v]
        cam.location = loc
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        cam_d.lens = lens_mm
        scene.render.filepath = os.path.join(OUT, f'triton_{v}.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', scene.render.filepath)
