"""Build a rigged, animated voxel Doraemon-style character as a .glb.

Run:  python3 tools/build_doraemon_voxel.py  →  models/doraemon-voxel.glb

Node names and clip names match Kenney's Blocky Characters (head, torso,
arm-left/right, leg-left/right; idle, walk, sit, interact-right, pick-up,
emote-yes, emote-no) so the office pages animate it without extra config.
"""
import json, math, struct, os

R = 2          # voxels per design unit (higher = finer face detail)
V = 0.1 / R    # metres per voxel

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

BLUE, WHITE, RED, GOLD, BLACK, DARK, MOUTH = (srgb(c) for c in
    ('#1aa6e6', '#f7f7f2', '#e2231a', '#f2c230', '#1b1b1f', '#7a5a10', '#b3171b'))

def ellipsoid(cx, cy, cz, rx, ry, rz):
    out = []
    for x in range(math.floor((cx - rx) * R), math.ceil((cx + rx) * R) + 1):
        for y in range(math.floor((cy - ry) * R), math.ceil((cy + ry) * R) + 1):
            for z in range(math.floor((cz - rz) * R), math.ceil((cz + rz) * R) + 1):
                px, py, pz = (x + .5) / R, (y + .5) / R, (z + .5) / R
                if ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 + ((pz - cz) / rz) ** 2 <= 1:
                    out.append((x, y, z))
    return out

def near(v, target, tol): return abs(v - target) < tol

# ---------- parts (voxel coords, feet at y=0, facing +z) ----------
def head():
    vox = {}
    for (x, y, z) in ellipsoid(0, 16, 0, 6.6, 6.2, 6.2):
        px, py = (x + .5) / R, (y + .5) / R
        c = BLUE
        if z >= 0 and (px / 5.4) ** 2 + ((py - 14.9) / 5.0) ** 2 < 1:
            c = WHITE
            if py < 14.2 and near((px / 3.6) ** 2 + ((py - 14.2) / 2.7) ** 2, 1, .16): c = BLACK   # smile
            if near(px, 0, .28) and 11.6 < py < 15.4: c = BLACK                                     # philtrum
            ax = abs(px)
            if 2.3 < ax < 5.3:
                for base, slope in ((15.2, .3), (14.4, 0), (13.6, -.3)):
                    if near(py, base + (ax - 2.3) * slope, .26): c = BLACK
        for sx in (-1, 1):
            ex, ey = sx * 1.3, 18.3
            d = ((px - ex) / 1.3) ** 2 + ((py - ey) / 1.75) ** 2
            if z >= 0 and d < 1.12:
                c = BLACK if d > .86 else WHITE
                if ((px - sx * .55) / .42) ** 2 + ((py - 17.9) / .55) ** 2 < 1: c = BLACK
        vox[(x, y, z)] = c
    for v in ellipsoid(0, 16.1, 6.1, .95, .95, .95): vox[v] = RED
    for sx in (-1, 1):                                                          # eyes pop out a little
        for v in ellipsoid(sx * 1.3, 18.4, 4.6, 1.35, 1.8, 1.5):
            px, py = (v[0] + .5) / R, (v[1] + .5) / R
            d = ((px - sx * 1.3) / 1.35) ** 2 + ((py - 18.4) / 1.8) ** 2
            pupil = ((px - sx * .55) / .45) ** 2 + ((py - 18.0) / .6) ** 2 < 1
            vox[v] = BLACK if (d > .8 or pupil) else WHITE          # nose
    return vox

def torso():
    vox = {}
    for (x, y, z) in ellipsoid(0, 7.4, 0, 5.0, 4.2, 4.3):
        px, py = (x + .5) / R, (y + .5) / R
        c = BLUE
        if z >= 0 and (px / 3.7) ** 2 + ((py - 7.0) / 3.3) ** 2 < 1:
            c = WHITE
            if py < 7.0 and near((px / 2.6) ** 2 + ((py - 7.0) / 1.7) ** 2, 1, .28): c = BLACK  # pocket
        if py > 10.0: c = RED                                                    # collar
        vox[(x, y, z)] = c
    for v in ellipsoid(0, 10.4, 0, 5.2, .9, 4.5): vox[v] = RED                 # collar ring
    for v in ellipsoid(0, 9.6, 4.6, 1.4, 1.4, 1.4):                             # bell
        px, py = (v[0] + .5) / R, (v[1] + .5) / R
        vox[v] = DARK if (near(py, 9.8, .22) or (near(px, 0, .25) and py < 9.4)) else GOLD
    for v in ellipsoid(0, 6.0, -4.5, .9, .9, .9): vox[v] = RED                 # tail
    return vox

