/* Orbit uses a continuous spherical frame, including both poles. Free flight uses the same basis. */
(() => {
  "use strict";
  const { PI, TAU, clamp, mix, smooth, add, sub, mul, unit, blend, cross } = Geo;
  const home = { azimuth: 0.856, elevation: 0.097, radius: 6.84, pan: [0.055, 0.027, 0] };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function basis(az, el) {
    const c = Math.cos(az),
      s = Math.sin(az),
      u = Math.cos(el),
      v = Math.sin(el);
    return { forward: [-c * u, -v, -s * u], up: [-c * v, u, -s * v], right: [s, 0, -c] };
  }
  function focus(st, pan) {
    const c = Math.cos(st.yaw),
      s = Math.sin(st.yaw),
      x = 0.07 + pan[0],
      z = pan[2];
    return [st.p[0] + c * x - s * z, st.p[1] + 0.672 + pan[1], st.p[2] + s * x + c * z];
  }
  // Supporting planes [nx,ny,nz,offset] in the same yaw frame as the orbit.
  // Separate fenders, cabin and mirrors leave space beside the windows.
  // The margin includes body roll and the corners of the near clipping plane.
  const clearance = 0.16,
    gap = 1e-5;
  function hull(minX, maxX, minY, maxY, width, bevels = []) {
    const faces = [
      [-1, 0, 0, -minX],
      [1, 0, 0, maxX],
      [0, -1, 0, -minY],
      [0, 1, 0, maxY],
      [0, 0, 1, width],
      ...bevels,
    ];
    return faces.flatMap(([x, y, z, offset]) => {
      const d = offset + clearance * Math.hypot(x, y, z);
      return z
        ? [
            [x, y, z, d],
            [x, y, -z, d],
          ]
        : [[x, y, z, d]];
    });
  }
  const shapes = [
    hull(-2.38, -0.65, -0.01, 1.28, 1.01, [
      [-1, 0, 1, 3.09],
      [-0.2, 1, 0, 1.43],
      [0, 1, 1, 1.91],
      [-1, -1, 0, 2.21],
    ]),
    hull(-0.65, 0.64, 0.105, 1.31, 0.95, [
      [0, 0.43, 1, 1.265],
      [0, -0.24, 1, 0.83],
      [0.26, 1, 0, 1.32],
    ]),
    hull(0.64, 2.43, -0.01, 0.97, 1.01, [
      [1, 0, 1, 3.14],
      [0.26, 1, 0, 1.32],
      [0, 1, 1, 1.82],
      [1, -1, 0, 2.21],
    ]),
    hull(0.35, 0.61, 0.8, 1, 1.16),
  ];
  // Clip a full line against each volume, not just its endpoint. The eye
  // stays in its current gap even if one wheel event spans the whole car.
  function carSpan(planes, p, dir) {
    let enter = -Infinity,
      exit = Infinity;
    for (const plane of planes) {
      const room = plane[3] - Geo.dot(plane, p),
        speed = Geo.dot(plane, dir);
      if (Math.abs(speed) < 1e-10) {
        if (room < 0) return null;
      } else {
        const t = room / speed;
        if (speed > 0) exit = Math.min(exit, t);
        else enter = Math.max(enter, t);
        if (enter >= exit) return null;
      }
    }
    return { enter, exit };
  }
  function limitTravel(origin, dir, current, wanted) {
    const spans = [];
    for (const shape of shapes) {
      const hit = carSpan(shape, origin, dir);
      if (hit) spans.push(hit);
    }
    spans.sort((a, b) => a.enter - b.enter);
    let minimum = -Infinity;
    for (const { enter, exit } of spans) {
      if (Math.max(current, minimum) < enter) return clamp(wanted, minimum, enter - gap);
      minimum = Math.max(minimum, exit + gap);
    }
    return Math.max(wanted, minimum);
  }
  function worldTravel(st, eye, dir, travel) {
    const c = Math.cos(st.yaw),
      s = Math.sin(st.yaw);
    const local = ([x, y, z]) => [c * x + s * z, y, -s * x + c * z];
    return limitTravel(local(sub(eye, st.p)), local(dir), 0, travel);
  }
  class Rig {
    constructor(initial = home) {
      this.home = initial;
      this.mode = "orbit";
      this.azimuth = initial.azimuth;
      this.elevation = initial.elevation;
      this.radius = initial.radius;
      this.pan = (initial.pan || [0, 0, 0]).slice();
      this.eye = [0, 0, 0];
      this.transition = null;
    }
    orbitRadius(requested = this.radius) {
      const target = add([0.07, 0.672, 0], this.pan);
      const out = mul(basis(this.azimuth, this.elevation).forward, -1);
      return limitTravel(target, out, this.radius, requested);
    }
    moveFree(st, move) {
      const length = Math.hypot(...move);
      if (!length) return;
      const start = this.view(st).eye,
        dir = mul(move, 1 / length);
      const travel = worldTravel(st, start, dir, length);
      this.eye = add(start, mul(dir, travel));
    }
    view(st) {
      let az = this.azimuth + (this.mode === "orbit" ? st.yaw : 0),
        el = this.elevation,
        axes = basis(az, el);
      let eye =
        this.mode === "orbit"
          ? sub(focus(st, this.pan), mul(axes.forward, this.orbitRadius()))
          : this.eye.slice();
      if (this.transition) {
        const tr = this.transition,
          f = smooth(0, 0.48, tr.age);
        eye = blend(tr.eye, eye, f);
        az = tr.az + wrap(az - tr.az) * f;
        el = tr.el + wrap(el - tr.el) * f;
        axes = basis(az, el);
      }
      if (this.transition || this.mode === "free") {
        // A reset or a moving car can reach a stationary, untracked camera.
        const back = mul(axes.forward, -1);
        eye = add(eye, mul(back, worldTravel(st, eye, back, 0)));
      }
      return { eye, az, el, ...axes };
    }
    take(view, st) {
      // Preserve the shot's optical axis on the first frame of manual orbit.
      const centre = focus(st, [0, 0, 0]);
      const distance = Geo.dot(sub(centre, view.eye), view.forward);
      this.radius = clamp(distance, 0.42, 150);
      const delta = sub(add(view.eye, mul(view.forward, this.radius)), centre);
      const c = Math.cos(st.yaw),
        s = Math.sin(st.yaw);
      this.pan = [c * delta[0] + s * delta[2], delta[1], -s * delta[0] + c * delta[2]];
      this.azimuth = view.az - st.yaw;
      this.elevation = view.el;
      this.mode = "orbit";
      this.transition = null;
    }
    modeTo(next, st) {
      if (next === this.mode) return;
      const old = this.view(st);
      this.transition = null;
      if (next === "free") {
        this.eye = old.eye;
        this.azimuth = old.az;
        this.elevation = old.el;
        this.mode = "free";
        return;
      }
      this.mode = "orbit";
      this.pan = [0, 0, 0];
      const delta = sub(old.eye, focus(st, this.pan)),
        dist = Math.hypot(...delta);
      this.radius = clamp(dist, 0.42, 150);
      this.azimuth = Math.atan2(delta[2], delta[0]) - st.yaw;
      this.elevation = Math.asin(clamp(delta[1] / (dist || 1), -1, 1));
      this.transition = { eye: old.eye, az: old.az, el: old.el, age: 0 };
    }
    reset(st) {
      const old = this.view(st);
      this.mode = "orbit";
      this.azimuth = this.home.azimuth;
      this.elevation = this.home.elevation;
      this.radius = this.home.radius;
      this.pan = (this.home.pan || [0, 0, 0]).slice();
      this.transition = { eye: old.eye, az: old.az, el: old.el, age: 0 };
    }
    rotate(dx, dy) {
      this.transition = null;
      this.azimuth = wrap(this.azimuth + dx);
      this.elevation = wrap(this.elevation + dy);
    }
    look(dx, dy, width, lens) {
      const k = this.mode === "free" ? 0.0022 * lens / 0.495 : Math.min(0.012, 4.7 / Math.max(1, width));
      // Optical pitch increases down, orbit height up. Keep the horizon
      // upright even for a single large mouse event at a pole.
      const edge = PI / 2 - 0.006;
      const pitch = this.elevation + dy * k * (this.mode === "free" ? 1 : -1);
      this.rotate(dx * k, clamp(pitch, -edge, edge) - this.elevation);
    }
    zoom(delta, st) {
      this.transition = null;
      if (this.mode === "orbit") {
        const wanted = clamp(this.orbitRadius() * Math.exp(clamp(delta, -2, 2)), 0.42, 150);
        this.radius = this.orbitRadius(wanted);
      } else this.moveFree(st, mul(this.view(st).forward, -delta * 6));
    }
    panView(dx, dy, st) {
      const v = this.view(st);
      this.transition = null;
      const move = add(mul(v.right, dx), mul(v.up, dy));
      if (this.mode === "free") {
        this.moveFree(st, move);
        return;
      }
      const c = Math.cos(st.yaw),
        s = Math.sin(st.yaw);
      this.pan = add(this.pan, [c * move[0] + s * move[2], move[1], -s * move[0] + c * move[2]]);
    }
    update(dt, input, st) {
      if (this.transition) {
        this.transition.age += dt;
        if (this.transition.age >= 0.48) this.transition = null;
      }
      if (this.mode === "orbit") {
        if (input.side || input.lift) this.rotate(-input.side * dt * 1.45, input.lift * dt * 1.15);
        if (input.ahead) this.zoom(-input.ahead * dt * 1.2, st);
      } else {
        const v = this.view(st),
          motion = add(add(mul(v.forward, input.ahead), mul(v.right, input.side)), [0, input.lift, 0]);
        if (input.ahead || input.side || input.lift)
          this.moveFree(st, mul(unit(motion), dt * (input.fast ? 32 : 5)));
      }
    }
  }
  const cuts = [0, 91, 146, 222, 304, 383, 456].map((frame) => frame / 24);
  const duration = cuts[cuts.length - 1];
  function look(eye, target, lens, aperture, shot) {
    const f = unit(sub(target, eye));
    const az = Math.atan2(-f[2], -f[0]),
      el = Math.asin(clamp(-f[1], -1, 1));
    return { eye, az, el, ...basis(az, el), lens, focus: Math.hypot(...sub(eye, target)), aperture, shot };
  }
  // All cuts use the same car clock. The optical axis, lens and focus are shot-specific.
  function film(st, t) {
    const phase = t >= 0 ? t % duration : ((t % duration) + duration) % duration;
    const shot = cuts.findIndex((end) => end > phase) - 1;
    const u = (phase - cuts[shot]) / (cuts[shot + 1] - cuts[shot]);
    const g = smooth(0, 1, u),
      road = Geo.pose(st.p, st.yaw, st.pitch, st.bank);
    const local = (x, y, z) => Geo.point(road, [x, y, z]);
    // A soft tracking rig receives only a fraction of sprung-body motion.
    // The roadside tripod and the interactive orbit remain independent.
    const drift = 0.003 * Math.sin(5.3 * t) + 0.29 * st.ride.camera;
    switch (shot) {
      case 0:
        return look(
          local(5.7 - 1.11 * u, 1.072 - 0.27 * u + drift, 4.87 + 0.34 * u),
          local(0.25 - 0.11 * u, 0.701, 0),
          0.469 - 0.056 * u,
          19,
          shot,
        );
      case 1:
        return look(
          local(2.27 - 1.02 * u, 0.464 + 0.099 * u + drift, 3.34),
          local(1.38 - 0.29 * u, 0.47, 0.86),
          0.486,
          14,
          shot,
        );
      case 2:
        return look(
          local(0.68 - 1.33 * u, 1.08 + drift, 0.0 + 6.46),
          local(0.37 + 0.2 * u, 0.75, 0),
          0.543 + 0.09 * u,
          14,
          shot,
        );
      case 3: {
        const park = CoastTrack.state(10.994);
        const tripod = Geo.point(Geo.pose(park.p, park.yaw), [0, 1.067, 6.32]);
        return look(
          tripod,
          local(0.1, 0.676, 0),
          0.29 + 0.195 * Math.exp(-(((u - 0.51) / 0.28) ** 2)),
          18,
          shot,
        );
      }
      case 4:
        return look(
          local(-5.41 + 0.84 * u, 0.75 + 0.43 * g + drift, 3.87 + 0.6 * u),
          local(-0.33, 0.68, 0),
          0.5 - 0.052 * u,
          15,
          shot,
        );
      default:
        return look(
          local(-7.65 - 12.18 * u, 2.1 + 3.75 * g + drift, 3.62 + 5.33 * u),
          local(1.18 + 5.39 * u, 0.77 + 0.38 * u, 0),
          0.452 + 0.008 * u,
          8,
          shot,
        );
    }
  }
  globalThis.DriveCamera = { Rig, basis, focus, film, home, cuts, duration };
})();
