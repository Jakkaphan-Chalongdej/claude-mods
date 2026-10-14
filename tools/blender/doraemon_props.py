"""Doraemon-themed props for the office scene, one .glb each in models/props/.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/doraemon_props.py -- [--preview]
"""
import bpy, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'models', 'props'); os.makedirs(OUT, exist_ok=True)
PREVIEW = '--preview' in sys.argv

MATS = {}
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
def mat(hex_, rough=.5, metal=0.0):
    key = (hex_, rough, metal)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(hex_); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = [int(hex_[i:i+2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; m.diffuse_color = (*lin, 1)
    MATS[key] = m; return m
def put(o, m, smooth=False, bevel=0):
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL'); mod.width = bevel; mod.segments = 3
    return o
def box(size, loc, m, rot=(0, 0, 0), bevel=.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object
    o.scale = size; return put(o, m, bevel=bevel)
def cyl(r, depth, loc, m, rot=(0, 0, 0), seg=40, bevel=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=depth, location=loc, rotation=rot)
    return put(bpy.context.object, m, smooth=True, bevel=bevel)
def sphere(r, loc, m, scale=(1, 1, 1), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    o = bpy.context.object; o.scale = scale; return put(o, m, smooth=True)
def tube(r_out, r_in, depth, loc, m, rot=(0, 0, 0), seg=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r_out, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r_in, depth=depth * 1.2, location=loc, rotation=rot)
    cut = bpy.context.object
    mod = o.modifiers.new('hole', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='hole')
    bpy.data.objects.remove(cut)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.clear(); o.data.materials.append(m)          # boolean leaves an empty slot behind
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4; p.material_index = 0
    return o
def export(name):
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True)
    print('EXPORTED', name, os.path.getsize(path) // 1024, 'KB')
    if PREVIEW: render(name)
def render(name):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_shadows = True
    sc.render.resolution_x = sc.render.resolution_y = 420
    objs = [o for o in sc.objects if o.type == 'MESH']
    lo = [min(v[i] for o in objs for v in [o.matrix_world @ c.co for c in o.data.vertices]) for i in range(3)]
    hi = [max(v[i] for o in objs for v in [o.matrix_world @ c.co for c in o.data.vertices]) for i in range(3)]
    c = [(a + b) / 2 for a, b in zip(lo, hi)]; size = max(b - a for a, b in zip(lo, hi))
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size * 1.5
    a = math.radians(35)
    cam.location = (c[0] + math.sin(a) * 6, c[1] - math.cos(a) * 6, c[2] + 3.2)
    bpy.ops.object.empty_add(location=c); tgt = bpy.context.object
    tc = cam.constraints.new('TRACK_TO'); tc.target = tgt; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    sc.world = bpy.data.worlds.new('w')
    sc.render.filepath = os.path.join(HERE, 'preview', f'prop_{name}.png')
    bpy.ops.render.render(write_still=True)

PINK = lambda: mat('f27aa8', .45)
PINK2 = lambda: mat('d9558a', .5)
GOLD = lambda: mat('f2c230', .3, .8)

# 1) Anywhere Door: pink door in a frame, gold knob, small step
reset()
box((1.06, .14, 2.12), (0, 0, 1.06), PINK2(), bevel=.02)                      # frame
box((.9, .16, 1.98), (0, 0, 1.06), mat('2a2a33', .8))                        # dark recess
box((.88, .07, 1.96), (0, -.06, 1.06), PINK(), bevel=.015)                      # door leaf
for z in (.55, 1.55): box((.7, .015, .62), (0, -.1, z), PINK2(), bevel=.01)     # raised panels
sphere(.045, (.32, -.13, 1.02), GOLD())
box((1.2, .5, .06), (0, 0, .03), mat('c94a7a', .6))                          # base
export('anywhere-door')

# 2) Time machine: flat carpet-like platform with control panel and lever
reset()
box((1.6, 1.0, .1), (0, 0, .25), mat('d8d3c6', .5), bevel=.04)               # deck
box((1.6, 1.0, .03), (0, 0, .31), mat('c23b3b', .7), bevel=.01)              # red mat
for x in (-.7, .7):
    for y in (-.4, .4): cyl(.04, .25, (x, y, .12), mat('8a8f99', .3, .8))
box((.5, .28, .32), (.45, -.25, .5), mat('3a7bd5', .4), bevel=.03)           # console
box((.42, .02, .2), (.45, -.39, .54), mat('1b2a3a', .2))                      # screen
for i, c in enumerate(('f2c230', '37c26b', 'e0443a')): sphere(.025, (.32 + i * .07, -.39, .43), mat(c, .3))
cyl(.015, .32, (.1, -.25, .5), mat('cfd3da', .3, .8), rot=(math.radians(20), 0, 0))
sphere(.04, (.1, -.3, .66), mat('e0443a', .3))
export('time-machine')

# 3) Bamboo copter (take-copter): yellow rotor on a short stem, on a little stand
reset()
cyl(.12, .03, (0, 0, .015), mat('6b4f3a', .6))
cyl(.012, .26, (0, 0, .16), mat('f2c230', .4))
box((.5, .05, .012), (0, 0, .3), mat('f2c230', .35), rot=(0, 0, math.radians(20)), bevel=.004)
sphere(.03, (0, 0, .3), mat('f2c230', .35))
export('bamboo-copter')

# 4) Dorayaki plate: stacked pancakes on a plate
reset()
cyl(.24, .03, (0, 0, .015), mat('f4f1ea', .3), bevel=.008)
for i in range(3):
    z = .05 + i * .062
    cyl(.13, .026, (0, 0, z), mat('b8682b', .55), bevel=.01)
    cyl(.115, .012, (0, 0, z + .02), mat('5a2b20', .7))
    cyl(.13, .026, (0, 0, z + .035), mat('c97a36', .55), bevel=.01)
export('dorayaki')

# 5) Concrete pipes from the empty lot: three big pipes, two below and one on top
reset()
grey = mat('a9a9a3', .9)
for x, z in ((-.62, .55), (.62, .55), (0, 1.5)):
    tube(.55, .42, 2.0, (x, 0, z), grey, rot=(math.radians(90), 0, 0))
export('pipes')

# 6) Closet (oshiire) with futon: Doraemon's bed
reset()
wood, paper = mat('c9a676', .6), mat('f3eee0', .8)
box((1.8, .06, 2.0), (0, .42, 1.0), mat('6d5638', .8))                     # back
for x in (-.87, .87): box((.06, .9, 2.0), (x, 0, 1.0), wood, bevel=.01)        # sides
box((1.8, .9, .06), (0, 0, 1.97), wood, bevel=.01)                            # top
box((1.8, .9, .06), (0, 0, .03), wood, bevel=.01)                             # bottom
box((1.74, .86, .06), (0, 0, 1.0), wood, bevel=.01)                           # middle shelf (upper berth)
box((1.5, .7, .14), (0, -.02, 1.1), mat('5aa3e0', .8), bevel=.05)             # futon
box((.45, .4, .1), (-.5, -.02, 1.22), mat('f7f7f2', .8), bevel=.04)            # pillow
box((.86, .05, .9), (.43, -.45, .5), paper, bevel=.01)                        # lower sliding doors
box((.86, .05, .9), (-.43, -.47, .5), paper, bevel=.01)
for x in (-.43, .43):
    for z in (.2, .5, .8): box((.84, .055, .015), (x, -.46 + (.0 if x > 0 else -.02), z), wood, bevel=0)
export('closet')

# 7) Gadget pocket sign: the white half-moon pocket as a wall badge
reset()
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.5, depth=.06, rotation=(math.radians(90), 0, 0), location=(0, 0, .5))
o = bpy.context.object; put(o, mat('f7f7f2', .5), smooth=True)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .75)); cut = bpy.context.object; cut.scale = (1.2, .2, .5)
mod = o.modifiers.new('half', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'
bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='half'); bpy.data.objects.remove(cut)
box((1.0, .04, .025), (0, -.02, .5), mat('18181c', .6), bevel=0)
export('pocket-sign')

# 8) Blackboard: green board, wooden frame, chalk tray
reset()
box((2.6, .08, 1.3), (0, 0, 1.45), mat('2f5d46', .9), bevel=.0)
for z in (.78, 2.12): box((2.74, .12, .08), (0, 0, z), mat('8b6b4a', .6))
for x in (-1.33, 1.33): box((.08, .12, 1.42), (x, 0, 1.45), mat('8b6b4a', .6))
box((2.6, .2, .04), (0, -.1, .8), mat('8b6b4a', .6))
for i, c in enumerate(('f7f7f2', 'f2c94c', 'f48fb1')): cyl(.012, .1, (-.4 + i * .15, -.12, .83), mat(c, .8), rot=(0, math.radians(90), 0))
for i, w in enumerate((1.5, 1.1, 1.8)): box((w, .01, .03), (-1.1 + w / 2 + .1, -.045, 1.85 - i * .22), mat('e8eee9', .9), bevel=0)  # chalk lines
export('blackboard')

# 9) Chabudai: round low tea table with teapot and cups
reset()
cyl(.55, .05, (0, 0, .32), mat('8a5a35', .5), bevel=.01)
for a in range(4): cyl(.03, .3, (math.cos(a * math.pi / 2) * .35, math.sin(a * math.pi / 2) * .35, .15), mat('6b4426', .6))
sphere(.09, (0, 0, .42), mat('3f6e4f', .4), scale=(1, 1, .8))
for a in range(3): cyl(.035, .06, (math.cos(a * 2.1) * .3, math.sin(a * 2.1) * .3, .38), mat('e8e2d0', .4))
export('chabudai')

# 10) Test paper with a big red zero (Nobita's famous 0 score), on a small stack
reset()
for i in range(4): box((.42, .3, .006), (i * .01, i * .008, .004 + i * .006), mat('f7f5ee', .9), rot=(0, 0, math.radians(i * 3)), bevel=0)
bpy.ops.mesh.primitive_torus_add(major_radius=.07, minor_radius=.012, location=(.08, 0, .032)); o = bpy.context.object; o.scale = (.75, 1, .3); put(o, mat('e0221a', .5))
for i in range(4): box((.18, .006, .004), (-.07, -.08 + i * .05, .03), mat('6a6a6a', .9), bevel=0)
export('test-paper')

# 11) Utility pole with crossbar and wires stub
reset()
cyl(.12, 6, (0, 0, 3), mat('9a948a', .9), seg=20)
box((1.6, .12, .12), (0, 0, 5.4), mat('6b6b6b', .7), bevel=.0)
for x in (-.6, 0, .6): cyl(.05, .14, (x, 0, 5.52), mat('e8e2d0', .4))
box((.3, .04, .7), (0, -.13, 2.2), mat('f2c94c', .7), bevel=0)               # yellow sign
export('utility-pole')

# 12) Concrete block fence segment (2m)
reset()
for i in range(5):
    for j in range(4): box((.39, .14, .19), (-.8 + i * .4 + (.2 if j % 2 else 0) * 0, 0, .1 + j * .2), mat('bdb6a6' if (i + j) % 3 else 'b0a998', .95), bevel=.01)
box((2.0, .18, .05), (0, 0, .83), mat('9c9586', .9), bevel=.01)
export('block-fence')
