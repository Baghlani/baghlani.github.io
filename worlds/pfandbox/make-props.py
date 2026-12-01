# Builds the Pfandbox deposit props as Draco GLBs. Run headless:
#   Blender --background --factory-startup --python make-props.py -- <out_dir> [preview.png]
# Conventions (unchanged from the models they replace): metres, +Y up in glTF, base at y = 0,
# centred on X/Z, roughly the same bounding boxes, so existing placements keep working.
import bpy, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
PREVIEW = argv[1] if len(argv) > 1 else None
TAU = math.tau


def srgb(h):
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)


# name: (colour, metallic, roughness, double sided)
MATS = {
    'Plastic': ('#bfe4ee', 0.0, 0.08, False),
    'Cap': ('#16a34a', 0.0, 0.34, False),
    'Label': ('#22b85a', 0.0, 0.42, False),
    'LabelArt': ('#f6fbf7', 0.0, 0.42, False),
    'Mark': ('#0f6b35', 0.0, 0.42, False),
    'CanPaint': ('#ee5b3d', 0.55, 0.28, False),
    'CanArt': ('#fbf7ef', 0.25, 0.3, False),
    'CanMark': ('#9c2f1d', 0.3, 0.34, False),
    'Aluminium': ('#d9dfe4', 1.0, 0.27, False),
    'AluDark': ('#7d868e', 1.0, 0.38, False),
    'SackPlastic': ('#22c55e', 0.0, 0.3, True),
    'SackTie': ('#0f6b35', 0.0, 0.45, False),
    'SackTag': ('#f8fbf8', 0.0, 0.6, True),
    'SackBar': ('#16251c', 0.0, 0.6, True),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    colour, metal, rough, double = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(colour)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    m.use_backface_culling = not double
    return m


class Mesh:
    """Vertex / face soup with one material per face. Coordinates are Blender's (Z up)."""

    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def vert(self, p):
        self.v.append(tuple(p))
        return len(self.v) - 1

    def face(self, idx, mat):
        self.f.append(list(idx))
        self.m.append(mat)

    def lathe(self, rings, segs, mat_of, fn=None):
        """rings: list of (radius, height) or callables theta -> (radius, height), bottom to top.
        A ring of radius 0 is a pole. mat_of(i) names the material between ring i and i + 1."""
        rows = []
        for ring in rings:
            get = ring if callable(ring) else (lambda t, ring=ring: ring)
            if get(0.0)[0] == 0:
                z = get(0.0)[1]
                if fn:
                    z = fn(0.0, 0, 0, z)[1]
                rows.append([self.vert((0, 0, z))])
                continue
            row = []
            for j in range(segs):
                t = TAU * j / segs
                r, z = get(t)
                if fn:
                    r, z = fn(t, j, r, z)
                row.append(self.vert((r * math.cos(t), r * math.sin(t), z)))
            rows.append(row)
        for i in range(len(rows) - 1):
            a, b = rows[i], rows[i + 1]
            for j in range(segs):
                k = (j + 1) % segs
                if len(a) == 1:
                    self.face((a[0], b[k], b[j]), mat_of(i))
                elif len(b) == 1:
                    self.face((a[j], a[k], b[0]), mat_of(i))
                else:
                    self.face((a[j], a[k], b[k], b[j]), mat_of(i))

    def patch(self, outline_in, outline_out, place, mat, closed=False):
        """A flat ribbon between two equally long 2D outlines, mapped to 3D by place(u, v)."""
        a = [self.vert(place(*p)) for p in outline_in]
        b = [self.vert(place(*p)) for p in outline_out]
        n = len(a)
        for i in range(n if closed else n - 1):
            k = (i + 1) % n
            self.face((a[i], b[i], b[k], a[k]), mat)

    def build(self, name, sharp=38):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        names = list(dict.fromkeys(self.m))
        for n in names:
            me.materials.append(material(n))
        for poly, m in zip(me.polygons, self.m):
            poly.material_index = names.index(m)
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sharp))
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def deposit_mark(m, radius, z0, size, disc_mat, arrow_mat, theta0, deform=None):
    """A round badge with three chasing arrows, wrapped onto a cylinder of the given radius."""
    def wrap(lift):
        def place(u, v):
            t = theta0 + u / radius
            r, z = radius + lift, z0 + v
            if deform:
                r, z = deform(t, r, z)
            return (r * math.cos(t), r * math.sin(t), z)
        return place

    n = 24
    rim = [(math.cos(TAU * i / n) * size, math.sin(TAU * i / n) * size) for i in range(n)]
    mid = [(u * 0.5, v * 0.5) for u, v in rim]
    m.patch(mid, rim, wrap(0.00035), disc_mat, closed=True)
    hub = [(u * 0.001, v * 0.001) for u, v in rim]
    m.patch(hub, mid, wrap(0.00035), disc_mat, closed=True)
    r0, r1 = size * 0.42, size * 0.66
    pt = lambda a, r: (math.cos(a) * r, math.sin(a) * r)
    for k in range(3):
        a0 = TAU * k / 3 + 0.5
        a1 = a0 + TAU / 3 - 0.75
        steps = [a0 + (a1 - a0) * i / 5 for i in range(6)]
        m.patch([pt(a, r0) for a in steps], [pt(a, r1) for a in steps], wrap(0.0007), arrow_mat)
        place = wrap(0.0007)
        head = [pt(a1, r0 - size * 0.16), pt(a1 + 0.5, (r0 + r1) / 2), pt(a1, r1 + size * 0.16)]
        i0, i1, i2 = [m.vert(place(*p)) for p in head]
        m.face((i0, i2, i1), arrow_mat)


