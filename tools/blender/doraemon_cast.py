"""The Doraemon cast as rigged chibi characters: models/cast/<name>.glb.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/doraemon_cast.py -- [--preview] [name ...]

Same bone names and clip names as doraemon.py / Kenney Blocky Characters.
Characters face -Y in Blender (= +Z in glTF).
"""
import bpy, bmesh, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'models', 'cast'); os.makedirs(OUT, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in ARGS
ONLY = [a for a in ARGS if not a.startswith('--')]

# ---------- helpers ----------
MATS = {}
def mat(hex_, rough=.55):
    if hex_ in MATS: return MATS[hex_]
    m = bpy.data.materials.new(hex_); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = [int(hex_[i:i+2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*lin, 1); MATS[hex_] = m; return m
PARTS = {}
def finish(o, m, bone):
    o.data.materials.append(mat(m))
    for p in o.data.polygons: p.use_smooth = True
    PARTS[bone].append(o); return o
def sphere(loc, scale, m, bone, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1, location=loc)
    o = bpy.context.object; o.scale = scale; return finish(o, m, bone)
def cyl(loc, r, depth, m, bone, rot=(0, 0, 0), r2=None, seg=24):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, m, bone)
def torus(loc, R, r, m, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=32, minor_segments=10, location=loc, rotation=rot)
    return finish(bpy.context.object, m, bone)
def cut(o, z, keep='above'):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1),
                           clear_inner=(keep == 'above'), clear_outer=(keep == 'below'))
    bm.to_mesh(o.data); bm.free(); o.select_set(False); return o

# ---------- body template ----------
HZ, HR = 1.2, .3          # head centre / radius
def base_body(c):
    skin = c.get('skin', 'f6d2b4')
    # head + face
    sphere((0, 0, HZ), (HR, HR * .95, HR), skin, 'head')
    for sx in (-1, 1):
        sphere((sx * .1, -HR * .88, HZ + .02), (.032, .02, .05), '1b1b1f', 'head')                 # eyes
        sphere((sx * .107, -HR * .9, HZ + .04), (.01, .008, .012), 'ffffff', 'head')               # catchlight
        sphere((sx * HR * .98, 0, HZ), (.05, .04, .07), skin, 'head')                              # ears
    sphere((0, -HR * .97, HZ - .05), (.03, .025, .025), skin, 'head')                              # nose
    m = sphere((0, -HR * .86, HZ - .14), (.08, .03, .04), 'c0392b', 'head'); cut(m, HZ - .13, 'below')  # smile
    # torso: shirt
    sphere((0, 0, .7), (.2 * c.get('w', 1), .15, .24), c['shirt'], 'torso')
    cyl((0, 0, .9), .06, .1, skin, 'torso')                                                         # neck
    if c.get('collar'): torus((0, 0, .9), .07, .02, c['collar'], 'torso')
    # hips: shorts / trousers / skirt
    if c.get('skirt'):
        cyl((0, 0, .5), .29, .32, c['skirt'], 'torso', r2=.15)
    else:
        sphere((0, 0, .5), (.19 * c.get('w', 1), .14, .1), c['pants'], 'torso')
    # arms: sleeve + forearm + hand
    for sx, b in ((1, 'arm-left'), (-1, 'arm-right')):
        x = (.2 * c.get('w', 1) + .03) * sx
        sphere((x, 0, .84), (.075, .075, .08), c['shirt'], b)                                       # sleeve
        cyl((x * 1.05, 0, .66), .045, .26, c.get('arm', skin), b)
        sphere((x * 1.08, -.01, .51), (.055, .055, .055), skin, b)                                  # hand
    # legs: (trouser) leg + sock + shoe
    for sx, b in ((1, 'leg-left'), (-1, 'leg-right')):
        x = .085 * sx
        cyl((x, 0, .29), .05, .32, c.get('leg', skin), b)
        cyl((x, 0, .12), .053, .08, c.get('sock', 'f4f4f0'), b)
        sphere((x, -.04, .045), (.07, .11, .045), c.get('shoe', '3a4a8c'), b)

# ---------- the cast ----------
def hair_cap(col, z0=HZ + .07, scale=(1.06, 1.04, 1.05), back_z=None):
    """Hair cap above z0 (clear of the eyes); optional longer back/sides down to back_z."""
    h = sphere((0, .02, HZ), (HR * scale[0], HR * scale[1], HR * scale[2]), col, 'head')
    cut(h, z0, 'above')
    if back_z is not None:
        b = sphere((0, .03, HZ), (HR * scale[0], HR * scale[1], HR * scale[2]), col, 'head')
        cut(b, back_z, 'above')
        bm = bmesh.new(); bm.from_mesh(b.data)                       # keep only the back half
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, .02, 0), plane_no=(0, 1, 0), clear_inner=True)
        bm.to_mesh(b.data); bm.free()
    return h
