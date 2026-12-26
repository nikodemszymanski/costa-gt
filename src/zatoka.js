/* Causeway, city and suspension span are built together in world space.
   No height fields, textures or meshes are read from disk. */
(() => {
  "use strict";
  const {
    PI,
    TAU,
    random,
    noise,
    mix,
    smooth,
    blend,
    add,
    sub,
    unit,
    mul,
    color: C,
    pose,
    Builder,
    oval,
  } = Geo;
  const { box, face, pipe, bound } = CoachMesh;
  const T = CoastTrack;
  const rLampCount = 49,
    lampStep = T.length / rLampCount;
  function lampAt(index) {
    if(T.id)return [0,-500,0];
    const p = T.atMeter(index * lampStep, -3.04);
    return add(p, [0, 6.86, 0]);
  }
  function create() {
    const rng = random(0xd0cace),
      range = (a, b) => mix(a, b, rng());
    const sections = new Map(),
      output = [];
    function bucket(material, p, step = 54) {
      const k = [material, Math.floor(p[0] / step), Math.floor(p[2] / step), step].join("|");
      if (!sections.has(k)) sections.set(k, new Builder(material));
      return sections.get(k);
    }
    function finish(b) {
      const m = b.build();
      if (!m.i.length) return;
      m.bounds = bound(m);
      m.ground = ["road", "deck"].includes(m.mat);
      m.cast = !m.ground && !["lights", "litWindows", "reflector", "sea"].includes(m.mat);
      m.kind = m.mat === "road" ? "road" : "scene";
      output.push(m);
    }
    const concrete = C("878682"),
      steel = C("677174"),
      pole = C("495154"),
      ivory = C("cbbfa6"),
      brown = C("5e5a56");
    const {runoff}=T;
    const L = T.length,
      segments = 100;
    const surface = (s, d, dy = 0) => add(T.atMeter(s, d), [0, dy, 0]);
    const axes = (s, d) => {
      const p = surface(s, d),
        q = surface(s + 0.12, d);
      return pose(p, Math.atan2(q[2] - p[2], q[0] - p[0]));
    };
    // Short openings in the verge at marked wildlife crossings.
    const opening=(s,r)=>Rally.crossings.some(e=>Math.abs(Rally.delta(s-Rally.start,e.s))<r);
    const dashPeriod = L / Math.round(L / 8.4);
    function roadSkin(s, d) {
      const p = surface(s, d);
      p[1] += T.relief(s, d);
      let n = unit([
        T.terrain(p[0] - 0.4, p[2]) - T.terrain(p[0] + 0.4, p[2]),
        0.8,
        T.terrain(p[0], p[2] - 0.4) - T.terrain(p[0], p[2] + 0.4) + d * 0.0016,
      ]);
      if(T.hump(s-Rally.start,d)>0){
        const along=Geo.sub(surface(s+.18,d),surface(s-.18,d));
        const across=Geo.sub(surface(s,d+.18),surface(s,d-.18));
        n=unit(Geo.cross(across,along));
      }
      return { p, n, c: C("404348"), uv: [s, d] };
    }
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * L,
        b = ((i + 1) / segments) * L,
        mid = (a + b) * 0.5,
        p = surface(mid, 0);
      const road = bucket("road", p),
        deck = bucket("deck", p),
        rail = bucket("rail", p),
        cement = bucket("cement", p);
      // A single continuous surface. Stripes and repairs use longitudinal road coordinates in the shader.
      // Resolve the joint shoulders with extra rows, without tessellating the
      // whole causeway at centimetre spacing. Keep identical shared end rows.
      const rows = Array.from({ length: 41 }, (_, j) => mix(a, b, j / 40));
      for (let k = Math.floor(a / T.slab); k <= Math.floor(b / T.slab); k++) {
        const joint = (k + 0.5) * T.slab;
        for (const delta of [-0.29, -0.21, -0.12, -0.045, 0.045, 0.12, 0.21, 0.29]) {
          const s = joint + delta;
          if (s > a && s < b && rows.every(r => Math.abs(r - s) > 0.004)) rows.push(s);
        }
      }
      rows.sort((a, b) => a - b);
      const last = rows.length - 1;
      road.surface(last, 16, (u, v) => roadSkin(rows[Math.round(u * last)], (2*v-1)*(5.4+runoff)));
      for (const sign of [-1, 1]) {
        const span = (dest, profile, color) => {
          dest.surface(
            12,
            profile.length - 1,
            (u, v) => {
              const [width, h] = profile[Math.round(v * (profile.length - 1))];
              const off=width?width+runoff:0;
              return { p: surface(mix(a, b, u), sign * off, h), c: color, uv: T.id===1||T.id===2?[off,0]:[mix(a,b,u),v] };
            },
            { reverse: sign > 0 },
          );
        };
        if(T.id===4){
          Lume.verge({a,b,mid,p,sign,span,axes,rail,cement,deck,bucket});
          continue;
        }
        if(T.id){
          const tint=C(["","765639","956445","8c8985"][T.id]);
          span(T.id===3?cement:bucket("soil",p),[[5.23,-.045],[5.89,-.08],[6.5,-.24],[7.1,-.56]],tint);
          if (T.id===3 && !opening(mid,(b-a)*.5+1.8)) {
            span(rail,[[5.38,.30],[5.24,.39],[5.33,.52],[5.23,.59],[5.29,.68],[5.41,.68]],C("949899"));
            const bank=bucket("soil",p);
            bank.surface(16,6,(u,v)=>{
              const s=mix(a,b,u),g=noise(s*.093+14,sign*22),f=noise(s*.38,sign+v);
              const off=7.74+v*(1.73+.83*g);
              const crest=Math.sin(Math.PI*v)**.83*(.33+.63*g+.21*f);
              const taper=smooth(0,.15,u)*smooth(0,.15,1-u);
              return {p:surface(s,sign*off,-.23+crest*taper-.29*v),c:C("dde8ed"),uv:[off,0]};
            },{reverse:sign>0});
          }
          for(let j=0;j<4;j++){
            const s=mix(a,b,(j+.41)/4), base=axes(s,sign*(5.52+runoff));
            if((T.id!==3 && j%2)||opening(s,1.85)||(T.id===3&&opening(mid,(b-a)*.5+1.8)))continue;
            box(rail,[0,.32,0],[.124,1.07,.14],T.id===1?C("6d4d36"):ivory,base);
            box(bucket("reflector",p),[0,.708,0],[.134,.18,.15],sign>0?C("ff651b"):ivory,base);
            if(T.id===3&&j===1){
              box(rail,[0,1.12,sign*.134],[.065,1.73,.065],C("f05418"),base);
              box(rail,[0,1.701,sign*.134],[.072,.207,.072],ivory,base);
            }
          }
          continue;
        }
        span(
          deck,
          [
            [5.22, 0.002],
            [5.29, 0.116],
            [5.83, 0.116],
            [5.84, -0.35],
            [5.57, -0.56],
            [5.57, -1.03],
            [0.0, -1.04],
          ],
          concrete,
        );
        // Rolled W section with folded edge returns, post bolts and reflectors.
        span(
          rail,
          [
            [5.372, 0.382],
            [5.24, 0.408],
            [5.225, 0.476],
            [5.327, 0.555],
            [5.228, 0.624],
            [5.23, 0.685],
            [5.374, 0.714],
          ],
          C("7c878b"),
        );
        span(
          rail,
          [
            [5.375, 0.714],
            [5.392, 0.681],
            [5.394, 0.409],
            [5.372, 0.382],
          ],
          C("434b50"),
        );
        for (let j = 0; j < 4; j++) {
          const s = mix(a, b, (j + 0.23) / 4),
            base = axes(s, (5.453+runoff) * sign);
          box(rail, [0, 0.36, 0], [0.129, 0.714, 0.103], steel, base);
          box(rail, [0, 0.162, 0], [0.214, 0.078, 0.202], pole, base);
          if (j % 2 === 0) {
            const hi = bucket("reflector", p);
            box(rail, [0, 0.76, 0], [0.073, 0.143, 0.092], pole, base);
            box(hi, [0, 0.77, 0], [0.081, 0.059, 0.096], sign < 0 ? C("ff893a") : C("f6ead2"), base);
          }
        }
        if (i % 2 === 0) {
          const base = axes(mid, sign * (3.23+.5*runoff));
          box(cement, [0, -3.62, 0], [1.83, 6.82, 1.56], C("545654"), base);
          box(cement, [0, -1.12, -sign * 0.62], [2.51, 0.94, 5.12+runoff], C("6b6b66"), base);
          box(cement, [0, -5.58, 0], [2.69, 0.99, 2.52], brown, base);
        }
      }
    }
    if(T.id===4){
      Lume.create(T,bucket);
    }else if(T.id){
      RaceLandscape.create(T,bucket);
    }else{
    for (let s = 0; s < L; s += dashPeriod * 0.5) {
      const base = axes(s, 0),
        b = bucket("reflector", T.atMeter(s));
      for (const q of [-1, 1]) box(b, [0, 0.011, q * 0.157], [0.115, 0.018, 0.072], C("f9a956"), base);
    }
    // Sodium lamps are in exactly the same positions as the lighting calculation.
    for (let i = 0; i < rLampCount; i++) {
      const s = i * lampStep,
        p = surface(s, -5.644-runoff),
        tip = lampAt(i);
      const b = bucket("rail", p),
        lamp = bucket("lights", p);
      const rise = (dy, inward) => surface(s, -5.644-runoff + inward, dy);
      pipe(
        b,
        [
          p,
          rise(4.6, 0),
          rise(5.83, 0.03),
          rise(6.41, 0.21),
          rise(6.79, 0.65+runoff*.31),
          rise(6.96, 1.51+runoff*.70),
          add(tip, [0, 0.14, 0]),
        ],
        [0.102, 0.069, 0.061, 0.055, 0.05, 0.044, 0.042],
        pole,
        9,
        24,
      );
      pipe(b, [p, rise(0.34, 0), rise(0.68, 0)], [0.18, 0.15, 0.11], C("606565"), 10, 5);
      const matrix = axes(s, -3.04);
      box(b, [0, 6.996, 0], [0.33, 0.16, 0.81], C("343e42"), matrix);
      box(lamp, [0, 6.892, 0], [0.29, 0.058, 0.7], C("ffb062"), matrix);
    }
    const seaWall = C("6a6761");
    // Tectonic shelves and the revetment beneath both sides of the waterfront.
    for (const z of [-255, 261]) {
      for (let x = -520; x <= 520; x += 32) {
        const p = [x, 0.13, z];
        box(bucket("cement", p, 100), p, [32.08, 1.52, 84], seaWall);
      }
    }
    for (const sign of [-1, 1]) {
      const x = sign * 433;
      for (let z = -209; z <= 225; z += 29) {
        const p = [x, 0.16, z],
          b = bucket("cement", p, 88);
        box(b, p, [134, 1.8, 29.03], C("3b4145"));
        box(b, [sign * 367, 0.82, z], [4.3, 0.58, 29.16], C("5b5c5b"));
        const post = [sign * 367, 3.83, z];
        pipe(b, [[sign * 367, 0.88, z], post], 0.096, pole, 5, 2);
        oval(bucket("lights", p, 88), post, [0.22, 0.16, 0.22], C("ffa86a"), 6, 9);
      }
    }
    function crossing() {
      const z = (x) => -182 + 0.094 * x,
        deckY = (x) => 10.35 + 6.6 * Math.exp(-(((x + 134) / 205) ** 2));
      const bridge = C("576468"),
        storm = C("37444a"),
        copper = C("916350");
      const x0 = -327,
        gap = 236;
      const towers = [x0, x0 + gap, x0 + 2 * gap, x0 + 3 * gap];
      for (let j = 0; j < towers.length; j++) {
        const x = towers[j],
          h = deckY(x) + 42.4;
        const b = bucket("steelwork", [x, h, z(x)], 112),
          light = bucket("lights", [x, h, z(x)], 112);
        for (const q of [-1, 1]) {
          const dz = z(x) + q * 8.15;
          const rows = [
            [-1, 3.8, 3.12],
            [3, 3.7, 3.01],
            [h - 4, 2.28, 1.81],
            [h, 2.02, 1.72],
          ];
          for (let k = 1; k < rows.length; k++) {
            const corners = ([y, w, d]) => [
              [x - w, y, dz - d],
              [x + w, y, dz - d],
              [x + w, y, dz + d],
              [x - w, y, dz + d],
            ];
            const a = corners(rows[k - 1]),
              c = corners(rows[k]);
            for (let u = 0; u < 4; u++) face(b, [a[u], c[u], c[(u + 1) % 4], a[(u + 1) % 4]], bridge);
          }
          box(b, [x, 1.46, dz], [10, 3.52, 8.52], seaWall);
          for (let k = 0; k < 4; k++) box(b, [x, h - 1.6 - k * 0.28, dz], [4.5, 0.15, 3.9], storm);
          box(b, [x, h + 0.36, dz], [4.6, 0.7, 3.87], copper);
          oval(light, [x, h + 0.96, dz], [0.29, 0.32, 0.29], C("ff341c"), 6, 9);
        }
        for (const off of [1.73, 14, 32, 41]) {
          box(b, [x, h - off, z(x)], [3.3, 1.52, 16.3], bridge);
          box(b, [x, h - off - 0.87, z(x)], [3.5, 0.31, 16.6], storm);
        }
        for (const q of [-1, 1])
          for (const dy of [3, 15.2]) {
            pipe(
              b,
              [
                [x, h - dy, z(x) - q * 6.6],
                [x, h - dy - 5.8, z(x) + q * 6.6],
              ],
              [0.44, 0.44],
              bridge,
              5,
              2,
            );
          }
        if (j === towers.length - 1) continue;
        for (const q of [-1, 1]) {
          const cable = (t) => {
            const px = x + gap * t;
            return [px, deckY(px) + 42.4 - 139 * t * (1 - t), z(px) + q * 8.15];
          };
          pipe(
            b,
            Array.from({ length: 43 }, (_, k) => cable(k / 42)),
            0.347,
            storm,
            7,
            44,
          );
          for (let k = 1; k < 41; k++) {
            const a = cable(k / 41),
              c = [a[0], deckY(a[0]), a[2]];
            pipe(b, [a, c], 0.064, storm, 4, 2);
            if (k % 2 === 1) oval(light, add(a, [0, 0.24, 0]), [0.158, 0.158, 0.158], C("ffc48c"), 4, 6);
          }
        }
      }
      for (let x = -522; x < 531; x += 9) {
        const p = [x, deckY(x), z(x)],
          b = bucket("steelwork", p, 99),
          light = bucket("lights", p, 99);
        const base = pose(p, Math.atan(0.094), Math.atan((deckY(x + 4) - deckY(x - 4)) / 8));
        box(b, [0, -0.8, 0], [9.18, 1.59, 16.42], C("475258"), base);
        for (const q of [-1, 1]) {
          box(b, [0, 0.23, q * 8.0], [9.19, 0.47, 0.21], bridge, base);
          box(b, [0, -1.7, q * 7.6], [9.2, 0.18, 0.54], storm, base);
          const baseZ = q * 7.44;
          if (x % 18 === 0) {
            const post = Geo.point(base, [0, 3.5, baseZ]);
            pipe(b, [Geo.point(base, [0, 0, baseZ]), post], 0.083, storm, 4, 2);
            oval(light, post, [0.163, 0.118, 0.181], q === 1 ? C("ffc378") : ivory, 4, 6);
          }
        }
        if ((x < -330 || x > 382) && x % 36 === 0) box(b, [0, -8.6, 0], [2.6, 16.5, 11.3], seaWall, base);
      }
    }
    crossing();
    // Irregular overlapping mountain ridges. Each silhouette is an independent solid landform.
    for (const side of [-1, 1]) {
      for (let layer = 0; layer < 3; layer++) {
        const depth = side < 0 ? 304 + layer * 90 : 262 + layer * 111;
        const ridge = (x, t) => {
          const a = noise((x + 87 * layer) * 0.008, 19 + side * 2 + layer),
            b = noise(x * 0.034, layer * 5.7 + 6),
            rock = noise(x * 0.104, t * 6 + 31);
          const h = 8 + layer * 14 + (21 + layer * 16) * (a + 0.29 * b + 0.064 * rock);
          const z = depth + (t - 0.5) * 122 + (noise(x * 0.012, layer * 9 + side) * 39 - 9);
          const contour = Math.max(0, Math.sin(t * PI)) ** 1.5;
          return [x, -1.25 + h * contour + contour * 5 * (noise(x * 0.039, t * 12) - 0.4), side * z];
        };
        for (let j = -9; j < 9; j++) {
          const b = new Builder("mountain");
          b.surface(
            28,
            15,
            (u, v) => {
              const p = ridge((j + u) * 77, v);
              return { p, c: blend(C("182736"), C("394048"), noise(p[0] * 0.046, p[2] * 0.034)) };
            },
            { reverse: side < 0 },
          );
          finish(b);
        }
      }
    }
    BayCity.create(T,bucket);
    // Harbour walls, shoreline beacons and reflections on the sea are deliberately below the road.
    for (const z of [-219, 213]) {
      for (let x = -486; x < 486; x += 22) {
        const p = [x, 0.18, z],
          b = bucket("cement", p, 90),
          light = bucket("lights", p, 90);
        box(b, p, [22.1, 1.73, 14], C("444a50"));
        pipe(b, [p, add(p, [0, 4.4, 0])], 0.081, pole, 5, 2);
        oval(light, add(p, [0, 4.4, 0]), [0.18, 0.16, 0.18], rng() < 0.66 ? C("ffbf76") : C("a9ddff"), 5, 6);
      }
    }
    // A compact breakwater with a working light and a keeper's gallery.
    function beacon(x, z, height) {
      const center = [x, 0, z],
        b = bucket("cement", center),
        metal = bucket("steelwork", center),
        light = bucket("lights", center);
      const at = (a, t, r) => [x + r * Math.cos(a), t, z + r * Math.sin(a)];
      for (let j = 0; j < 43; j++) {
        const r = range(0.8, 2.7),
          d = range(0, 11);
        oval(
          b,
          at(j * 2.39, range(-0.36, 0.74) - 0.05 * d, d),
          [r * 1.36, r * 0.82, r],
          blend(C("302e32"), C("666462"), rng()),
          4,
          7,
        );
      }
      for (let i = 0; i < 6; i++)
        b.surface(1, 26, (u, v) => {
          const t = (i + u) / 6,
            r = 2.14 - 0.96 * t;
          return {
            p: at(v * TAU, 1 + height * t, r),
            n: unit([Math.cos(v * TAU), 0.065, Math.sin(v * TAU)]),
            c: i === 3 || i === 5 ? C("803932") : ivory,
          };
        });
      const y = height + 1;
      for (const [dy, r] of [
        [0, 1.72],
        [0.87, 1.7],
        [1.91, 1.22],
      ]) {
        pipe(
          metal,
          Array.from({ length: 37 }, (_, j) => at((TAU * j) / 36, y + dy, r)),
          dy === 0 ? 0.12 : 0.044,
          pole,
          6,
          36,
        );
      }
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        pipe(metal, [at(a, y, 1.7), at(a, y + 0.89, 1.7)], 0.039, pole, 5, 2);
        pipe(metal, [at(a, y, 1), at(a, y + 2, 1)], 0.057, pole, 5, 2);
      }
      oval(light, [x, y + 1.12, z], [0.64, 0.52, 0.64], C("ffdfaa"), 10, 18);
      pipe(
        metal,
        [
          [x, y + 1.96, z],
          [x, y + 2.86, z],
          [x, y + 3.26, z],
        ],
        [1.36, 0.13, 0.054],
        C("383838"),
        17,
        6,
      );
    }
    beacon(-210, -83, 10.8);
    beacon(223, 50, 12.6);
    // The short piers and mooring piles sit in front of the city, with distinct navigation lights.
    for (const bank of [-1, 1]) {
      const x = bank * 366;
      for (let i = 0; i < 23; i++) {
        const z = -143 + 14 * i;
        if (i % 3 !== 1 || (z>36 && z<155)) continue;
        const b = bucket("cement", [x, 0, z]),
          light = bucket("lights", [x, 0, z]);
        const l = range(23, 55);
        box(b, [x - bank * l * 0.5, 1.16, z], [l, 0.45, 4.0], C("443c39"));
        for (let k = 0; k < l; k += 6)
          for (const d of [-1, 1]) {
            const base = [x - bank * k, 0, z + d * 1.63];
            pipe(b, [base, add(base, [0, 1.96, 0])], 0.26, brown, 7, 2);
            if (k % 12 === 0) oval(light, add(base, [0, 2.13, 0]), [0.086, 0.16, 0.085], C("ff934e"), 4, 6);
          }
      }
    }
    function yacht(x, z, a, size) {
      const hv = pose([x, 0.11, z], a, 0, 0, [size, size, size]),
        b = bucket("boat", [x, 0, z], 82);
      const pm = (x, y, z) => Geo.point(hv, [x, y, z]);
      const hull = C("888c8a"),
        spar = C("363b42"),
        teak = C("73634f");
      const at = (u, v) => {
        const w = 0.99 * Math.pow(Math.sin(PI * (u * 0.9 + 0.086)), 0.75);
        return pm((u - 0.5) * 8.6, 0.59 + 0.38 * u - 0.93 * Math.sin(v * PI), w * Math.cos(PI * v));
      };
      b.surface(16, 12, (u, v) => ({ p: at(u, v), c: hull }));
      b.surface(16, 1, (u, v) => ({ p: blend(at(u, 0.0), at(u, 1), v), c: teak }));
      box(b, [0.2, 0.89, 0], [2.99, 0.53, 1.21], hull, hv);
      box(b, [0.11, 1.1, 0], [2.59, 0.23, 1.25], C("2d4047"), hv);
      const mast = pm(0.58, 10.9, 0.0);
      pipe(b, [pm(0.58, 0.8, 0), mast], [0.068 * size, 0.036 * size], spar, 5, 3);
      pipe(b, [pm(-3.33, 2.24, 0), pm(0.6, 2.24, 0)], 0.06 * size, spar, 5, 2);
      pipe(b, [pm(-3.31, 2.38, 0), pm(0.59, 2.38, 0)], [0.142 * size, 0.119 * size], C("3d4852"), 7, 3);
      for (const q of [-1, 1]) {
        pipe(b, [pm(q * 3.89, 0.96, 0), mast], 0.012 * size, spar, 4, 2);
        pipe(b, [pm(0, 0.82, q * 0.89), pm(0.54, 7.17, 0.0)], 0.016 * size, spar, 4, 2);
      }
      oval(bucket("lights", [x, 0, z], 82), mast, [0.047, 0.063, 0.047], C("ffdfb4"), 5, 7);
    }
    for (const [x, z, a, size] of [
      [-176, -58, 0.32, 0.88],
      [-112, -82, 1.2, 0.97],
      [-54, -94, 0.3, 1.6],
      [77, -96, -0.3, 1.15],
      [108, -67, 0.46, 0.88],
      [133, -99, 0.57, 1.2],
      [183, -95, 0.27, 1.11],
      [219, -89, -0.75, 0.93],
      [231, -103, 0.54, 1.2],
      [119, 65, -0.45, 1.1],
      [46, 89, 0.63, 1.1],
      [-97, 57, 1.86, 0.94],
    ])
      yacht(x, z, a, size);
    }
    // Track furniture follows the same arc coordinates as timing and the road markings.
    const black=C("111723"), lime=C("caff22"), white=C("ecefe9"), orange=C("ff4925");
    const letters={C:[31,16,16,16,16,16,31],O:[14,17,17,17,17,17,14],S:[31,16,16,31,1,1,31],
      T:[31,4,4,4,4,4,4],A:[14,17,17,31,17,17,17],G:[15,16,16,23,17,17,15],
      P:[30,17,17,30,16,16,16],L:[16,16,16,16,16,16,31],I:[31,4,4,4,4,4,31]};
    for(let gate=0;gate<3;gate++) {
      const s=Rally.start+gate*L/3, p=surface(s,0), base=axes(s,0);
      const frame=bucket("plain",p), signs=bucket("reflector",p);
      const text=gate===0?"COSTA GT":"SPLIT", shade=gate===0?lime:C("54ddff");
      box(frame,[0,5.63,0],[.51,1.25,11.52+2*runoff],black,base);
      box(signs,[-.265,5.035,0],[.025,.041,11.53+2*runoff],shade,base);
      for(let i=0;i<text.length;i++) (letters[text[i]]||[]).forEach((bits,y)=>{
        for(let x=0;x<5;x++) if(bits & (16>>x))
          box(signs,[-.269,5.64+(.105*(3-y)),(6*i+x-3*text.length+1)*.129-.015*y],
            [.023,.106,.127],i<5?white:shade,base);
      });
      for(const side of [-1,1]) {
        box(frame,[0,2.83,side*(5.52+runoff)],[.512,5.66,.434],black,base);
        box(signs,[-.26,2.8,side*(5.52+runoff)],[.028,4.28,.106],shade,base);
        for (let i=0;i<6+Math.floor(runoff/.28);i++) for(let j=0;j<4;j++)
          if ((i+j)%2===0) box(signs,[-.27,5.32+.208*j,(3.88+i*.224)*side],[.036,.214,.223],shade,base);
      }
    }
    for(let s=0;s<L;s+=13) {
      const k=Rally.bend(s);
      if(Math.abs(k)<.0083) continue;
      const sign=Math.sign(k), d=-(5.39+runoff)*sign, v=s+Rally.start, base=axes(v,d);
      const p=surface(v,d), b=bucket("plain",p), lamps=bucket("reflector",p);
      const q=pose(p,Math.atan2(base[8],base[0])-.43*sign);
      box(b,[0,1.05,0],[.065,1.18,.071],black,base);
      box(b,[0,1.29,0],[.064,.79,1.11],black,q);
      for(const i of [-1,1]) for(const j of [-1,1]) {
        const z=i*.238*sign;
        face(lamps, [[z-.215*sign,0],[z+.009*sign,.321*j],[z+.20*sign,.321*j],[z-.028*sign,0]]
          .map(([y,h])=>Geo.point(q,[-.041,1.29+h,-y])), T.id===4?C("ffb62f"):Math.abs(k)>.014?orange:lime);
      }
    }
    for (const b of sections.values()) finish(b);
    return output;
  }
  globalThis.Bay = { create, lampAt, lampStep };
})();