# ---------------------------------------------------------------- PET bottle, 0.25 m tall
def bottle():
    m = Mesh()
    SEG = 32
    # Petaloid base: five soft feet.
    foot = lambda amp, r, z: (lambda t: (r, z + amp * (0.5 - 0.5 * math.cos(5 * t))))
    body = [
        (0, 0.011), foot(0.004, 0.016, 0.005), foot(0.008, 0.029, 0.0), foot(0.004, 0.0372, 0.006),
        (0.0408, 0.017), (0.042, 0.029), (0.042, 0.040), (0.0392, 0.0445), (0.042, 0.049),
        (0.042, 0.056), (0.0392, 0.0605), (0.042, 0.065), (0.042, 0.074), (0.0405, 0.079),
        (0.0405, 0.150), (0.042, 0.156), (0.042, 0.166), (0.0412, 0.175), (0.0385, 0.186),
        (0.033, 0.197), (0.0255, 0.207), (0.0182, 0.214), (0.0144, 0.219), (0.0138, 0.2215),
        (0.0186, 0.2228), (0.0186, 0.2252), (0.0135, 0.2265), (0.0135, 0.229),
    ]
    m.lathe(body, SEG, lambda i: 'Plastic')
    # Screw cap with a knurled skirt.
    knurl = lambda t, j, r, z: (r * (1.0 if j % 2 else 0.935), z)
    m.lathe([(0.0138, 0.2275), (0.0172, 0.2285), (0.0172, 0.2465)], 40, lambda i: 'Cap', knurl)
    m.lathe([(0.0172, 0.2465), (0.0152, 0.2502), (0, 0.2508)], 40, lambda i: 'Cap', lambda t, j, r, z: (r * (1.0 if j % 2 or z > 0.249 else 0.935), z))
    # Label with a wave across it.
    R = 0.0419
    wave = lambda z, amp: (lambda t: (R, z + amp * math.sin(2 * t + 0.6)))
    label = [(0.0404, 0.0835), (R, 0.0845), wave(0.093, 0.004), wave(0.101, 0.005), (R, 0.1455), (0.0404, 0.1465)]
    m.lathe(label, SEG, lambda i: 'LabelArt' if i == 2 else 'Label')
    for t0 in (-math.pi / 2, math.pi / 2):
        deposit_mark(m, R + 0.0002, 0.124, 0.0165, 'LabelArt', 'Mark', t0)
    return m.build('pfandbox-bottle', 42)


# ---------------------------------------------------------------- aluminium can, 0.15 m tall
R_CAN = 0.042


