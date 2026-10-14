"""Smooth, rigged Doraemon-style character built in Blender, exported as .glb.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/doraemon.py -- [--preview]

Bones and clip names match Kenney's Blocky Characters (head, torso, arm-left/right,
leg-left/right; idle, walk, sit, interact-right, pick-up, emote-yes, emote-no) so the
office pages animate it with no extra config. Character faces -Y in Blender (= +Z in glTF).
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'models', 'doraemon.glb')
PREVIEW = '--preview' in sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30

# ---------- materials ----------
def mat(name, hex_, rough=.45, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = [int(hex_[i:i+2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*lin, 1)
    return m
BLUE, WHITE, RED = mat('blue', '1a9fe0'), mat('white', 'f6f6f1'), mat('red', 'e0221a')
GOLD, BLACK, MOUTH = mat('gold', 'f0bd2c', .3, .6), mat('black', '18181c', .6), mat('mouth', 'e01a17', .6)
TONGUE = mat('tongue', 'f08a3c', .6)

# ---------- primitives ----------
PARTS = {k: [] for k in ('torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right')}
def finish(o, m, bone, smooth=True):
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    PARTS[bone].append(o); return o
def sphere(loc, scale, m, bone, seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1, location=loc)
    o = bpy.context.object; o.scale = scale; return finish(o, m, bone)
def cyl(loc, r, depth, m, bone, rot=(0, 0, 0), seg=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, m, bone)
def torus(loc, R, r, m, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=12, location=loc, rotation=rot)
    return finish(bpy.context.object, m, bone)
def keep_below(o, z_world):
    """Cut a mesh with a horizontal plane and keep the lower half (for the pocket)."""
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z_world), plane_no=(0, 0, 1), clear_outer=True)
    bm.to_mesh(o.data); bm.free(); o.select_set(False)

# ---------- head (big: ~60% of height, like the reference) ----------
HEAD = ((0, 0, 1.0), (.47, .44, .45))
FACE = ((0, -.13, .92), (.43, .36, .34))
def face_y(x, z, off=0.0):
    """Front surface of the face ellipsoid at (x, z), pushed forward by off."""
    (cx, cy, cz), (rx, ry, rz) = FACE
    k = 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2
    return cy - ry * math.sqrt(max(k, 0)) - off
def stroke(pts, r, m, bone, off=.004):
    """A tube that hugs the face surface through (x, z) points."""
    cu = bpy.data.curves.new('stroke', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, (x, z) in enumerate(pts): sp.points[i].co = (x, face_y(x, z, off), z, 1)
    o = bpy.data.objects.new('stroke', cu); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)
    return finish(o, m, bone)
def decal(inside, x0, x1, z0, z1, m, bone, off, res=70):
    """A thin patch laid on the face surface wherever inside(x, z) is true."""
    bm = bmesh.new(); grid = {}
    for i in range(res + 1):
        for j in range(res + 1):
            x = x0 + (x1 - x0) * i / res; z = z0 + (z1 - z0) * j / res
            grid[i, j] = (x, z)
    verts = {}
    def v(i, j):
        if (i, j) not in verts:
            x, z = grid[i, j]; verts[i, j] = bm.verts.new((x, face_y(x, z, off), z))
        return verts[i, j]
    for i in range(res):
        for j in range(res):
            cx = (grid[i, j][0] + grid[i + 1, j][0]) / 2; cz = (grid[i, j][1] + grid[i, j + 1][1]) / 2
            if inside(cx, cz): bm.faces.new((v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j)))
    me = bpy.data.meshes.new('decal'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('decal', me); bpy.context.collection.objects.link(o)
    return finish(o, m, bone)

sphere(*HEAD, BLUE, 'head', seg=96)
sphere(*FACE, WHITE, 'head', seg=96)
for sx in (-1, 1):                                                          # tall eyes touching in the middle
    sphere((sx * .076, -.38, 1.2), (.084, .06, .122), BLACK, 'head')        # thin rim
    sphere((sx * .076, -.386, 1.2), (.076, .06, .114), WHITE, 'head')
    sphere((sx * .034, -.442, 1.17), (.021, .012, .028), BLACK, 'head')     # pupils, inner-low
NOSE_Z = 1.065
sphere((0, face_y(0, NOSE_Z, .035), NOSE_Z), (.06, .06, .06), RED, 'head')
sphere((-.02, face_y(-.02, NOSE_Z + .02, .085), NOSE_Z + .02), (.016, .01, .016), WHITE, 'head')  # highlight
# huge open mouth: flat top just under the whiskers, deep U below
MT, MW, MH = .95, .27, .225
in_mouth = lambda x, z: z <= MT and (x / MW) ** 2 + ((z - MT) / MH) ** 2 <= 1
decal(in_mouth, -MW - .01, MW + .01, MT - MH - .01, MT + .01, MOUTH, 'head', .004)
TZ = MT - MH + .06
decal(lambda x, z: in_mouth(x, z) and (x / .115) ** 2 + ((z - TZ) / .05) ** 2 <= 1,
      -.13, .13, TZ - .07, TZ + .07, TONGUE, 'head', .006)
rim = [(MW * math.cos(a), MT - MH * math.sin(a)) for a in [math.pi * i / 40 for i in range(41)]]
stroke([(-MW, MT)] + [(x, z) for x, z in reversed(rim)] , .0055, BLACK, 'head', .006)
stroke([(-MW, MT), (MW, MT)], .0055, BLACK, 'head', .006)
stroke([(0, NOSE_Z - .055), (0, MT)], .0055, BLACK, 'head', .006)           # nose to mouth
for sx in (-1, 1):                                                          # three long whiskers per side
    for z0, dz in ((1.075, .035), (1.025, 0), (.975, -.035)):
        stroke([(sx * (.12 + .26 * t), z0 + dz * t) for t in [i / 10 for i in range(11)]], .0055, BLACK, 'head', .006)

# ---------- torso ----------
sphere((0, 0, .45), (.3, .27, .27), BLUE, 'torso')
sphere((0, -.14, .43), (.245, .15, .235), WHITE, 'torso')                 # belly
pr = sphere((0, -.282, .44), (.19, .02, .15), BLACK, 'torso'); keep_below(pr, .442)  # pocket outline
p = sphere((0, -.288, .44), (.18, .022, .14), WHITE, 'torso'); keep_below(p, .44)
torus((0, 0, .6), .265, .032, RED, 'torso')                               # collar
sphere((0, -.285, .55), (.062, .062, .062), GOLD, 'torso')                  # bell
torus((0, -.285, .56), .061, .007, BLACK, 'torso')
cyl((0, -.343, .535), .007, .035, BLACK, 'torso')
sphere((0, .29, .36), (.05, .05, .05), RED, 'torso')                      # tail

# ---------- arms & legs ----------
for sx, bone in ((1, 'arm-left'), (-1, 'arm-right')):
    cyl((sx * .33, 0, .63), .07, .24, BLUE, bone, rot=(0, math.radians(sx * 22), 0))
    sphere((sx * .38, -.01, .5), (.085, .085, .085), WHITE, bone)
for sx, bone in ((1, 'leg-left'), (-1, 'leg-right')):
    cyl((sx * .14, 0, .16), .1, .18, BLUE, bone)
    sphere((sx * .15, -.04, .05), (.13, .17, .06), WHITE, bone)

# ---------- one mesh, vertex groups per bone ----------
objs = []
for bone, lst in PARTS.items():
    for o in lst:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        o.select_set(False); objs.append(o)
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
body = bpy.context.object; body.name = 'doraemon-mesh'

# ---------- armature ----------
bpy.ops.object.armature_add(location=(0, 0, 0))
rig = bpy.context.object; rig.name = 'doraemon'
bpy.ops.object.mode_set(mode='EDIT')
eb = rig.data.edit_bones; eb.remove(eb[0])
def bone(name, head, tail, parent=None):
    b = eb.new(name); b.head = head; b.tail = tail; b.roll = 0
    if parent: b.parent = eb[parent]
    return b
bone('root', (0, 0, 0), (0, 0, .15))
bone('torso', (0, 0, .28), (0, 0, .78), 'root')
bone('head', (0, 0, .8), (0, 0, 1.35), 'torso')
bone('arm-left', (.29, 0, .72), (.38, 0, .48), 'torso')
bone('arm-right', (-.29, 0, .72), (-.38, 0, .48), 'torso')
bone('leg-left', (.14, 0, .28), (.14, 0, .02), 'root')
bone('leg-right', (-.14, 0, .28), (-.14, 0, .02), 'root')
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
mod = body.modifiers.new('Armature', 'ARMATURE'); mod.object = rig

# ---------- animation ----------
# Rotations are in each bone's local space. For the limb bones (pointing down),
# +X rotation swings the limb toward -Y (the character's front).
rig.animation_data_create()
for pb in rig.pose.bones: pb.rotation_mode = 'XYZ'
def clip(name, frames, keys):
    """keys: {bone: fn(t)->((rx,ry,rz) degrees, (lx,ly,lz) or None)} sampled on frames."""
    act = bpy.data.actions.new(name); act.use_fake_user = True
    rig.animation_data.action = act
    for pb in rig.pose.bones: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
    n = 12
    for i in range(n + 1):
        t = i / n; f = 1 + round(t * frames)
        for b in rig.pose.bones:
            fn = keys.get(b.name)
            r, l = fn(t) if fn else ((0, 0, 0), None)
            b.rotation_euler = [math.radians(a) for a in r]; b.keyframe_insert('rotation_euler', frame=f)
            if l is not None or b.name == 'root':
                b.location = l or (0, 0, 0); b.keyframe_insert('location', frame=f)
    track = rig.animation_data.nla_tracks.new(); track.name = name
    track.strips.new(name, 1, act); rig.animation_data.action = None
S = lambda t, k=1: math.sin(t * 2 * math.pi * k)
bump = lambda t: math.sin(t * math.pi)
clip('idle', 60, {
    'head': lambda t: ((0, 3 * S(t), 0), None),
    'arm-left': lambda t: ((0, 0, 3 * S(t)), None), 'arm-right': lambda t: ((0, 0, -3 * S(t)), None),
    'root': lambda t: ((0, 0, 0), (0, .006 * S(t, 2), 0))})
clip('walk', 18, {
    'leg-left': lambda t: ((32 * S(t), 0, 0), None), 'leg-right': lambda t: ((-32 * S(t), 0, 0), None),
    'arm-left': lambda t: ((-28 * S(t), 0, 0), None), 'arm-right': lambda t: ((28 * S(t), 0, 0), None),
    'head': lambda t: ((0, 3 * S(t), 0), None),
    'root': lambda t: ((0, 0, 0), (0, .04 * abs(S(t)), 0))})
clip('interact-right', 30, {
    'arm-right': lambda t: ((-75 - 15 * S(t, 2), 0, 0), None), 'arm-left': lambda t: ((-35 - 8 * S(t, 2), 0, 0), None),
    'head': lambda t: ((8, 0, 0), None)})
clip('pick-up', 27, {
    'arm-left': lambda t: ((-80 * bump(t), 0, 0), None), 'arm-right': lambda t: ((-80 * bump(t), 0, 0), None),
    'torso': lambda t: ((12 * bump(t), 0, 0), None)})
clip('emote-yes', 30, {
    'head': lambda t: ((16 * max(0, S(t, 2)), 0, 0), None),
    'arm-right': lambda t: ((0, 0, -140 * bump(t)), None)})
clip('emote-no', 30, {'head': lambda t: ((0, 22 * S(t, 2), 0), None)})
clip('sit', 60, {
    'leg-left': lambda t: ((-85, 0, 0), None), 'leg-right': lambda t: ((-85, 0, 0), None),
    'arm-left': lambda t: ((-20, 0, 0), None), 'arm-right': lambda t: ((-20, 0, 0), None),
    'root': lambda t: ((0, 0, 0), (0, -.17 + .004 * S(t), 0))})

# ---------- preview render (optional) ----------
if PREVIEW:
    for tr in rig.animation_data.nla_tracks: tr.mute = True
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True
    scene.render.resolution_x = scene.render.resolution_y = 640
    world = bpy.data.worlds.new('w'); scene.world = world
    bpy.ops.object.camera_add(); cam = bpy.context.object; scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.9
    pose = os.environ.get('POSE')
    if pose:
        tr = rig.animation_data.nla_tracks[pose]; tr.mute = False
        scene.frame_set(int(os.environ.get('FRAME', '8')))
    for tag, ang in (('front', 0), ('three_quarter', 35), ('side', 90)):
        a = math.radians(ang)
        cam.location = (math.sin(a) * 4, -math.cos(a) * 4, 1.25)
        cam.rotation_euler = (math.radians(82), 0, a)
        scene.render.filepath = os.path.join(ROOT, 'tools', 'blender', 'preview', f'doraemon_{pose or "rest"}_{tag}.png')
        bpy.ops.render.render(write_still=True)
    sys.exit(0)

# ---------- export ----------
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True); body.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_apply=False, export_yup=True)
print('EXPORTED', OUT, os.path.getsize(OUT) // 1024, 'KB')