def arm(side):
    vox = {}
    for (x, y, z) in ellipsoid(side * 5.6, 7.8, 0, 1.3, 2.6, 1.3): vox[(x, y, z)] = BLUE
    for v in ellipsoid(side * 6.0, 4.9, .3, 1.6, 1.6, 1.6): vox[v] = WHITE       # round hand
    return vox

def leg(side):
    vox = {}
    for (x, y, z) in ellipsoid(side * 2.4, 2.6, 0, 1.9, 1.8, 1.9): vox[(x, y, z)] = BLUE
    for v in ellipsoid(side * 2.5, .9, .7, 2.4, 1.0, 2.9): vox[v] = WHITE        # big flat feet
    return vox

PIVOTS = {
    'torso': (0, 0, 0), 'head': (0, 10.6, 0),
    'arm-left': (5.2, 10.0, 0), 'arm-right': (-5.2, 10.0, 0),
    'leg-left': (2.4, 4.0, 0), 'leg-right': (-2.4, 4.0, 0),
}
# "left" is the character's left, which is -x when it faces +z... keep Kenney's convention (+x = left)
PARTS = {'torso': torso(), 'head': head(), 'arm-left': arm(1), 'arm-right': arm(-1), 'leg-left': leg(1), 'leg-right': leg(-1)}

# ---------- meshing (cull faces between voxels of the same part) ----------
FACES = [((1,0,0),[(1,0,0),(1,1,0),(1,1,1),(1,0,1)]), ((-1,0,0),[(0,0,1),(0,1,1),(0,1,0),(0,0,0)]),
         ((0,1,0),[(0,1,1),(1,1,1),(1,1,0),(0,1,0)]), ((0,-1,0),[(0,0,0),(1,0,0),(1,0,1),(0,0,1)]),
         ((0,0,1),[(1,0,1),(1,1,1),(0,1,1),(0,0,1)]), ((0,0,-1),[(0,0,0),(0,1,0),(1,1,0),(1,0,0)])]

def mesh(vox, pivot):
    pos, nor, col, idx = [], [], [], []
    for (x, y, z), c in vox.items():
        for n, quad in FACES:
            if (x + n[0], y + n[1], z + n[2]) in vox: continue
            base = len(pos) // 3
            for q in quad:
                pos += [(x + q[0] - pivot[0] * R) * V, (y + q[1] - pivot[1] * R) * V, (z + q[2] - pivot[2] * R) * V]
                nor += list(n); col += c
            idx += [base, base + 1, base + 2, base, base + 2, base + 3]
    return pos, nor, col, idx

# ---------- animation helpers ----------
def qx(deg): a = math.radians(deg) / 2; return [math.sin(a), 0, 0, math.cos(a)]
def qy(deg): a = math.radians(deg) / 2; return [0, math.sin(a), 0, math.cos(a)]
def qz(deg): a = math.radians(deg) / 2; return [0, 0, math.sin(a), math.cos(a)]
I = [0, 0, 0, 1]

def loop(fn, dur, n=13): return [(dur * i / (n - 1), fn(i / (n - 1))) for i in range(n)]
S = lambda t, k=1: math.sin(t * 2 * math.pi * k)

CLIPS = {
    'idle': {'dur': 2.0, 'tracks': {
        'head': ('rotation', loop(lambda t: qz(3 * S(t)), 2.0)),
        'arm-left': ('rotation', loop(lambda t: qz(4 + 3 * S(t)), 2.0)),
        'arm-right': ('rotation', loop(lambda t: qz(-4 - 3 * S(t)), 2.0)),
        'root': ('translation', loop(lambda t: [0, .006 * S(t, 2), 0], 2.0))}},
    'walk': {'dur': .6, 'tracks': {
        'leg-left': ('rotation', loop(lambda t: qx(32 * S(t)), .6)),
        'leg-right': ('rotation', loop(lambda t: qx(-32 * S(t)), .6)),
        'arm-left': ('rotation', loop(lambda t: qx(-28 * S(t)), .6)),
        'arm-right': ('rotation', loop(lambda t: qx(28 * S(t)), .6)),
        'head': ('rotation', loop(lambda t: qz(2.5 * S(t)), .6)),
        'root': ('translation', loop(lambda t: [0, .045 * abs(S(t)), 0], .6))}},
    'interact-right': {'dur': 1.0, 'tracks': {
        'arm-right': ('rotation', loop(lambda t: qx(-75 + 18 * S(t, 2)), 1.0)),
        'arm-left': ('rotation', loop(lambda t: qx(-35 - 10 * S(t, 2)), 1.0)),
        'head': ('rotation', loop(lambda t: qx(8), 1.0, 2))}},
    'pick-up': {'dur': .9, 'tracks': {
        'arm-left': ('rotation', loop(lambda t: qx(-80 * math.sin(t * math.pi)), .9)),
        'arm-right': ('rotation', loop(lambda t: qx(-80 * math.sin(t * math.pi)), .9)),
        'torso': ('rotation', loop(lambda t: qx(14 * math.sin(t * math.pi)), .9))}},
    'emote-yes': {'dur': 1.0, 'tracks': {
        'head': ('rotation', loop(lambda t: qx(16 * max(0, S(t, 2))), 1.0)),
        'arm-right': ('rotation', loop(lambda t: qz(-150 * math.sin(t * math.pi)), 1.0))}},
    'emote-no': {'dur': 1.0, 'tracks': {
        'head': ('rotation', loop(lambda t: qy(22 * S(t, 2)), 1.0))}},
    'sit': {'dur': 2.0, 'tracks': {
        'leg-left': ('rotation', loop(lambda t: qx(-85), 2.0, 2)),
        'leg-right': ('rotation', loop(lambda t: qx(-85), 2.0, 2)),
        'arm-left': ('rotation', loop(lambda t: qx(-20), 2.0, 2)),
        'arm-right': ('rotation', loop(lambda t: qx(-20), 2.0, 2)),
        'root': ('translation', loop(lambda t: [0, -.22 + .004 * S(t), 0], 2.0))}},
}