def glasses():
    for sx in (-1, 1):
        torus((sx * .1, -HR * .92, HZ + .02), .065, .009, '1b1b1f', 'head', rot=(math.radians(90), 0, 0))
    cyl((0, -HR * .95, HZ + .03), .006, .07, '1b1b1f', 'head', rot=(0, math.radians(90), 0))

def nobita():
    base_body(dict(shirt='f2c94c', pants='2c3e7a', shoe='3b5bdb', collar='f2c94c'))
    hair_cap('1b1b1f', HZ + .09, back_z=HZ - .1)
    for sx in (-1, 0, 1): sphere((sx * .09, -HR * .8, HZ + .19), (.07, .045, .04), '1b1b1f', 'head')  # bangs
    glasses()
def shizuka():
    base_body(dict(shirt='f48fb1', skirt='f06292', shoe='d84343', collar='ffffff'))
    hair_cap('4a2c22', HZ + .08, (1.08, 1.06, 1.06), back_z=HZ - .15)
    sphere((0, -HR * .74, HZ + .19), (.2, .07, .05), '4a2c22', 'head')                              # fringe
    for sx in (-1, 1):
        sphere((sx * .33, .04, HZ - .12), (.07, .07, .12), '4a2c22', 'head')                       # pigtails
        sphere((sx * .3, .03, HZ - .02), (.035, .035, .035), 'e53935', 'head')                     # hair ties
def gian():
    base_body(dict(shirt='f39c12', pants='6d4c2f', shoe='2d2d2d', w=1.35, arm='f6d2b4'))
    hair_cap('2b2018', HZ + .1, back_z=HZ - .05)
def suneo():
    base_body(dict(shirt='2e9e5b', pants='26304f', shoe='8b2b2b', collar='ffffff'))
    hair_cap('2b2018', HZ + .08, back_z=HZ - .08)
    for ang in (-60, 0, 60):                                                                       # spiky swoop
        a = math.radians(ang)
        cyl((math.sin(a) * .16, .26, HZ + .16), .08, .3, '2b2018', 'head', rot=(math.radians(-60), 0, a * .6), r2=.0)
def dekisugi():
    base_body(dict(shirt='6fa8dc', pants='1f2d4f', shoe='5b3a29', collar='ffffff'))
    hair_cap('5b3a29', HZ + .09, back_z=HZ - .08)
    sphere((-.08, -HR * .72, HZ + .21), (.17, .07, .06), '5b3a29', 'head')                         # side part
def sensei():
    base_body(dict(shirt='4b5563', pants='374151', shoe='1b1b1f', collar='ffffff', w=1.1, arm='4b5563', leg='374151', sock='374151'))
    hair_cap('1b1b1f', HZ + .14, (1.05, 1.03, .98), back_z=HZ - .1)
    sphere((0, .02, HZ + .27), (.15, .15, .05), 'f6d2b4', 'head')                                   # balding crown
    cyl((0, -.155, .72), .022, .26, 'c0392b', 'torso')                                              # tie
    sphere((0, -HR * .92, HZ - .09), (.09, .02, .025), '1b1b1f', 'head')                           # moustache
    glasses()

CAST = {'nobita': (nobita, (1, 1, 1)), 'shizuka': (shizuka, (1, 1, 1)), 'gian': (gian, (1.2, 1.15, 1.1)),
        'suneo': (suneo, (.95, .95, .95)), 'dekisugi': (dekisugi, (1, 1, 1)), 'sensei': (sensei, (1.05, 1.05, 1.3))}

