"""Hand-held Doraemon gadgets (ของวิเศษ) → models/gadgets/<id>.glb, about 30–50 cm each.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender/doraemon_gadgets.py -- [--preview] [id ...]
"""
import bpy, bmesh, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'models', 'gadgets'); os.makedirs(OUT, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in ARGS
ONLY = [a for a in ARGS if not a.startswith('--')]
R = math.radians

MATS = {}
def m(hex_, rough=.45, metal=0.0, emit=0.0):
    key = (hex_, rough, metal, emit)
    if key in MATS: return MATS[key]
    mt = bpy.data.materials.new(hex_); mt.use_nodes = True
    b = mt.node_tree.nodes['Principled BSDF']
    c = [int(hex_[i:i+2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*lin, 1); b.inputs['Emission Strength'].default_value = emit
    mt.diffuse_color = (*lin, 1); MATS[key] = mt; return mt
def fin(o, mat, smooth=True, bevel=0):
    o.data.materials.clear(); o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = smooth; p.material_index = 0
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    return o
def box(s, loc, mat, rot=(0, 0, 0), bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = s
    return fin(o, mat, smooth=False, bevel=bevel)
def cyl(r, d, loc, mat, rot=(0, 0, 0), seg=32, r2=None, bevel=0):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d, location=loc, rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r2, depth=d, location=loc, rotation=rot)
    return fin(bpy.context.object, mat, bevel=bevel)
def sph(r, loc, mat, scale=(1, 1, 1), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    o = bpy.context.object; o.scale = scale; return fin(o, mat)
def tor(R_, r, loc, mat, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_, minor_radius=r, major_segments=48, minor_segments=12, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = scale; return fin(o, mat)
def star(r_out, r_in, depth, loc, mat, rot=(0, 0, 0)):
    bm = bmesh.new(); pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5; rr = r_out if i % 2 == 0 else r_in
        pts.append(bm.verts.new((math.cos(a) * rr, 0, math.sin(a) * rr)))
    f = bm.faces.new(pts); bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in bm.verts:
        if abs(v.co.y) < 1e-6 and v not in pts: pass
    ext = [v for v in bm.verts if v not in pts]
    for v in ext: v.co.y -= depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('star'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('star', me); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; return fin(o, mat, smooth=False)

WHITE = lambda: m('f7f7f2', .5)
BLACK = lambda: m('1b1b1f', .5)
RED = lambda: m('e0221a', .45)
YEL = lambda: m('f2c230', .4)
METAL = lambda: m('c9ced6', .3, .8)

GADGETS = {}
def gadget(fn): GADGETS[fn.__name__.replace('_', '-')] = fn; return fn

@gadget
def small_light():          # ไฟฉายย่อส่วน
    cyl(.035, .26, (0, 0, .13), m('d7d9de', .3, .7), rot=(R(90), 0, 0))
    cyl(.06, .08, (0, -.16, .13), m('9aa0aa', .3, .7), rot=(R(90), 0, 0), r2=.04)
    cyl(.055, .01, (0, -.205, .13), m('ffe98a', .2, 0, 2.5), rot=(R(90), 0, 0))
    box((.03, .05, .02), (0, .02, .17), RED())
@gadget
def diorama_set():          # ดิโอรามาเซ็ท
    box((.4, .3, .03), (0, 0, .015), m('7cb36b', .8))
    for i, (x, y, c) in enumerate(((-.12, -.05, 'f2e3c6'), (.05, .06, 'cfe3f2'), (.13, -.08, 'f6d0d8'))):
        box((.08, .08, .07), (x, y, .065), m(c, .7)); cyl(.065, .05, (x, y, .125), m('b5482f', .6), seg=4, r2=.0, rot=(0, 0, R(45)))
@gadget
def delivery_bag():         # กระเป๋าส่งมาให้
    box((.3, .12, .22), (0, 0, .11), m('d9824a', .7), bevel=.02)
    box((.31, .125, .06), (0, 0, .2), m('b4602f', .7), bevel=.015)
    tor(.07, .012, (0, 0, .25), m('6b3d1e', .6), rot=(R(90), 0, 0))
    box((.05, .01, .04), (0, -.065, .18), YEL())
@gadget
def telepathy_card():       # บัตรโทรจิตมิตรภาพ
    box((.22, .01, .14), (0, 0, .1), m('f48fb1', .4), bevel=.004)
    sph(.025, (-.03, -.008, .1), RED(), (1, .3, 1)); sph(.025, (.03, -.008, .1), RED(), (1, .3, 1))
    cyl(.03, .01, (0, -.008, .08), RED(), rot=(R(90), 0, 0), seg=3)
@gadget
def dowsing_wire():         # ลวดขุดตรงนี้ซิ
    for x in (-.06, .06):
        cyl(.012, .14, (x, 0, .07), m('8b5a2b', .7))
        cyl(.006, .3, (x, -.15, .14), METAL(), rot=(R(90), 0, 0))
@gadget
def encyclopedia():         # สารานุกรมครอบจักรวาล
    box((.26, .1, .32), (0, 0, .16), m('3b5bdb', .6), bevel=.008)
    box((.24, .09, .3), (.01, 0, .16), m('f4efe2', .9), bevel=0)
    box((.03, .102, .32), (-.13, 0, .16), m('2b46b3', .6))
    box((.12, .004, .04), (0, -.051, .24), YEL(), bevel=0)
@gadget
def memory_bread():         # ขนมปังช่วยจำ
    box((.2, .03, .2), (0, 0, .1), m('c98a45', .8), bevel=.02)
    box((.17, .032, .17), (0, 0, .095), m('f5e7c8', .9), bevel=.01)
    for i in range(3): box((.11 - i * .02, .034, .006), (0, 0, .13 - i * .03), m('3a3a3a', .9), bevel=0)
@gadget
def translation_konjac():   # วุ้นแปลภาษา
    cyl(.14, .015, (0, 0, .008), WHITE(), bevel=.004)
    box((.14, .1, .07), (0, 0, .05), m('b9b3a6', .3), bevel=.015)
    for x in (-.04, 0, .04): box((.01, .101, .072), (x, 0, .05), m('8f897c', .4), bevel=0)
@gadget
def time_tv():              # ทีวีกาลเวลา
    box((.3, .2, .22), (0, 0, .13), m('8b5a2b', .5), bevel=.02)
    box((.2, .01, .15), (-.03, -.1, .13), m('7fd3ff', .2, 0, 1.2), bevel=0)
    for x in (.1, .12): cyl(.012, .01, (x, -.1, .17 - (x - .1) * 3), YEL(), rot=(R(90), 0, 0))
    for a in (-25, 25): cyl(.004, .18, (math.sin(R(a)) * .07, 0, .32), METAL(), rot=(0, R(a), 0))
    for x in (-.11, .11): cyl(.012, .04, (x, 0, .01), BLACK())
@gadget
def wish_diary():           # สมุดบันทึกเป็นจริง
    box((.2, .26, .025), (0, 0, .013), m('6d3fa0', .6), bevel=.006)
    box((.19, .25, .02), (.004, 0, .016), m('f7f3e8', .9), bevel=0)
    star(.03, .013, .004, (0, -.05, .03), YEL(), rot=(R(90), 0, 0))
    cyl(.008, .2, (.12, 0, .03), m('e0221a', .4), rot=(R(90), 0, 0))
@gadget
def computer_pencil():      # ดินสอคอมพิวเตอร์
    cyl(.02, .3, (0, 0, .2), m('2f9e5b', .4), seg=6)
    cyl(.02, .06, (0, 0, .025), m('f2d7a8', .6), seg=6, r2=.004)
    cyl(.021, .05, (0, 0, .37), m('c9ced6', .3, .8)); sph(.022, (0, 0, .4), m('ff8fab', .7))
    box((.016, .03, .04), (0, -.02, .26), m('7fd3ff', .2, 0, 1.5), bevel=0)     # little screen
@gadget
def copy_robot():           # หุ่นก๊อปปี้
    sph(.08, (0, 0, .27), m('d9d9d4', .5)); box((.12, .08, .14), (0, 0, .12), m('d9d9d4', .5), bevel=.02)
    sph(.025, (0, -.08, .27), RED())
    for x in (-.03, .03): sph(.012, (x, -.07, .3), BLACK())
@gadget
def time_cloth():           # ผ้าคลุมกาลเวลา
    for i in range(6):
        box((.32, .24, .012), (0, 0, .006 + i * .012), m('e0221a' if i % 2 else '3b5bdb', .8), rot=(0, 0, R(i * 4)), bevel=.004)
    for x in (-.1, 0, .1): sph(.02, (x, -.05, .08), YEL(), (1, 1, .3))
@gadget
def memory_hammer():        # ค้อนเรียกความจำ
    cyl(.012, .3, (0, 0, .15), m('8b5a2b', .6))
    cyl(.05, .16, (0, 0, .32), m('e86aa0', .5), rot=(0, R(90), 0), bevel=.01)
    cyl(.052, .02, (.08, 0, .32), YEL(), rot=(0, R(90), 0)); cyl(.052, .02, (-.08, 0, .32), YEL(), rot=(0, R(90), 0))
@gadget
def air_cannon():           # ปืนใหญ่อัดอากาศ
    cyl(.07, .3, (0, -.05, .1), m('8d939e', .3, .7), rot=(R(90), 0, 0), bevel=.01)
    cyl(.08, .04, (0, -.21, .1), m('5c636e', .3, .7), rot=(R(90), 0, 0))
    cyl(.05, .3, (0, -.05, .1), BLACK(), rot=(R(90), 0, 0))
    box((.05, .08, .03), (0, .04, .03), m('5c636e', .4))
@gadget
def time_stop_watch():      # นาฬิกาหยุดเวลา
    cyl(.1, .03, (0, 0, .12), m('c9ced6', .3, .8), rot=(R(90), 0, 0))
    cyl(.088, .032, (0, 0, .12), WHITE(), rot=(R(90), 0, 0))
    box((.006, .034, .07), (0, -.002, .145), BLACK(), bevel=0); box((.05, .034, .006), (.02, -.002, .12), RED(), bevel=0)
    cyl(.02, .03, (0, 0, .235), m('c9ced6', .3, .8)); cyl(.03, .015, (0, 0, .255), RED())
@gadget
def mini_baseball():        # สนามเบสบอลขนาดจิ๋ว
    cyl(.22, .02, (0, 0, .01), m('5aa65a', .8), seg=4, rot=(0, 0, R(45)))
    cyl(.12, .021, (0, 0, .011), m('c79a62', .8), seg=4, rot=(0, 0, R(45)))
    for x, y in ((0, -.12), (.12, 0), (0, .12), (-.12, 0)): box((.02, .02, .006), (x, y, .023), WHITE(), bevel=0)
    sph(.012, (0, 0, .03), WHITE())
@gadget
def psychic_hat():          # หมวกพลังจิต
    sph(.13, (0, 0, .03), m('6d3fa0', .5), (1, 1, .9))
    cyl(.14, .015, (0, -.03, .035), m('5a2f88', .5), r2=.14)
    cyl(.004, .12, (0, 0, .2), METAL()); sph(.02, (0, 0, .27), m('ffe14d', .3, 0, 2))
@gadget
def pass_loop():            # ห่วงผ่านตลอด
    tor(.16, .02, (0, 0, .18), m('f2c230', .35, .3), rot=(R(90), 0, 0))
    tor(.135, .006, (0, -.01, .18), m('2b2b2f', .4), rot=(R(90), 0, 0))
@gadget
def wish_star():            # ดาวอธิษฐาน
    star(.14, .06, .04, (0, .02, .17), m('ffd23f', .3, .2, 1.2))
    cyl(.006, .12, (0, 0, .05), METAL())
@gadget
def dorayaki():             # โดรายากิ
    cyl(.09, .025, (0, 0, .02), m('b8682b', .55), bevel=.008)
    cyl(.08, .012, (0, 0, .04), m('5a2b20', .7))
    cyl(.09, .025, (0, 0, .055), m('c97a36', .55), bevel=.008)
@gadget
def cocoon_bag():           # ถุงนอนสไตล์ดักแด้
    sph(.12, (0, 0, .12), m('8fbf6a', .7), (1, 2.2, .9))
    for y in (-.12, 0, .12): tor(.11, .01, (0, y, .12), m('6e9a4e', .7), rot=(R(90), 0, 0), scale=(1, 1, .82))
@gadget
def fishing_pond():         # บ่อตกปลาในห้อง
    cyl(.18, .02, (0, 0, .01), m('3b8fd6', .1))
    tor(.18, .012, (0, 0, .02), m('8b5a2b', .6))
    cyl(.006, .4, (.1, .05, .2), m('8b5a2b', .6), rot=(R(-30), R(20), 0))
    sph(.015, (-.03, -.02, .03), RED())
@gadget
def camping_balloon():      # บอลลูนแคมปิ้ง
    sph(.15, (0, 0, .32), m('ff7f50', .5))
    for a in range(0, 360, 60): box((.008, .008, .2), (math.cos(R(a)) * .1, math.sin(R(a)) * .1, .16), m('e85f30', .6), bevel=0)
    box((.1, .1, .07), (0, 0, .04), m('a5763f', .8), bevel=.008)
@gadget
def mirror_world():         # กระจกพลิกโลก
    pink = m('e86a8a', .45)
    for x in (-.135, .135): box((.03, .03, .44), (x, 0, .26), pink, bevel=.01)       # frame: two sides…
    for z in (.055, .465): box((.3, .03, .03), (0, 0, z), pink, bevel=.01)           # …top and bottom, open in the middle
    g = box((.25, .01, .39), (0, 0, .26), m('dfe6ee', .1, .9), bevel=0)         # the glass; the page swaps it for a see-through pane
    g.name = 'Glass'
    for x in (-.12, .12): box((.03, .1, .04), (x, 0, .02), pink, bevel=.01)          # two feet
    sph(.02, (0, -.02, .49), YEL())                                                  # crest

def render(name):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x = sc.render.resolution_y = 220; sc.world = bpy.data.worlds.new('w')
    bpy.ops.object.empty_add(location=(0, 0, .15)); tgt = bpy.context.object
    bpy.ops.object.camera_add(location=(.9, -1.3, 1.0)); cam = bpy.context.object; sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = .7
    tc = cam.constraints.new('TRACK_TO'); tc.target = tgt; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    sc.render.filepath = os.path.join(HERE, 'preview', f'gadget_{name}.png'); bpy.ops.render.render(write_still=True)

for name, fn in GADGETS.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
    fn()
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True)
    print('EXPORTED', name, os.path.getsize(path) // 1024, 'KB')
    if PREVIEW: render(name)