def can_shell(m, segs, body_heights, deform=None):
    fn = None
    if deform:
        fn = lambda t, j, r, z: deform(t, r, z)
    wave = lambda base, amp: (lambda t: (R_CAN, base + amp * math.sin(2 * t)))
    rings, mats = [], []

    def add(ring, mat):
        rings.append(ring)
        mats.append(mat)

    for p in [(0, 0.010), (0.019, 0.0085), (0.0285, 0.0028), (0.0312, 0.0), (0.0345, 0.0008), (0.0392, 0.0065)]:
        add(p, 'Aluminium')
    add((R_CAN, 0.0125), 'CanPaint')
    for z in body_heights[0]:
        add((R_CAN, z), 'CanPaint')
    add(wave(0.042, 0.010), 'CanArt')
    add(wave(0.056, 0.010), 'CanPaint')
    add(wave(0.0615, 0.010), 'CanArt')
    add(wave(0.065, 0.010), 'CanPaint')
    for z in body_heights[1]:
        add((R_CAN, z), 'CanPaint')
    add((R_CAN, 0.1285), 'CanPaint')
    for p in [(0.0405, 0.1338), (0.0368, 0.1418), (0.0362, 0.1442), (0.0371, 0.1466), (0.0368, 0.149),
              (0.035, 0.1502), (0.0336, 0.1488), (0.0326, 0.1432), (0.0312, 0.1420), (0.029, 0.1428), (0, 0.1436)]:
        add(p, 'Aluminium')
    # mats[i] names the band that starts at ring i; the first body band starts at the chamfer.
    mats[5] = 'Aluminium'
    m.lathe(rings, segs, lambda i: mats[i], fn)


def can_tab(m, deform=None):
    def put(x, y, z):
        if deform:
            t = math.atan2(y, x)
            r, z = deform(t, math.hypot(x, y), z)
            x, y = r * math.cos(t), r * math.sin(t)
        return (x, y, z)

    def oval(cx, rx, ry, n=20):
        return [(cx + math.cos(TAU * i / n) * rx, math.sin(TAU * i / n) * ry) for i in range(n)]

    # Pull ring: an oval with a finger hole, raised a little above the lid, with side walls.
    outer, hole = oval(0.006, 0.0165, 0.0108), oval(0.0115, 0.0072, 0.0062)
    top, base = 0.1468, 0.1438
    m.patch(outer, hole, lambda x, y: put(x, y, top), 'Aluminium', closed=True)
    for loop, flip in ((outer, False), (hole, True)):
        lo = [m.vert(put(x, y, base)) for x, y in loop]
        hi = [m.vert(put(x, y, top)) for x, y in loop]
        for i in range(len(loop)):
            k = (i + 1) % len(loop)
            q = (lo[i], lo[k], hi[k], hi[i])
            m.face(q[::-1] if flip else q, 'Aluminium')
    # Rivet and the scored mouth in front of the ring.
    for cx, rx, ry, z, mat in ((-0.0035, 0.0032, 0.0032, 0.1476, 'AluDark'), (-0.0185, 0.0085, 0.0105, 0.1442, 'AluDark')):
        ring = oval(cx, rx, ry, 16)
        m.patch([(cx + (x - cx) * 0.01, y * 0.01) for x, y in ring], ring, lambda x, y, z=z: put(x, y, z), mat, closed=True)


def can():
    m = Mesh()
    can_shell(m, 36, ([0.022], [0.10, 0.12]))
    can_tab(m)
    for t0 in (-math.pi / 2, math.pi / 2):
        deposit_mark(m, R_CAN + 0.0001, 0.101, 0.019, 'CanArt', 'CanMark', t0)
    return m.build('pfandbox-can', 40)


def can_crushed():
    m = Mesh()

    def deform(t, r, z):
        h = min(1.0, max(0.0, z / 0.15))
        mid = math.sin(math.pi * min(1.0, max(0.0, (h - 0.08) / 0.78)))
        # Two soft collapse folds that wander around the can, a pinched side and a leaning top.
        fold = math.sin(h * math.pi * 4.4 + 0.9 * math.sin(2 * t + 1.0))
        dent = max(0.0, math.cos(t + 1.1)) ** 3
        r2 = r * (1 + mid * (0.11 * fold + 0.05 * math.sin(3 * t + h * 8) + 0.11 - 0.44 * dent))
        z2 = z * 0.6 - 0.020 * max(0.0, math.cos(t + 1.1)) * h + 0.006 * h * math.sin(2 * t) - 0.005 * mid * fold
        return r2, max(0.0, z2)

    can_shell(m, 36, ([0.022, 0.032], [0.078, 0.091, 0.105, 0.118]), deform)
    can_tab(m, deform)
    return m.build('pfandbox-can-crushed', 48)