# ---------- glTF assembly ----------
buf = bytearray(); views = []; accessors = []
def add(data, fmt, comp, typ, count, target=None, minmax=None):
    while len(buf) % 4: buf.append(0)
    off = len(buf); raw = struct.pack('<' + fmt * len(data), *data); buf.extend(raw)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)}
    if target: v['target'] = target
    views.append(v)
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': count, 'type': typ}
    if minmax: a['min'], a['max'] = minmax
    accessors.append(a); return len(accessors) - 1

nodes, meshes = [], []
node_index = {}
order = ['root', 'torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right']
for name in order:
    node = {'name': name}
    if name != 'root':
        pos, nor, col, idx = mesh(PARTS[name], PIVOTS[name])
        n = len(pos) // 3
        mins = [min(pos[i::3]) for i in range(3)]; maxs = [max(pos[i::3]) for i in range(3)]
        prim = {'attributes': {
            'POSITION': add(pos, 'f', 5126, 'VEC3', n, 34962, (mins, maxs)),
            'NORMAL': add(nor, 'f', 5126, 'VEC3', n, 34962),
            'COLOR_0': add(col, 'f', 5126, 'VEC3', n, 34962)},
            'indices': add(idx, 'I', 5125, 'SCALAR', len(idx), 34963), 'material': 0}
        meshes.append({'name': name, 'primitives': [prim]}); node['mesh'] = len(meshes) - 1
        p = PIVOTS[name]; parent = PIVOTS['torso'] if name in ('head', 'arm-left', 'arm-right') else (0, 0, 0)
        node['translation'] = [(p[0] - parent[0]) * V * R, (p[1] - parent[1]) * V * R, (p[2] - parent[2]) * V * R]
    node_index[name] = len(nodes); nodes.append(node)
nodes[node_index['root']]['children'] = [node_index['torso'], node_index['leg-left'], node_index['leg-right']]
nodes[node_index['torso']]['children'] = [node_index['head'], node_index['arm-left'], node_index['arm-right']]
nodes.append({'name': 'doraemon-voxel', 'children': [node_index['root']]})

animations = []
for cname, clip in CLIPS.items():
    samplers, channels = [], []
    for target, (path, keys) in clip['tracks'].items():
        times = [k[0] for k in keys]; vals = [x for k in keys for x in k[1]]
        inp = add(times, 'f', 5126, 'SCALAR', len(times), None, ([min(times)], [max(times)]))
        out = add(vals, 'f', 5126, 'VEC4' if path == 'rotation' else 'VEC3', len(keys))
        samplers.append({'input': inp, 'output': out, 'interpolation': 'LINEAR'})
        channels.append({'sampler': len(samplers) - 1, 'target': {'node': node_index[target], 'path': path}})
    animations.append({'name': cname, 'samplers': samplers, 'channels': channels})

gltf = {
    'asset': {'version': '2.0', 'generator': 'build_doraemon_voxel.py'},
    'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes,
    'materials': [{'name': 'voxel', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': .85}}],
    'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}], 'animations': animations,
}
while len(buf) % 4: buf.append(0)
js = json.dumps(gltf, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
out = os.path.join(os.path.dirname(__file__), '..', 'models', 'doraemon-voxel.glb')
with open(out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
print('wrote', os.path.normpath(out), f'{os.path.getsize(out)/1024:.0f} KB',
      'voxels', sum(len(v) for v in PARTS.values()), 'clips', list(CLIPS))