# ---------- rig + clips ----------
S = lambda t, k=1: math.sin(t * 2 * math.pi * k)
bump = lambda t: math.sin(t * math.pi)
CLIPS = [
    ('idle', 60, {'head': lambda t: ((0, 3 * S(t), 0), None),
                  'arm-left': lambda t: ((0, 0, 3 * S(t)), None), 'arm-right': lambda t: ((0, 0, -3 * S(t)), None),
                  'root': lambda t: ((0, 0, 0), (0, .005 * S(t, 2), 0))}),
    ('walk', 20, {'leg-left': lambda t: ((30 * S(t), 0, 0), None), 'leg-right': lambda t: ((-30 * S(t), 0, 0), None),
                  'arm-left': lambda t: ((-30 * S(t), 0, 0), None), 'arm-right': lambda t: ((30 * S(t), 0, 0), None),
                  'root': lambda t: ((0, 0, 0), (0, .03 * abs(S(t)), 0))}),
    ('interact-right', 30, {'arm-right': lambda t: ((-70 - 15 * S(t, 2), 0, 0), None),
                            'arm-left': lambda t: ((-30 - 8 * S(t, 2), 0, 0), None), 'head': lambda t: ((10, 0, 0), None)}),
    ('pick-up', 27, {'arm-left': lambda t: ((-80 * bump(t), 0, 0), None), 'arm-right': lambda t: ((-80 * bump(t), 0, 0), None),
                     'torso': lambda t: ((12 * bump(t), 0, 0), None)}),
    ('emote-yes', 30, {'head': lambda t: ((16 * max(0, S(t, 2)), 0, 0), None),
                       'arm-right': lambda t: ((0, 0, -150 * bump(t)), None)}),
    ('emote-no', 30, {'head': lambda t: ((0, 22 * S(t, 2), 0), None)}),
    ('sit', 60, {'leg-left': lambda t: ((-85, 0, 0), None), 'leg-right': lambda t: ((-85, 0, 0), None),
                 'arm-left': lambda t: ((-15, 0, 0), None), 'arm-right': lambda t: ((-15, 0, 0), None),
                 'root': lambda t: ((0, 0, 0), (0, -.26 + .004 * S(t), 0))}),
]
def build(name, fn, scale):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    for k in ('torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right'): PARTS[k] = []
    fn()
    objs = []
    for bone, lst in PARTS.items():
        for o in lst:
            bpy.context.view_layer.objects.active = o; o.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
            o.select_set(False); objs.append(o)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    body = bpy.context.object; body.name = name + '-mesh'
    bpy.ops.object.armature_add(location=(0, 0, 0)); rig = bpy.context.object; rig.name = name
    bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones; eb.remove(eb[0])
    def bone(n, h, t, p=None):
        b = eb.new(n); b.head = h; b.tail = t; b.roll = 0
        if p: b.parent = eb[p]
    bone('root', (0, 0, 0), (0, 0, .15)); bone('torso', (0, 0, .45), (0, 0, .92), 'root')
    bone('head', (0, 0, .93), (0, 0, 1.5), 'torso')
    bone('arm-left', (.23, 0, .87), (.26, 0, .5), 'torso'); bone('arm-right', (-.23, 0, .87), (-.26, 0, .5), 'torso')
    bone('leg-left', (.085, 0, .45), (.085, 0, .02), 'root'); bone('leg-right', (-.085, 0, .45), (-.085, 0, .02), 'root')
    bpy.ops.object.mode_set(mode='OBJECT')
    body.parent = rig; m = body.modifiers.new('Armature', 'ARMATURE'); m.object = rig
    rig.scale = scale
    rig.animation_data_create()
    for pb in rig.pose.bones: pb.rotation_mode = 'XYZ'
    for cname, frames, keys in CLIPS:
        act = bpy.data.actions.new(cname); act.use_fake_user = True; rig.animation_data.action = act
        for i in range(13):
            t = i / 12; f = 1 + round(t * frames)
            for b in rig.pose.bones:
                fnk = keys.get(b.name); r, l = fnk(t) if fnk else ((0, 0, 0), None)
                b.rotation_euler = [math.radians(a) for a in r]; b.keyframe_insert('rotation_euler', frame=f)
                if l is not None or b.name == 'root':
                    b.location = l or (0, 0, 0); b.keyframe_insert('location', frame=f)
        tr = rig.animation_data.nla_tracks.new(); tr.name = cname; tr.strips.new(cname, 1, act); rig.animation_data.action = None
    return rig, body

def render(name, rig):
    for tr in rig.animation_data.nla_tracks: tr.mute = True
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x = sc.render.resolution_y = 360; sc.world = bpy.data.worlds.new('w')
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0 * max(rig.scale)
    a = math.radians(25); cam.location = (math.sin(a) * 4, -math.cos(a) * 4, .8 * rig.scale[2] + .3)
    cam.rotation_euler = (math.radians(84), 0, a)
    sc.render.filepath = os.path.join(HERE, 'preview', f'cast_{name}.png'); bpy.ops.render.render(write_still=True)

for name, (fn, scale) in CAST.items():
    if ONLY and name not in ONLY: continue
    rig, body = build(name, fn, scale)
    bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); body.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='NLA_TRACKS', export_apply=False, export_yup=True)
    print('EXPORTED', name, os.path.getsize(path) // 1024, 'KB')
    if PREVIEW: render(name, rig)
