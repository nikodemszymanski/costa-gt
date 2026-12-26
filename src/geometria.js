/* Original mesh construction and affine math. Coordinates are in metres, Y is up. */
(() => {
  "use strict";
  const PI = Math.PI,
    TAU = 2 * PI;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
  const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const color = (s) => {
    const n = parseInt(s.replace("#", ""), 16);
    return [n >>> 16, (n >>> 8) & 255, n & 255];
  };
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(x, y) {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y);
    let u = x - i,
      v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
  }
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const axes = (x, y, z, p) => [x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2]];
  function pose(p = [0, 0, 0], yaw = 0, pitch = 0, roll = 0, scale = [1, 1, 1]) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      a = Math.cos(pitch),
      b = Math.sin(pitch),
      i = Math.cos(roll),
      j = Math.sin(roll);
    return axes(
      mul([c * a, b, s * a], scale[0]),
      mul([-c * b * i - s * j, a * i, -s * b * i + c * j], scale[1]),
      mul([c * b * j - s * i, -a * j, s * b * j + c * i], scale[2]),
      p,
    );
  }
  function compose(a, b) {
    const m = new Array(12);
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        const r = row * 4;
        m[r + col] =
          a[r] * b[col] + a[r + 1] * b[col + 4] + a[r + 2] * b[col + 8] + (col === 3 ? a[r + 3] : 0);
      }
    return m;
  }
  const point = (m, p) => [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
  function spline(rows, t) {
    const q = clamp(t) * (rows.length - 1),
      i = Math.min(rows.length - 2, Math.floor(q)),
      f = q - i;
    const a = rows[Math.max(0, i - 1)],
      b = rows[i],
      c = rows[i + 1],
      d = rows[Math.min(rows.length - 1, i + 2)];
    return b.map(
      (v, k) =>
        0.5 *
        (2 * v +
          (-a[k] + c[k]) * f +
          (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f +
          (-a[k] + 3 * v - 3 * c[k] + d[k]) * f * f * f),
    );
  }
  // Interleaved vertex = position, normal, display-space albedo, two texture coordinates.
  const STRIDE = 11;
  class Builder {
    constructor(material = "plain") {
      this.material = material;
      this.vertices = [];
      this.indices = [];
    }
    vertex(p, n, c, uv) {
      const i = this.vertices.length / STRIDE;
      this.vertices.push(...p, ...n, ...c, ...uv);
      return i;
    }
    triangle(a, b, c) {
      this.indices.push(a, b, c);
    }
    surface(nu, nv, sample, { wrapV = false, reverse = false } = {}) {
      const start = this.vertices.length / STRIDE,
        rows = nv + 1,
        grid = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) grid.push(sample(i / nu, j / nv));
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const k = i * rows + j,
            v = grid[k];
          let n = v.n;
          if (!n) {
            const u = sub(grid[Math.min(nu, i + 1) * rows + j].p, grid[Math.max(0, i - 1) * rows + j].p);
            const left = wrapV && j === 0 ? nv - 1 : Math.max(0, j - 1),
              right = wrapV && j === nv ? 1 : Math.min(nv, j + 1);
            n = unit(cross(sub(grid[i * rows + right].p, grid[i * rows + left].p), u));
            if (reverse) n = mul(n, -1);
          }
          this.vertex(v.p, n, v.c, v.uv || [i / nu, j / nv]);
        }
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = start + i * rows + j,
            b = a + rows,
            c = b + 1,
            d = a + 1;
          if (reverse) this.indices.push(a, b, d, d, b, c);
          else this.indices.push(a, d, b, d, c, b);
        }
    }
    build() {
      return { v: new Float32Array(this.vertices), i: new Uint32Array(this.indices), mat: this.material };
    }
  }
  // Each section contains centre XYZ and radii along the two local transverse axes.
  function tube(b, sections, { steps = sections.length * 2, sides = 12, tint, uv = [1, 1], reference } = {}) {
    const start = sections[0],
      end = sections[sections.length - 1];
    const heading = unit(sub(end.slice(0, 3), start.slice(0, 3)));
    const ref = reference || (Math.abs(heading[1]) > 0.79 ? [1, 0, 0] : [0, 1, 0]);
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        s = spline(sections, t),
        dir = unit(sub(spline(sections, t + 0.001).slice(0, 3), spline(sections, t - 0.001).slice(0, 3)));
      const second = unit(cross(dir, ref)),
        first = unit(cross(second, dir));
      rings.push({ s, first, second });
    }
    b.surface(
      steps,
      sides,
      (t, v) => {
        const { s, first, second } = rings[Math.round(t * steps)],
          a = v * TAU,
          cy = Math.cos(a),
          sz = Math.sin(a);
        const p = add(
          s.slice(0, 3),
          add(mul(first, cy * Math.max(0.001, s[3])), mul(second, sz * Math.max(0.001, s[4] ?? s[3]))),
        );
        return { p, c: typeof tint === "function" ? tint(t, a, p) : tint, uv: [t * uv[0], v * uv[1]] };
      },
      { wrapV: true },
    );
  }
  function oval(b, center, radii, tint, nu = 14, nv = 20, rotation = identity, uv = [1, 1]) {
    b.surface(
      nu,
      nv,
      (u, v) => {
        const a = (u - 0.5) * Math.PI * 0.9995,
          o = v * TAU,
          ca = Math.cos(a);
        const n = [Math.sin(a), ca * Math.cos(o), ca * Math.sin(o)],
          pos = add(
            center,
            n.map((x, i) => x * radii[i]),
          );
        const normal = unit(n.map((x, i) => x / radii[i]));
        const rotatedN = [
          rotation[0] * normal[0] + rotation[1] * normal[1] + rotation[2] * normal[2],
          rotation[4] * normal[0] + rotation[5] * normal[1] + rotation[6] * normal[2],
          rotation[8] * normal[0] + rotation[9] * normal[1] + rotation[10] * normal[2],
        ];
        return {
          p: point(rotation, pos),
          n: rotatedN,
          c: typeof tint === "function" ? tint(u, o, n) : tint,
          uv: [u * uv[0], v * uv[1]],
        };
      },
      { wrapV: true },
    );
  }
  function transform(mesh, m, dest) {
    const src = mesh.v,
      target = dest || { v: new Float32Array(src.length), i: mesh.i, mat: mesh.mat },
      out = target.v;
    // Inverse transpose, including non-uniform scale.
    const nx = cross([m[1], m[5], m[9]], [m[2], m[6], m[10]]);
    const ny = cross([m[2], m[6], m[10]], [m[0], m[4], m[8]]);
    const nz = cross([m[0], m[4], m[8]], [m[1], m[5], m[9]]);
    const detSign = dot(nx, [m[0], m[4], m[8]]) < 0 ? -1 : 1;
    for (let k = 0; k < src.length; k += STRIDE) {
      const x = src[k],
        y = src[k + 1],
        z = src[k + 2],
        a = src[k + 3],
        b = src[k + 4],
        c = src[k + 5];
      out[k] = m[0] * x + m[1] * y + m[2] * z + m[3];
      out[k + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
      out[k + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
      const dx = nx[0] * a + ny[0] * b + nz[0] * c,
        dy = nx[1] * a + ny[1] * b + nz[1] * c,
        dz = nx[2] * a + ny[2] * b + nz[2] * c;
      const inv = detSign / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
      out[k + 3] = dx * inv;
      out[k + 4] = dy * inv;
      out[k + 5] = dz * inv;
      for (let j = 6; j < STRIDE; j++) out[k + j] = src[k + j];
    }
    return target;
  }
  const api = {
    PI,
    TAU,
    clamp,
    mix,
    smooth,
    add,
    sub,
    mul,
    dot,
    cross,
    unit,
    blend,
    color,
    random,
    hash,
    noise,
    identity,
    axes,
    pose,
    compose,
    point,
    spline,
    STRIDE,
    Builder,
    tube,
    oval,
    transform,
  };
  globalThis.Geo = api;
  if (typeof module !== "undefined") module.exports = api;
})();