# ---------------------------------------------------------------- tied collection sack, 0.8 m tall
def sack():
    m = Mesh()
    SEG = 36
    # (radius, height, fold depth, lumpiness)
    prof = [
        (0.0, 0.004, 0, 0), (0.17, 0.0, 0, 0.0), (0.27, 0.018, 0.0, 0.02), (0.325, 0.07, 0.005, 0.045),
        (0.352, 0.15, 0.01, 0.055), (0.356, 0.24, 0.015, 0.055), (0.338, 0.33, 0.025, 0.05),
        (0.302, 0.41, 0.04, 0.04), (0.245, 0.485, 0.07, 0.028), (0.178, 0.545, 0.11, 0.012),
        (0.112, 0.592, 0.16, 0.0), (0.070, 0.622, 0.15, 0), (0.058, 0.645, 0.08, 0), (0.062, 0.668, 0.09, 0),
        (0.088, 0.705, 0.15, 0), (0.112, 0.738, 0.19, 0), (0.120, 0.762, 0.22, 0),
    ]

    def ring(r, z, fold, lump):
        if r == 0:
            return (0, z)

        def get(t):
            pleat = math.sin(9 * t + z * 5.0) * 0.75 + math.sin(4 * t + 1.3) * 0.25
            bumps = math.sin(3 * t + z * 11) * 0.6 + math.sin(5 * t - z * 17 + 2) * 0.4
            rr = r * (1 + fold * pleat) + lump * bumps * 0.62
            # The open mouth above the knot flops into two ears.
            ear = max(0.0, (z - 0.66) / 0.10)
            zz = z + ear * (0.024 * math.cos(2 * t) + 0.008 * math.sin(5 * t))
            return (rr * (1 + 0.16 * ear * math.cos(2 * t)), zz)
        return get

    m.lathe([ring(*p) for p in prof], SEG, lambda i: 'SackPlastic')
    # Tie around the neck.
    tie = [(0.066, 0.628), (0.084, 0.634), (0.088, 0.648), (0.080, 0.660), (0.062, 0.664)]
    m.lathe(tie, 24, lambda i: 'SackTie')

    # A tag with a barcode, hanging from the tie toward the front.
    yaw = math.radians(-60)
    c, s = math.cos(yaw), math.sin(yaw)
    top, bottom = Vector((0.098, 0, 0.640)), Vector((0.262, 0, 0.490))
    down = (bottom - top)

    def tag(u, v, lift=0.0):
        p = top + down * v
        p = Vector((p.x + lift * 0.68, u, p.z + lift * 0.74))
        return (p.x * c - p.y * s, p.x * s + p.y * c, p.z)

    def quad(u0, u1, v0, v1, lift, mat):
        ids = [m.vert(tag(u, v, lift)) for u, v in ((u0, v0), (u0, v1), (u1, v1), (u1, v0))]
        m.face(ids, mat)

    quad(-0.010, 0.010, 0.0, 0.30, 0.004, 'SackTie')
    quad(-0.062, 0.062, 0.28, 1.0, 0.006, 'SackTag')
    x = -0.044
    for w in (0.008, 0.004, 0.012, 0.004, 0.008, 0.004, 0.010):
        quad(x, x + w, 0.48, 0.80, 0.009, 'SackBar')
        x += w + 0.0065
    return m.build('pfandbox-sack', 55)


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


os.makedirs(OUT, exist_ok=True)
BUILD = [('pfandbox-bottle', bottle), ('pfandbox-can', can), ('pfandbox-can-crushed', can_crushed), ('pfandbox-sack', sack)]
for name, make in BUILD:
    clear()
    ob = make()
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False,
        export_texcoords=False, export_normals=True,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
    )
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    dims = ob.dimensions
    print('PROP %s tris=%d bytes=%d size=%.3f x %.3f x %.3f' % (name, tris, os.path.getsize(path), dims.x, dims.z, dims.y))

if PREVIEW:
    clear()
    objs = [make() for _, make in BUILD]
    xs = [-0.24, -0.11, 0.015, 0.20]
    for ob, x in zip(objs, xs):
        ob.location = (x, 0, 0)
    objs[3].scale = (0.32, 0.32, 0.32)
    scene = bpy.context.scene
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    cam.ortho_scale = 0.66
    co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    co.location = (0.0, -1.0, 0.62)
    co.rotation_euler = (math.radians(63), 0, 0)
    scene.camera = co
    for loc, energy, size in (((-0.8, -0.8, 0.9), 14, 0.6), ((0.9, -0.3, 0.4), 7, 0.4), ((0.2, 0.8, 0.8), 9, 0.4)):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size = energy, size
        o = bpy.data.objects.new('l', l)
        scene.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = Vector(loc).to_track_quat('Z', 'Y').to_euler()
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.6, 0.66, 0.6, 1)
    bg.inputs[1].default_value = 0.8
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.render.resolution_x, scene.render.resolution_y = 1200, 620
    scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
