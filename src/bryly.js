/* Small mesh constructors shared by the coachwork and the road furniture. */
(() => {
  "use strict";
  const { add, sub, mul, cross, unit, Builder, tube, STRIDE } = Geo;
  function face(b, points, tint, normal) {
    const n = normal || unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    const i = b.vertices.length / STRIDE;
    points.forEach((p, j) => b.vertex(p, n, tint, [j === 1 || j === 2 ? 1 : 0, j >= 2 ? 1 : 0]));
    for (let j = 1; j < points.length - 1; j++) b.triangle(i, i + j, i + j + 1);
  }
  function box(b, p, size, c, matrix = null) {
    const [x, y, z] = size.map((v) => v * 0.5),
      v = [
        [-x, -y, -z],
        [x, -y, -z],
        [x, y, -z],
        [-x, y, -z],
        [-x, -y, z],
        [x, -y, z],
        [x, y, z],
        [-x, y, z],
      ].map((q) => (matrix ? Geo.point(matrix, add(q, p)) : add(q, p)));
    for (const side of [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 4, 7, 3],
      [1, 2, 6, 5],
      [0, 1, 5, 4],
      [3, 7, 6, 2],
    ])
      face(
        b,
        side.map((i) => v[i]),
        c,
      );
  }
  function pipe(b, pts, r, c, sides = 7, steps = Math.max(2, pts.length * 2 - 1)) {
    tube(
      b,
      pts.map((p, i) => [...p, typeof r === "number" ? r : r[i]]),
      { tint: c, steps, sides },
    );
  }
  function bound(m) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m.v.length; i += STRIDE)
      for (let k = 0; k < 3; k++) {
        const a = m.v[i + k];
        lo[k] = Math.min(lo[k], a);
        hi[k] = Math.max(hi[k], a);
      }
    const p = lo.map((v, i) => (v + hi[i]) * 0.5);
    return [...p, Math.hypot(...sub(hi, p))];
  }
  class PreviewBuilder extends Builder {
    surface(nu, nv, sample, options) {
      const reduce = (n, min) => (n < min ? n : Math.max(min, Math.round(n * 0.295)));
      super.surface(reduce(nu, 6), reduce(nv, 5), sample, options);
    }
  }
  function outward(mesh) {
    const v = mesh.v,
      indices = mesh.i;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * STRIDE,
        b = indices[i + 1] * STRIDE,
        c = indices[i + 2] * STRIDE;
      const x1 = v[b] - v[a],
        y1 = v[b + 1] - v[a + 1],
        z1 = v[b + 2] - v[a + 2],
        x2 = v[c] - v[a],
        y2 = v[c + 1] - v[a + 1],
        z2 = v[c + 2] - v[a + 2];
      const d =
        (y1 * z2 - z1 * y2) * (v[a + 3] + v[b + 3] + v[c + 3]) +
        (z1 * x2 - x1 * z2) * (v[a + 4] + v[b + 4] + v[c + 4]) +
        (x1 * y2 - y1 * x2) * (v[a + 5] + v[b + 5] + v[c + 5]);
      if (d < 0) {
        const j = indices[i + 1];
        indices[i + 1] = indices[i + 2];
        indices[i + 2] = j;
      }
    }
    mesh.cullBack = true;
    return mesh;
  }
  function builders(preview = false) {
    const bins = new Map();
    const Build = preview ? PreviewBuilder : Builder;
    return {
      get(id) {
        if (!bins.has(id)) bins.set(id, new Build(id));
        return bins.get(id);
      },
      finish() {
        return [...bins.values()].map((b) => (preview ? outward(b.build()) : b.build()));
      },
    };
  }
  globalThis.CoachMesh = { face, box, pipe, bound, builders, PreviewBuilder, outward };
})();
