/* An original two-seat fastback. Dimensions in metres, nose along +X, Z across the car. */
(() => {
  "use strict";
  const {
    PI,
    TAU,
    color: C,
    clamp,
    smooth,
    mix,
    blend,
    add,
    sub,
    mul,
    unit,
    cross,
    pose,
    point,
    compose,
    Builder,
    oval,
  } = Geo;
  const { box, pipe, face, builders, bound } = CoachMesh;
  const { RADIUS, TRACK, AXLES, cg } = CoastTrack;
  const nose = 2.328,
    tail = -2.285;
  const lacquer = C("a31219"),
    rocker = C("700911"),
    black = C("101518"),
    chrome = C("b9c1c3");
  const rubber = C("202427"),
    graphite = C("292c2e"),
    leather = C("4c3227");
  const path = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  // Stations define half breadth, centre deck height and front / rear fender crowns.
  const stations = [
    [-2.285, 0.892, 0.805, 0.805],
    [-2.223, 0.934, 0.84, 0.836],
    [-2.087, 0.964, 0.834, 0.869],
    [-1.8, 0.99, 0.833, 0.909],
    [-1.4, 1.002, 0.861, 0.922],
    [-1.16, 0.975, 0.864, 0.898],
    [-0.79, 0.925, 0.853, 0.847],
    [-0.34, 0.903, 0.838, 0.817],
    [0.13, 0.899, 0.833, 0.81],
    [0.6, 0.918, 0.829, 0.824],
    [0.97, 0.949, 0.818, 0.864],
    [1.34, 0.972, 0.798, 0.902],
    [1.71, 0.965, 0.768, 0.866],
    [1.97, 0.945, 0.722, 0.796],
    [2.17, 0.927, 0.691, 0.747],
    [2.28, 0.899, 0.664, 0.704],
    [2.328, 0.858, 0.635, 0.666],
  ];
  const cabin = [
    [-1.796, 0.838, 0.755],
    [-1.647, 0.887, 0.746],
    [-1.28, 1.041, 0.707],
    [-0.898, 1.209, 0.674],
    [-0.66, 1.263, 0.65],
    [-0.34, 1.285, 0.634],
    [0.004, 1.27, 0.638],
    [0.17, 1.234, 0.644],
    [0.32, 1.153, 0.671],
    [0.612, 0.972, 0.726],
    [0.831, 0.843, 0.771],
    [0.926, 0.814, 0.777],
  ];
  function interpolate(table, x, k) {
    let j = 0;
    while (j < table.length - 2 && x > table[j + 1][0]) j++;
    const a = table[Math.max(0, j - 1)],
      b = table[j],
      c = table[j + 1],
      d = table[Math.min(table.length - 1, j + 2)];
    const dx = c[0] - b[0],
      t = clamp((x - b[0]) / dx),
      l = 1 - t;
    const start = ((c[k] - a[k]) * dx) / (c[0] - a[0]),
      end = ((d[k] - b[k]) * dx) / (d[0] - b[0]);
    return b[k] * l * l * (1 + 2 * t) + c[k] * t * t * (3 - 2 * t) + l * t * (l * start - t * end);
  }
  const station = (x, k) => interpolate(stations, x, k);
  function roundEnd(x, q) {
    return x - Math.sign(x) * (0.135 + 0.029 * (x < 0)) * smooth(1.81, 2.4, Math.abs(x)) * Math.abs(q) ** 3.8;
  }
  function bonnet(x, q) {
    const a = Math.abs(q),
      w = station(x, 1),
      h = station(x, 2),
      f = station(x, 3);
    const scoop = smooth(0.82, 1.18, x) * (1 - smooth(1.97, 2.28, x));
    const ridge =
      0.031 * scoop * (1 - smooth(0.26, 0.41, a)) - 0.018 * scoop * Math.exp(-(((a - 0.615) / 0.112) ** 2));
    if (a > 0.9) {
      // A circular roll in section meets the side skin almost vertically.
      const bend = 1.44,
        angle = (a - 0.9) * 10 * bend;
      const y = f + 0.0019 - (0.0579 * (1 - Math.cos(angle))) / (1 - Math.cos(bend));
      const z = w * (0.9 + (0.084 * Math.sin(angle)) / Math.sin(bend));
      return [roundEnd(x, q), y + ridge, Math.sign(q) * z];
    }
    const belt = mix(h, f, smooth(0.49, 0.9, a)) + 0.01 * (1 - a * a);
    return [roundEnd(x, q), belt + ridge, w * q];
  }

  const archRadius = 0.389,
    foot = 0.021,
    band = 0.042;
  const sillY = (x) => 0.177 + 0.031 * smooth(1.84, 2.32, Math.abs(x));
  // The wheel opening trims the sheet. It must not compress the whole door
  // profile into the narrow strip between the tyre and the crown.
  function sideSection(x, s) {
    const [xx, h, w] = bonnet(x, 1);
    const floor = sillY(x),
      height = h - floor;
    const axle = x < 0 ? AXLES[0] : AXLES[1];
    const end = smooth(1.82, 2.24, Math.abs(x));
    const at = (t) => {
      const y = h - height * t;
      const down = Math.max(0, (RADIUS - y) / (RADIUS - floor));
      const rise = Math.max(0, y - RADIUS);
      const gap = Math.max(0, Math.hypot(x - axle, rise) - archRadius - foot * down * down);
      const door = (1 - end) * smooth(0.015, 0.24, gap);
      const crown = 0.033 * Math.sin(PI * t) - 0.047 * t ** 3;
      const flute =
        -0.027 * Math.exp(-(((t - 0.52) / 0.23) ** 2)) -
        0.01 * smooth(0.185, 0.27, t) +
        0.009 * smooth(0.61, 0.85, t);
      const shoulder = (axle > 0 ? 0.98 : 0.993) + (0.008 * rise) / archRadius - 0.054 * down ** 2;
      const flare = Math.exp(-((gap / 0.134) ** 2)) * (1 - Math.exp(-(((h - y) / 0.07) ** 2)));
      const lip = 0.0048 * (1 - smooth(0.009, 0.036, gap));
      const z = mix(w + crown + door * flute, shoulder, flare) + lip;
      return [xx - 0.015 * t * Math.sign(x) * end, y, s * z];
    };
    return { at, level: (y) => (h - y) / height };
  }
  const sidePanel = (x, t, s) => sideSection(x, s).at(t);

  // Evaluate normals on the uncut surface, including along the shared edges
  // of the radial and longitudinal grids. This keeps reflected lines continuous.
  function panelColumn(x, s) {
    const section = sideSection(x, s);
    const left = sideSection(x - 0.001, s),
      right = sideSection(x + 0.001, s);
    return {
      level: section.level,
      vertex(t) {
        const du = sub(right.at(t), left.at(t));
        const dv = sub(section.at(t + 0.001), section.at(t - 0.001));
        return { p: section.at(t), n: mul(unit(cross(dv, du)), s), c: lacquer };
      },
    };
  }
  const arcSteps = 92,
    legSteps = 12,
    wellSteps = arcSteps + 2 * legSteps;
  function opening(axle, index, offset) {
    const step = index - legSteps;
    const theta = PI * (clamp(step / arcSteps) - 0.5);
    const leg = Math.max(-step, step - arcSteps, 0) / legSteps;
    const r = archRadius + offset;
    const x = axle + (r + foot * leg * leg) * Math.sin(theta);
    return [x, RADIUS + r * Math.cos(theta) - (RADIUS - sillY(x)) * leg];
  }
  function wheelArch(paint, trim, axle, s) {
    const bandRows = 10;
    const edge = (i, off) => {
      const [x, y] = opening(axle, i, off);
      const section = sideSection(x, s);
      return section.at(section.level(y));
    };
    paint.surface(
      wellSteps,
      bandRows,
      (u, v) => {
        const [x, y] = opening(axle, Math.round(u * wellSteps), band * v);
        const col = panelColumn(x, s);
        return col.vertex(col.level(y));
      },
      { reverse: s > 0 },
    );
    // Turn the cut edge back into the arch, then attach the recessed black liner.
    const roll = (i, t) => {
      const a = (t * PI) / 2;
      return add(edge(i, -0.005 * Math.sin(a)), [0, 0, -s * 0.005 * (1 - Math.cos(a))]);
    };
    sweep(paint, wellSteps, 5, (u, v) => roll(Math.round(u * wellSteps), v), lacquer, s < 0);
    const inside = (i, z) => {
      const [x, y] = opening(axle, i, -0.005);
      return [x, y, s * z];
    };
    sweep(
      paint,
      wellSteps,
      1,
      (u, v) => {
        const p = roll(Math.round(u * wellSteps), 1);
        return add(p, [0, 0, -s * 0.014 * v]);
      },
      rocker,
      s < 0,
    );
    sweep(
      trim,
      wellSteps,
      3,
      (u, v) => {
        const i = Math.round(u * wellSteps);
        return blend(add(roll(i, 1), [0, 0, -s * 0.014]), inside(i, 0.621), v);
      },
      C("161819"),
      s < 0,
    );
    for (let i = 0; i < wellSteps; i++) {
      face(trim, [[axle, RADIUS, s * 0.621], inside(i, 0.621), inside(i + 1, 0.621)], black, [0, 0, s]);
    }
    return path(wellSteps, (u) => opening(axle, Math.round(u * wellSteps), band));
  }

  const sideRows = 36;
  function panelStrip(paint, points, s) {
    const columns = points.map(([x, y]) => {
      const col = panelColumn(x, s);
      return { col, bottom: col.level(y) };
    });

    paint.surface(
      points.length - 1,
      sideRows,
      (u, v) => {
        const { col, bottom } = columns[Math.round(u * (points.length - 1))];
        return col.vertex(v * bottom);
      },
      { reverse: s < 0 },
    );
  }

  // Cut four tapered vents into the metal. The front and rear walls of each
  // opening share the surrounding panel's boundary, even at grazing angles.
  const ventStart = 0.679;
  function louvers(paint, trim, steel, end, s) {
    const top = 7,
      bottom = 16,
      width = 0.019;
    const shift = (row) => 0.013 - 0.026 * clamp((row - top) / (bottom - top));
    const edge = (x, row) => (x === ventStart || x === end ? x : x + shift(row));
    function sheet(a, b, from, to) {
      const steps = Math.max(2, Math.ceil((b - a) / 0.005));
      paint.surface(
        steps,
        to - from,
        (u, v) => {
          const row = mix(from, to, v);
          const x = mix(edge(a, row), edge(b, row), u);
          return panelColumn(x, s).vertex(row / sideRows);
        },
        { reverse: s < 0 },
      );
    }
    let previous = ventStart;
    for (let k = 0; k < 4; k++) {
      const left = 0.711 + k * 0.033,
        right = left + width;
      sheet(previous, left, 0, sideRows);
      sheet(left, right, 0, top);
      sheet(left, right, bottom, sideRows);
      previous = right;
      const slot = (u, v, inset = 0, depth = 0) => {
        const row = mix(top + inset * 55, bottom - inset * 55, v);
        const x = mix(left + inset, right - inset, u) + shift(row);
        return add(sidePanel(x, row / sideRows, s), [0, 0, -s * depth]);
      };
      const wall = (fn, steps, tint) => {
        sweep(paint, steps, 2, (u, v) => fn(u, 0.0018 * v, 0.0026 * v * v), lacquer);
        sweep(steel, steps, 1, (u, v) => fn(u, 0.0018 + v * 0.001, 0.0026 + v * 0.005), tint);
        sweep(trim, steps, 1, (u, v) => fn(u, 0.0028, 0.0076 + 0.009 * v), black);
      };
      for (const b of [0, 1]) {
        wall((v, d, z) => slot(b, v, d, z), bottom - top, b ? C("60594e") : C("24272b"));
        wall((u, d, z) => slot(u, b, d, z), 4, graphite);
      }
      sweep(trim, 4, bottom - top, (u, v) => slot(u, v, 0.0028, 0.0166), C("090b0e"));
    }
    sheet(previous, end, 0, sideRows);
  }
  function sideSkin(paint, trim, steel, s) {
    const back = wheelArch(paint, trim, AXLES[0], s),
      front = wheelArch(paint, trim, AXLES[1], s);
    const span = (a, b, underside = true) => {
      const n = Math.ceil((b - a) / 0.01);
      const pts = path(n, (t) => {
        const x = mix(a, b, t);
        return [x, sillY(x)];
      });
      if (underside)
        sweep(
          trim,
          n,
          1,
          (u, v) => {
            const x = mix(a, b, u),
              p = sidePanel(x, 1, s);
            return blend(p, [p[0], 0.161, s * 0.619], v);
          },
          graphite,
          s < 0,
        );
      return pts;
    };
    const aft = span(tail, back[0][0]);
    const door = span(back.at(-1)[0], ventStart, false);
    const fore = span(front.at(-1)[0], nose);
    panelStrip(paint, [...aft.slice(0, -1), ...back, ...door.slice(1)], s);
    panelStrip(paint, [...front, ...fore.slice(1)], s);
    louvers(paint, trim, steel, front[0][0], s);
  }
  function sillMoulding(paint, alloy, trim, s) {
    // Drop the sill below the door, then roll both ends back into the arch feet.
    const lo = AXLES[0] + archRadius + foot,
      hi = AXLES[1] - archRadius - foot;
    const steps = 128;
    const pathAt = path(steps, (u) => {
      const x = mix(lo, hi, u),
        edge = Math.min(x - lo, hi - x);
      const sec = sideSection(x, s);
      return { base: sec.at(1), ease: smooth(0, 0.098, edge), sec, edge };
    });
    const section = (u) => pathAt[Math.round(u * steps)];
    const skirt = (mesh, profile, tint) => {
      sweep(
        mesh,
        steps,
        profile.length - 1,
        (u, v) => {
          const { base, ease } = section(u);
          const [drop, out] = profile[Math.round(v * (profile.length - 1))];
          return add(base, [0, -drop * ease, s * out * ease]);
        },
        tint,
        s < 0,
      );
    };
    skirt(
      paint,
      [
        [0, 0],
        [0.008, -0.004],
        [0.019, -0.009],
        [0.025, -0.014],
        [0.027, -0.02],
      ],
      rocker,
    );
    skirt(
      trim,
      [
        [0.027, -0.02],
        [0.029, -0.017],
        [0.038, -0.019],
        [0.041, -0.027],
        [0.041, -0.09],
      ],
      graphite,
    );
    sweep(
      trim,
      steps,
      1,
      (u, v) => {
        const { base, ease } = section(u);
        return blend(add(base, [0, -0.041 * ease, -s * 0.09 * ease]), [base[0], 0.161, s * 0.619], v);
      },
      black,
      s < 0,
    );
    // The chrome ribbon follows the actual sheet rather than a separate tube.
    sweep(
      alloy,
      steps,
      8,
      (u, v) => {
        const { base, edge, sec } = section(u);
        const a = PI * v,
          taper = smooth(0.018, 0.09, edge);
        const h = base[1] + 0.026 + 0.0068 * taper * Math.cos(a);
        return add(sec.at(sec.level(h)), [0, 0, s * (0.006 * taper * Math.sin(a) - 0.0007)]);
      },
      chrome,
      s < 0,
    );
  }
  function doorGap(trim, s) {
    const points = [];
    const base = 0.245,
      radius = 0.101,
      corner = base + radius;
    const wall = (rear, u) => {
      const x = rear ? -0.828 - 0.054 * u * u : 0.642 + 0.027 * u * u;
      const sec = sideSection(x, s);
      return sec.at((1 - u) * sec.level(corner));
    };
    const append = (n, fn) => points.push(...path(n, fn).slice(points.length ? 1 : 0));
    const atHeight = (x, y) => {
      const sec = sideSection(x, s);
      return sec.at(sec.level(y));
    };
    const round = (x, angle) => atHeight(x + radius * Math.cos(angle), corner + radius * Math.sin(angle));
    append(14, (u) => bonnet(-0.882, s * mix(sillWidth, 1, u)));
    append(52, (u) => wall(true, 1 - u));
    append(20, (u) => round(-0.828 + radius, PI + (u * PI) / 2));
    append(125, (u) => atHeight(mix(-0.828 + radius, 0.642 - radius, u), base));
    append(20, (u) => round(0.642 - radius, (PI * (u - 1)) / 2));
    append(52, (u) => wall(false, u));
    append(14, (u) => bonnet(0.669, s * mix(1, sillWidth, u)));
    pipe(trim, points, 0.00255, C("130f10"), 7, points.length - 1);
  }
  // A single closed joint with radiused corners, sampled on the deck itself.
  function lidJoint(trim, back, front, w0, w1) {
    const r = 0.038,
      points = [];
    const width = (x) => mix(w0, w1, (x - back) / (front - back));
    const append = (n, fn) => {
      for (let i = points.length ? 1 : 0; i <= n; i++) {
        const [x, q] = fn(i / n);
        points.push(add(bonnet(x, q), [0, 0.0009, 0]));
      }
    };
    for (const s of [-1, 1]) {
      const a = s < 0 ? back : front,
        b = s < 0 ? front : back;
      const start = a - s * r,
        end = b + s * r;
      append(76, (u) => {
        const x = mix(start, end, u);
        return [x, s * width(x)];
      });
      append(12, (u) => {
        const angle = (u * PI) / 2,
          x = end - s * r * Math.sin(angle);
        return [x, s * (width(x) - r * (1 - Math.cos(angle)))];
      });
      append(86, (u) => [b, s * (1 - 2 * u) * (width(b) - r)]);
      append(12, (u) => {
        const angle = (u * PI) / 2,
          x = end - s * r * Math.cos(angle);
        return [x, -s * (width(x) - r * (1 - Math.sin(angle)))];
      });
    }
    pipe(trim, points, 0.0027, C("160f0e"), 8, points.length - 1);
  }
  const rearGlass = -1.643,
    frontGlass = 0.797;
  const screenEdge = (x) => (x - rearGlass < frontGlass - x ? rearGlass : frontGlass);
  const cornerLength = (edge) => (edge === rearGlass ? 0.168 : 0.112);
  const pillarRise = (x) => smooth(0, 0.15, Math.abs(x - screenEdge(x)));
  function crown(x, q) {
    const y = interpolate(cabin, x, 1),
      w = interpolate(cabin, x, 2);
    const tuck = 0.023 * smooth(-1.72, -0.7, x) * (1 - smooth(0.16, 0.88, x));
    return [x, y + 0.015 * (1 - q * q) - (0.013 + tuck) * q ** 4, w * q];
  }
  // Match the glass height to the deck without flattening its slope at the foot.
  function top(x, q) {
    const p = crown(x, q),
      edge = screenEdge(x),
      fade = 1 - smooth(0, edge === rearGlass ? 0.35 : 0.27, Math.abs(x - edge));
    if (fade > 0) {
      const foot = crown(edge, q);
      p[1] += (bonnet(edge, foot[2] / station(edge, 1))[1] - foot[1]) * fade;
    }
    return p;
  }
  const sillWidth = 0.876,
    pillarSteps = 18;
  function windowAt(x, t, s) {
    const floor = bonnet(x, s * sillWidth);
    if (t === 0) return floor;
    const cap = top(x, s);
    if (t === 1) return cap;
    const p = blend(floor, cap, t);
    // Outside the rounded seal the pillar is flush with the fender. On its
    // inside, interpolate from the seal to the actual edge of the glass.
    const edge = screenEdge(x),
      cos = Math.max(0, 1 - Math.abs(x - edge) / cornerLength(edge));
    if (cos > 0) {
      const foot = 1 - Math.sqrt(1 - cos * cos);
      const deck = (z) => bonnet(x, z / station(x, 1))[1];
      p[1] = t <= foot
        ? deck(p[2])
        : mix(deck(mix(floor[2], cap[2], foot)), cap[1], (t - foot) / (1 - foot));
    } else {
      const curve = smooth(-1.72, -0.82, x) * (1 - smooth(0.17, 0.87, x));
      p[2] += s * 0.018 * Math.sin(t * PI) * curve * smooth(0, 0.1, Math.abs(x - edge) - cornerLength(edge));
    }
    return p;
  }
  function arc(b, at, across, up, r, thickness, c, steps = 64) {
    pipe(
      b,
      path(steps, (u) => add(at, add(mul(across, r * Math.cos(TAU * u)), mul(up, r * Math.sin(TAU * u))))),
      thickness,
      c,
      8,
      steps,
    );
  }
  function sweep(b, nu, nv, fn, color, reverse = false) {
    b.surface(nu, nv, (u, v) => ({ p: fn(u, v), c: color }), { reverse });
  }
  function line(b, n, fn, r, c, sides = 6) {
    pipe(b, path(n, fn), r, c, sides, n);
  }
  function deckVertex(x, q) {
    // Share the side's normal at the tangent instead of a one-sided estimate
    // across the last polygon. A small mismatch draws a line in the clear coat.
    if (Math.abs(q) > 0.99999) return panelColumn(x, Math.sign(q)).vertex(0);
    return { p: bonnet(x, q), c: lacquer };
  }
  function sideIndicator(parts, s) {
    // A flush lens on the curved fender. Slim towards the wheel and turn the
    // short front edge around the corner instead of placing an oval on top.
    const center = sidePanel(1.945, 0.29, s)[1];
    const section = (b, profile, tint) => {
      b.surface(
        profile.length - 1,
        52,
        (u, v) => {
          const [width, height, lift] = profile[Math.round(u * (profile.length - 1))];
          const angle = v * TAU,
            a = Math.cos(angle),
            b = Math.sin(angle);
          const x = 1.945 + width * a;
          const y = center + height * b * (1 + 0.29 * a) - 0.0037 * a;
          const col = sideSection(x, s);
          return { p: add(col.at(col.level(y)), [0, 0, s * lift]), c: tint };
        },
        { wrapV: true, reverse: s > 0 },
      );
    };
    section(
      parts.get("plain"),
      [
        [0.064, 0.0116, -0.001],
        [0.064, 0.0116, 0.0012],
        [0.061, 0.0102, 0.0027],
      ],
      C("312420"),
    );
    section(
      parts.get("brushed"),
      [
        [0.061, 0.0102, 0.0027],
        [0.059, 0.0091, 0.0032],
        [0.057, 0.0082, 0.003],
      ],
      C("a59678"),
    );
    section(
      parts.get("amber"),
      [
        [0.057, 0.0082, 0.003],
        [0.055, 0.0074, 0.0042],
        [0.047, 0.0063, 0.0049],
        [0.017, 0.0022, 0.0054],
        [0, 0, 0.0055],
      ],
      C("e48320"),
    );
  }
  function body(parts) {
    const paint = parts.get("paint"),
      trim = parts.get("plain"),
      alloy = parts.get("chrome"),
      steel = parts.get("brushed");
    // Share the samples of the side rails (16), pillars and glass (38)
    // at each end of the cabin. This avoids T-junctions in the curved fenders.
    for (const [x0, x1, edge] of [
      [tail, rearGlass, rearGlass],
      [frontGlass, nose, frontGlass],
    ]) {
      const glassWidth = top(edge, 1)[2] / station(edge, 1);
      const half = [
        ...path(19, (t) => glassWidth * t),
        ...path(pillarSteps, (t) => mix(glassWidth, sillWidth, t)).slice(1),
        ...path(16, (t) => mix(sillWidth, 1, t)).slice(1),
      ];
      const across = [
        ...half
          .slice(1)
          .reverse()
          .map((v) => -v),
        ...half,
      ];
      paint.surface(90, across.length - 1, (u, v) =>
        deckVertex(mix(x0, x1, u), across[Math.round(v * (across.length - 1))]),
      );
    }
    for (const s of [-1, 1]) {
      paint.surface(130, 16, (u, v) => deckVertex(mix(rearGlass, frontGlass, u), s * mix(sillWidth, 1, v)), {
        reverse: s < 0,
      });
      sideSkin(paint, trim, steel, s);
      doorGap(trim, s);
      sillMoulding(paint, alloy, trim, s);
      const handle = add(sidePanel(-0.652, 0.138, s), [0, 0, s * 0.004]);
      oval(trim, handle, [0.106, 0.018, 0.009], C("201517"), 8, 22);
      pipe(
        alloy,
        [
          [-0.073, 0.003, 0.004],
          [-0.047, 0.008, 0.021],
          [0.068, 0.008, 0.021],
          [0.085, 0.002, 0.003],
        ].map((a) => add(handle, [a[0], a[1], a[2] * s])),
        0.009,
        chrome,
        9,
        12,
      );
      oval(alloy, add(handle, [-0.123, -0.004, 0]), [0.011, 0.01, 0.008], chrome, 8, 12);
      sideIndicator(parts, s);
      for (let k = 0; k < 7; k++) {
        const x = 1.095 + k * 0.035;
        line(
          trim,
          12,
          (u) => add(bonnet(x + 0.021 * u, s * mix(0.428, 0.598, u)), [0, 0.001, 0]),
          0.0069,
          black,
        );
        line(
          paint,
          12,
          (u) => add(bonnet(x + 0.021 * u - 0.009, s * mix(0.427, 0.598, u)), [0, 0.004, 0]),
          0.007,
          rocker,
        );
      }
    }
    lidJoint(trim, -2.195, -1.695, 0.735, 0.721);
    lidJoint(trim, 0.858, 2.19, 0.689, 0.64);
    box(trim, [0, 0.208, 0], [4.32, 0.117, 1.254], black);
    for (const s of [-1, 1]) {
      pipe(
        steel,
        [
          [-2.205, 0.202, s * 0.628],
          [-1.883, 0.217, s * 0.608],
          [-1.32, 0.194, s * 0.538],
          [-0.58, 0.155, s * 0.462],
          [0.923, 0.156, s * 0.421],
          [1.44, 0.205, s * 0.394],
        ],
        0.042,
        C("665e57"),
        10,
        18,
      );
      oval(steel, [-1.7, 0.175, s * 0.59], [0.252, 0.059, 0.093], C("565658"), 8, 18);
    }
    for (const x of AXLES) {
      pipe(
        trim,
        [
          [x, 0.247, -0.826],
          [x, 0.247, 0.826],
        ],
        0.068,
        graphite,
        12,
        2,
      );
      oval(steel, [x, 0.244, 0], [0.194, 0.098, 0.179], C("444745"), 9, 15);
    }
  }
  // The lens and the live reflection share a surface frame. X points forward
  // on the car, so the silvered face looks aft and slightly toward the driver.
  function mirrorFrame(side) {
    const center = [0.408, 0.935, side * 1.042];
    const tilt = 0.036;
    const normal = unit([-1, 0.018, -tilt * side]);
    const across = unit([-tilt, 0, side]);
    const up = mul(cross(normal, across), side);
    return { center, normal, across, up };
  }
  function wingMirror(parts, side) {
    const paint = parts.get("paint"),
      rubberTrim = parts.get("plain");
    const metal = parts.get("chrome"),
      body = parts.get("brushed");
    const glass = parts.get("mirrorGlass");
    const { center, normal, across, up } = mirrorFrame(side);
    const segments = 72;
    const power = (x) => Math.sign(x) * Math.abs(x) ** 0.64;
    const outline = (v) => {
      const a = v * TAU,
        u = power(Math.cos(a)),
        t = power(Math.sin(a));
      return [0.1 * u + 0.0065 * t, 0.043 * t * (1 - 0.085 * u) + 0.006 * u - 0.003 * u * u];
    };
    const curvature = 1.05;
    const at = (x, y, d) => {
      const depth = d - curvature * 0.5 * (x * x + y * y);
      return add(center, add(mul(normal, depth), add(mul(across, x), mul(up, y))));
    };
    glass.surface(
      7,
      segments,
      (u, v) => {
        const edge = outline(v),
          x = edge[0] * u,
          y = edge[1] * u;
        const n = unit(add(normal, add(mul(across, curvature * x), mul(up, curvature * y))));
        return { p: at(x, y, 0), n, c: C("dce6ec"), uv: [u, v] };
      },
      { wrapV: true, reverse: side < 0 },
    );
    // Each ring describes recess, horizontal and vertical scale and two offsets.
    function rings(mesh, profile, tint) {
      mesh.surface(
        profile.length - 1,
        segments,
        (u, v) => {
          const [d, w, h, dx = 0, dy = 0] = profile[Math.round(u * (profile.length - 1))];
          const [x, y] = outline(v);
          return { p: at(w * x + dx, h * y + dy, d), c: tint };
        },
        { wrapV: true, reverse: side < 0 },
      );
    }
    rings(
      rubberTrim,
      [
        [0, 1, 1],
        [0.004, 1.005, 1.014],
        [0.006, 1.032, 1.076],
        [0.005, 1.061, 1.136],
        [0, 1.084, 1.171],
        [-0.008, 1.091, 1.184],
      ],
      C("15191c"),
    );
    rings(
      metal,
      [
        [-0.008, 1.091, 1.184],
        [-0.009, 1.098, 1.204],
        [-0.011, 1.103, 1.211],
        [-0.013, 1.103, 1.21],
      ],
      chrome,
    );
    rings(
      paint,
      [
        [-0.013, 1.103, 1.21],
        [-0.018, 1.116, 1.238],
        [-0.026, 1.118, 1.246],
        [-0.046, 1.085, 1.197, -0.002, 0.002],
        [-0.064, 1.012, 1.09, -0.006, 0.004],
        [-0.086, 0.874, 0.914, -0.012, 0.003],
        [-0.104, 0.63, 0.663, -0.017, 0.001],
        [-0.114, 0.35, 0.37, -0.021, -0.001],
        [-0.117, 0.16, 0.17, -0.023, -0.001],
        [-0.118, 0, 0, -0.024, -0.001],
      ],
      lacquer,
    );

    // Gasket, tapered mounting foot and a narrow polished edge under the head.
    const stem = (mesh, profile, tint) => {
      mesh.surface(
        profile.length - 1,
        36,
        (u, v) => {
          const [x, y, z, rx, ry, rz] = profile[Math.round(u * (profile.length - 1))];
          const a = v * TAU,
            h = power(Math.cos(a)),
            k = power(Math.sin(a));
          return { p: [x + rx * h, y - ry * k, side * (z + rz * k)], c: tint };
        },
        { wrapV: true },
      );
    };
    const footTop = [0.531, 0.827, 0.844, 0.069, 0.004, 0.028];
    const neck = [0.504, 0.852, 0.89, 0.046, 0.013, 0.017];
    const ledge = [0.492, 0.861, 0.9, 0.042, 0.013, 0.017];
    stem(
      rubberTrim,
      [[0.534, 0.804, 0.84, 0.075, 0.005, 0.033], [0.534, 0.823, 0.842, 0.074, 0.004, 0.032], footTop],
      black,
    );
    stem(body, [footTop, [0.527, 0.835, 0.855, 0.061, 0.009, 0.023], neck], C("47494a"));
    stem(metal, [neck, [0.5, 0.855, 0.894, 0.046, 0.014, 0.0175], ledge], chrome);
    stem(
      body,
      [
        ledge,
        [0.48, 0.88, 0.931, 0.036, 0.014, 0.018],
        [0.469, 0.893, 0.963, 0.039, 0.013, 0.02],
        [0.464, 0.911, 0.983, 0.049, 0.01, 0.024],
      ],
      C("353839"),
    );
  }
  // A single closed sweep follows both screens and both door sills. The
  // rubber and metal share boundary vertices, including around all four bends.
  function windowBelt(trim, alloy) {
    const bend = (edge, s, t) => {
      const angle = t * PI * 0.5;
      const x = edge - Math.sign(edge) * cornerLength(edge) * (1 - Math.cos(angle));
      return windowAt(x, 1 - Math.sin(angle), s);
    };
    const side = (s) => [
      ...path(20, (t) => bend(rearGlass, s, t)).slice(0, -1),
      ...path(116, (t) =>
        windowAt(mix(rearGlass + cornerLength(rearGlass), frontGlass - cornerLength(frontGlass), t), 0, s),
      ).slice(0, -1),
      ...path(20, (t) => bend(frontGlass, s, 1 - t)),
    ];
    const rail = [
      ...path(76, (u) => top(rearGlass, u * 2 - 1)).slice(0, -1),
      ...side(1).slice(0, -1),
      ...path(76, (u) => top(frontGlass, 1 - u * 2)).slice(0, -1),
      ...side(-1).reverse().slice(0, -1),
    ];
    const n = rail.length;
    const frames = rail.map((p, i) => {
      const prev = rail[(i + n - 1) % n],
        next = rail[(i + 1) % n];
      const tangent = unit(add(unit(sub(p, prev)), unit(sub(next, p))));
      const outside = unit(cross(tangent, [0, 1, 0]));
      const up = cross(outside, tangent);
      // Sink the whole profile together so the chrome stays keyed to the seal.
      const seat = sub(p, add(mul(up, 0.003), mul(outside, 0.0015)));
      return { p: seat, outside, up };
    });
    // Section in millimetres, from the glass outwards. Reuse the first
    // frame for the last ring so the position and highlight close exactly.
    function band(b, c, profile) {
      b.surface(n, profile.length - 1, (u, v) => {
        const { p, outside, up } = frames[Math.round(u * n) % n];
        const j = Math.round(v * (profile.length - 1));
        const [w, h] = profile[j];
        const a = profile[Math.max(0, j - 1)],
          z = profile[Math.min(profile.length - 1, j + 1)];
        return {
          p: add(p, add(mul(outside, w / 1000), mul(up, h / 1000))),
          n: unit(add(mul(up, z[0] - a[0]), mul(outside, a[1] - z[1]))),
          c,
        };
      });
    }
    const inner = [-4, 12],
      outer = [11, 8];
    band(trim, black, [[-13, -7], [-13, 6], [-12, 10], [-9, 12], inner]);
    band(alloy, chrome, [inner, [-3, 13.5], [0, 14], [4, 13.8], [8, 12.5], [10, 11], outer]);
    band(trim, black, [outer, [13, 7.6], [14.5, 6], [15, 3], [15, -7]]);
  }

  function glazing(parts) {
    const paint = parts.get("paint"),
      trim = parts.get("plain"),
      alloy = parts.get("chrome"),
      pieces = [];
    function pane(nu, nv, fn, reverse) {
      const b = new Builder("glass");
      sweep(b, nu, nv, fn, C("27373c"), reverse);
      const m = b.build();
      m.cast = false;
      m.opacity = 0.6;
      m.sortPoint = bound(m).slice(0, 3);
      pieces.push(m);
    }
    sweep(paint, 40, 44, (u, v) => top(mix(-0.784, 0.124, u), v * 2 - 1), lacquer);
    for (const [a, b] of [
      [rearGlass, -0.784],
      [0.124, frontGlass],
    ]) {
      pane(36, 38, (u, v) => top(mix(a, b, u), v * 2 - 1));
      const roofEdge = a === rearGlass ? b : a;
      line(trim, 38, (u) => add(top(roofEdge, u * 2 - 1), [0, -0.005, 0]), 0.009, black);
      line(alloy, 38, (u) => add(top(roofEdge, u * 2 - 1), [0, 0.002, 0]), 0.0036, chrome);
    }
    windowBelt(trim, alloy);
    for (const s of [-1, 1]) {
      for (const [a, b] of [
        [rearGlass, -1.15],
        [-0.944, -0.87],
        [0.602, frontGlass],
      ]) {
        // A denser grid at the ends keeps the changing surface normal under
        // the rubber, away from the specular reflection on the painted pillar.
        const end = a === rearGlass || b === frontGlass;
        sweep(paint, end ? 58 : 12, end ? pillarSteps : 9, (u, t) => windowAt(mix(a, b, u), t, s), lacquer, s > 0);
      }
      for (const [a, b] of [
        [-1.15, -0.944],
        [-0.87, 0.602],
      ]) {
        pane(38, 12, (u, t) => windowAt(mix(a, b, u), t, s), s > 0);
        for (const x of [a, b]) {
          line(trim, 12, (u) => windowAt(x, u, s), 0.012, black);
          line(alloy, 12, (u) => add(windowAt(x, u, s), [0, 0, 0.0075 * s]), 0.0054, chrome);
        }
      }
      // Tuck the ends of the roof arch inside the continuous lower moulding.
      const rail = path(152, (u) => {
        const x = mix(rearGlass, frontGlass, u),
          d = Math.abs(x - screenEdge(x)),
          p = top(x, s),
          rise = pillarRise(x),
          join = smooth(0, 0.045, d);
        return {
          base: add(p, [0, -0.003 * (1 - join), 0]),
          strip: add(p, [0, mix(0.0018, 0.008 - 0.001 * rise, join), s * 0.0095 * rise]),
          width: mix(0.007, 0.013, smooth(0, 0.09, d)),
        };
      });
      pipe(trim, rail.map((r) => r.base), rail.map((r) => r.width), black, 10, rail.length - 1);
      pipe(alloy, rail.map((r) => r.strip), 0.0054, chrome, 10, rail.length - 1);
      line(
        paint,
        85,
        (u) => {
          const x = mix(rearGlass, frontGlass, u);
          return add(top(x, s), [0, -0.012 + 0.019 * pillarRise(x), -s * 0.01]);
        },
        0.014,
        lacquer,
      );
      line(trim, 13, (u) => windowAt(0.431 - 0.134 * u, u, s), 0.009, graphite);
      line(
        trim,
        19,
        (u) => add(top(0.764 - 0.057 * u, (0.83 * u - 0.034) * s), [0, 0.012, 0]),
        0.0065,
        black,
      );
      line(
        trim,
        10,
        (u) => add(top(0.783 - 0.05 * u, (0.8 - 0.423 * u) * s), [0, 0.014, 0]),
        0.007,
        graphite,
      );
    }
    for (let i = 1; i < 10; i++) {
      const x = -1.6 + i * 0.079;
      line(trim, 26, (t) => add(top(x, (t * 2 - 1) * 0.956), [0, -0.002, 0]), 0.0015, C("724b35"), 4);
    }
    return pieces;
  }
  function doorLining(b, side) {
    // Keep the upper outside corner inside the rubber seal as the waistline dips.
    const lining = C("302722");
    const section = (u) => {
      const [x, y, z] = windowAt(mix(-1.16, 0.8465, u), 0, side);
      return [
        [x, 0.4855, side * 0.729],
        [x, y - 0.028, z - side * 0.064],
        [x, y - 0.012, z - side * 0.008],
        [x, 0.4855, z - side * 0.008],
      ];
    };
    for (let edge = 0; edge < 4; edge++) {
      sweep(b, 48, 1, (u, v) => section(u)[(edge + v) % 4], lining, side < 0);
    }
    face(b, section(0), lining, [-1, 0, 0]);
    face(b, section(1), lining, [1, 0, 0]);
  }
  function interior(parts) {
    const b = parts.get("cabin"),
      hide = parts.get("leather"),
      alloy = parts.get("brushed");
    box(b, [-0.15, 0.501, 0], [2.47, 0.187, 1.52], black);
    box(b, [0.511, 0.706, 0], [0.552, 0.177, 1.5], graphite);
    oval(b, [0.47, 0.803, 0], [0.266, 0.051, 0.745], black, 15, 34);
    oval(b, [0.347, 0.821, -0.372], [0.175, 0.101, 0.207], black, 13, 22);
    box(b, [-1.25, 0.738, 0], [0.81, 0.12, 1.57], black);
    for (const s of [-1, 1]) {
      const z = s * 0.366;
      doorLining(b, s);
      oval(hide, [-0.238, 0.57, z], [0.361, 0.076, 0.24], leather, 12, 21);
      const tilt = pose([-0.54, 0.762, z], 0, 0.186);
      oval(hide, [0, 0, 0], [0.078, 0.235, 0.234], leather, 17, 28, tilt);
      for (const q of [-1, 1]) {
        oval(hide, [0.014, 0, q * 0.18], [0.106, 0.236, 0.065], C("54382c"), 13, 22, tilt);
        pipe(
          alloy,
          [
            [-0.571, 0.951, z + q * 0.087],
            [-0.604, 1.052, z + q * 0.087],
          ],
          0.009,
          chrome,
        );
      }
      for (let k = -3; k <= 3; k++)
        line(
          hide,
          20,
          (u) => point(tilt, [0.064 + 0.016 * Math.sin(u * PI), mix(-0.172, 0.181, u), k * 0.039]),
          0.004,
          C("705449"),
        );
      oval(hide, [-0.608, 1.018, z], [0.069, 0.093, 0.149], leather, 17, 27);
    }
    const hub = [0.221, 0.825, -0.367];
    arc(b, hub, [0, 0, 1], [-0.26, 0.966, 0], 0.166, 0.015, black);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.52;
      pipe(
        alloy,
        [hub, add(hub, [-0.038 * Math.sin(a), 0.153 * Math.sin(a), 0.156 * Math.cos(a)])],
        0.012,
        graphite,
      );
    }
    oval(b, hub, [0.054, 0.05, 0.05], black, 11, 15);
    const z = -0.367,
      skin = C("966044"),
      jacket = C("22262a"),
      hair = C("271d18");
    oval(b, [-0.364, 0.816, z], [0.149, 0.236, 0.198], jacket, 16, 24);
    // A fitted neck, cheekbones, jaw and swept hair maintain a natural profile in the side glass.
    pipe(
      b,
      [
        [-0.359, 0.913, z],
        [-0.356, 0.974, z],
        [-0.343, 1.043, z],
      ],
      [0.071, 0.058, 0.052],
      skin,
      18,
      8,
    );
    const head = [
      [0.958, -0.257, -0.285, 0.022],
      [0.966, -0.237, -0.327, 0.043],
      [0.988, -0.234, -0.361, 0.06],
      [1.01, -0.238, -0.391, 0.069],
      [1.046, -0.235, -0.419, 0.079],
      [1.075, -0.238, -0.427, 0.082],
      [1.094, -0.232, -0.427, 0.08],
      [1.122, -0.24, -0.417, 0.075],
      [1.152, -0.252, -0.403, 0.064],
      [1.171, -0.28, -0.38, 0.043],
      [1.185, -0.316, -0.339, 0.005],
    ];
    const skull = (a, y) => {
      const front = interpolate(head, y, 1),
        back = interpolate(head, y, 2),
        width = interpolate(head, y, 3);
      return [mix(back, front, 0.5 + 0.5 * Math.cos(a)), y, z + width * Math.sin(a)];
    };
    sweep(b, 44, 37, (u, v) => skull(u * TAU, mix(0.958, 1.185, v)), skin, true);
    const hairAt = (a, v) => {
      const edge =
        1.139 -
        0.014 * Math.sin(a * 2.7) ** 2 -
        0.023 * smooth(0.59, 0.87, Math.abs(a)) -
        0.104 * smooth(0.92, 2.1, Math.abs(a));
      const y = mix(edge, 1.183, Math.sin(v * 1.57)),
        p = skull(a, y);
      const volume = (1 - v) * (0.012 + 0.006 * Math.cos(a * 2 - 0.5) + 0.004 * Math.sin(13 * a - 8 * v));
      return [
        p[0] + volume * Math.cos(a) - 0.011 * v,
        y + 0.019 * v + 0.009 * Math.cos(a) * Math.sin(v * 3),
        p[2] + volume * Math.sin(a),
      ];
    };
    sweep(b, 63, 21, (u, v) => hairAt((u * 2 - 1) * PI, v), hair, true);
    for (let i = -13; i < 14; i++)
      line(b, 9, (u) => hairAt(i * 0.128 + u * 0.36, u * 0.91), 0.0014, C("37271f"), 4);
    pipe(
      b,
      [
        [-0.239, 1.088, z],
        [-0.228, 1.061, z],
        [-0.219, 1.041, z],
        [-0.236, 1.033, z],
      ],
      [0.007, 0.01, 0.011, 0.014],
      skin,
      12,
      10,
    );
    oval(b, [-0.236, 1.012, z], [0.005, 0.006, 0.029], C("743e30"), 8, 13);
    oval(b, [-0.245, 0.987, z], [0.012, 0.021, 0.036], C("694438"), 9, 14);
    pipe(
      b,
      [
        [-0.221, 1.077, z - 0.024],
        [-0.219, 1.079, z],
        [-0.221, 1.077, z + 0.024],
      ],
      0.003,
      C("42362c"),
    );
    for (const q of [-1, 1]) {
      oval(b, [-0.333, 1.047, z + q * 0.079], [0.017, 0.026, 0.012], skin, 10, 14);
      oval(b, [-0.33, 1.049, z + q * 0.088], [0.007, 0.013, 0.003], C("754731"), 8, 12);
      const glassPose = pose([-0.235, 1.072, z + q * 0.041], q * 0.47);
      oval(b, [0, 0, 0], [0.008, 0.021, 0.038], C("121d20"), 11, 22, glassPose);
      line(
        b,
        32,
        (u) => point(glassPose, [0, 0.021 * Math.sin(u * TAU), 0.038 * Math.cos(u * TAU)]),
        0.0025,
        C("382b22"),
      );
      pipe(
        b,
        [
          [-0.248, 1.083, z + q * 0.069],
          [-0.295, 1.076, z + q * 0.082],
          [-0.344, 1.064, z + q * 0.087],
        ],
        0.0037,
        black,
      );
      const wrist = [0.196, 0.877, z + q * 0.147];
      pipe(
        b,
        [[-0.315, 0.916, z + q * 0.141], [-0.123, 0.766, z + q * 0.201], wrist],
        [0.081, 0.058, 0.035],
        jacket,
        12,
        13,
      );
      oval(b, wrist, [0.048, 0.047, 0.034], skin, 10, 18);
    }
    sweep(
      b,
      22,
      2,
      (u, v) => {
        const p = Geo.spline(
          [
            [-0.53, 0.968, z - 0.231],
            [-0.335, 0.999, z - 0.149],
            [-0.246, 0.91, z - 0.041],
            [-0.203, 0.779, z + 0.064],
            [-0.219, 0.644, z + 0.181],
          ],
          u,
        );
        return add(p, [0.002, (v - 0.5) * 0.032, (v - 0.5) * 0.033]);
      },
      C("352f2d"),
    );
    pipe(
      b,
      [
        [0.257, 1.171, 0],
        [0.189, 1.135, 0],
      ],
      0.009,
      black,
    );
    oval(b, [0.184, 1.126, 0], [0.022, 0.033, 0.116], graphite, 10, 19);
  }
  function plate(parts, s, x, height) {
    const surround = parts.get("brushed"),
      back = parts.get("plain"),
      glyph = parts.get("number");
    box(surround, [x, height, 0], [0.017, 0.135, 0.481], C("84847a"));
    box(back, [x + 0.011 * s, height, 0], [0.01, 0.12, 0.465], C("1e2324"));
    const symbols = {
      C: [
        [0.95, 0.89],
        [0.72, 1],
        [0.22, 1],
        [0, 0.79],
        [0, 0.19],
        [0.24, 0],
        [0.72, 0],
        [0.98, 0.14],
      ],
      S: [
        [0.95, 0.87],
        [0.7, 1],
        [0.22, 1],
        [0, 0.8],
        [0.08, 0.61],
        [0.82, 0.42],
        [0.98, 0.21],
        [0.81, 0.03],
        [0.22, 0],
        [0, 0.14],
      ],
      7: [
        [0, 1],
        [1, 1],
        [0.34, 0],
      ],
      4: [
        [0.77, 0],
        [0.77, 1],
        [0.03, 0.31],
        [1, 0.31],
      ],
      1: [
        [0.17, 0.78],
        [0.55, 1],
        [0.55, 0],
      ],
      0: [
        [0.72, 1],
        [0.25, 1],
        [0, 0.8],
        [0, 0.22],
        [0.23, 0],
        [0.74, 0],
        [1, 0.21],
        [1, 0.79],
        [0.72, 1],
      ],
    };
    [..."CS7410"].forEach((ch, j) => {
      const p = symbols[ch].map(([a, b]) => [
        x + 0.017 * s,
        height + (b - 0.5) * 0.084,
        s * (0.184 - j * 0.061 - (j >= 2 ? 0.014 : 0) - a * 0.041),
      ]);
      for (let k = 1; k < p.length; k++) pipe(glyph, [p[k - 1], p[k]], 0.0046, C("e5dcc3"), 6, 2);
    });
    for (const q of [-1, 1])
      oval(surround, [x + s * 0.017, height, q * 0.213], [0.004, 0.006, 0.006], chrome, 6, 9);
  }
  const tailBand = { half: 0.704, radius: 0.143, centre: 0.595 };
  // Both ends use the same rolled sheet-metal edge. Keep its outer contour
  // on the body skin and turn its inner edge inwards, behind the lamp panel.
  function lampOpening(paint, panel, x) {
    const back = x === tail;
    const { half, radius, centre } = back ? tailBand : { half: 0.703, radius: 0.124, centre: 0.516 };
    const section = (z, y, inset) => {
      const t = z / station(x, 1);
      const q = t <= 0.9 ? t : 0.9 + (0.1 * Math.asin(clamp(((t - 0.9) * Math.sin(1.44)) / 0.084))) / 1.44;
      const roof = bonnet(x, q)[1];
      const p = panel(q, (roof - y) / (roof - 0.204 - 0.013 * q * q));
      return [p[0] + (back ? inset : -inset), y, z];
    };
    const rolls = [
      [0, 0],
      [0.003, 0.0005],
      [0.006, 0.0017],
      [0.009, 0.004],
      [0.012, 0.008],
      [0.015, 0.015],
      [0.018, 0.027],
      [0.021, 0.051],
      [0.026, 0.088],
    ];
    const contour = [];
    const row = (outer, z, angle) => {
      const at = (r, depth) => section(z + r * Math.sin(angle), centre + r * Math.cos(angle), depth);
      const lip = at(radius, 0);
      const flat = path(6, (t) => section(mix(outer[2], lip[2], t), mix(outer[1], lip[1], t), 0));
      flat[0] = outer;
      contour.push([...flat.slice(0, -1), ...rolls.map(([dr, d]) => at(radius - dr, d))]);
    };
    const topCount = 108,
      across = 88,
      sideCount = 46;
    for (let i = 0; i <= topCount; i++) {
      const t = clamp((i - across) / (topCount - across));
      row(panel(i / topCount, 0), half * Math.min(1, i / across), (t * PI) / 4);
    }
    for (let i = 1; i <= sideCount; i++)
      row(panel(1, (0.69 * i) / sideCount), half, PI * (0.25 + (0.5 * i) / sideCount));
    for (let i = topCount - 1; i >= 0; i--) {
      const t = clamp((i - across) / (topCount - across));
      row(panel(i / topCount, 0.69), half * Math.min(1, i / across), PI * (1 - 0.25 * t));
    }
    const last = contour.length - 1,
      steps = contour[0].length - 1;
    paint.surface(
      steps,
      2 * last,
      (u, v) => {
        const i = Math.round(v * 2 * last);
        const [x, y, z] = contour[i <= last ? i : 2 * last - i][Math.round(u * steps)];
        return { p: [x, y, i <= last ? z : -z], c: lacquer };
      },
      { wrapV: true, reverse: back },
    );
  }
  // The recessed fascia has four open sockets. One radial section traces
  // the rubber seat, metal bezel and twin ridges of the moulded red lens.
  function tailLights(parts) {
    const backing = parts.get("plain"),
      metal = parts.get("chrome"),
      lens = parts.get("tailLamp");
    const { half, centre } = tailBand;
    const width = station(tail, 1),
      inset = 0.006;
    const faceX = (z) => roundEnd(tail, z / width) + inset;
    const panelTint = C("191c20"),
      edge = 0.416,
      split = 0.622,
      height = 0.134,
      segments = 80;
    // Match the projected spokes of the adjacent socket at both ends.
    sweep(
      backing,
      42,
      segments / 4,
      (u, v) => {
        const z = (2 * u - 1) * edge;
        return [faceX(z), centre + height * Math.tan((v - 0.5) * PI / 2), z];
      },
      panelTint,
    );
    // Bolt the number plate and short brightwork to the same curved panel.
    plate(parts, -1, faceX(0) - 0.006, centre);
    for (const side of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        line(parts.get("brushed"), 12, (u) => {
          const z = side * mix(0.275, 0.386, u);
          return [faceX(z) - 0.002, centre + 0.024 * k, z];
        }, 0.0045, C("646566"));
      }
      for (const outer of [false, true]) {
        const z0 = outer ? 0.723 : 0.519;
        const left = outer ? split : edge,
          right = outer ? half + height : split;
        const slope = (faceX(z0 + 0.001) - faceX(z0 - 0.001)) / 0.002;
        const scale = 1 / Math.hypot(1, slope);
        const pointAt = (z, y, depth) => [faceX(z) + depth, centre + y, side * z];
        const sections = path(segments, (t) => {
          const a = t === 1 ? 0 : t * TAU,
            dz = Math.sin(a),
            dy = Math.cos(a);
          // Project each spoke onto the cell boundary, rounding the two
          // ends behind the rolled lip. Adjacent cells share their edges.
          const span = Math.max(Math.abs(dz), Math.abs(dy));
          let z = mix(left, right, 0.5 + (0.5 * dz) / span),
            y = (height * dy) / span;
          if (z > half) {
            const f = height / Math.hypot(z - half, y);
            z = half + (z - half) * f;
            y *= f;
          }
          return { z, y, dz: dz * scale, dy };
        });
        const opts = { wrapV: true, reverse: side < 0 };
        // The socket lip and the panel meet at the very same samples.
        const rim = 0.099;
        backing.surface(5, segments, (u, v) => {
          const { z, y, dz, dy } = sections[Math.round(v * segments)];
          return { p: pointAt(mix(z0 + rim * dz, z, u), mix(rim * dy, y, u), 0), c: panelTint };
        }, opts);
        // Radius and depth in millimetres. Positive depth faces the cabin.
        function turn(b, tint, profile) {
          b.surface(profile.length - 1, segments, (u, v) => {
            const [r, d] = profile[Math.round(u * (profile.length - 1))];
            const { dz, dy } = sections[Math.round(v * segments)];
            const z = (dz * r) / 1000, y = (dy * r) / 1000;
            return { p: pointAt(z0 + z, y, d / 1000), c: tint, uv: [z / scale, y] };
          }, opts);
        }
        turn(backing, black, [[90, 8], [92, 3], [94, 1], [96, 0.2], [99, 0]]);
        turn(metal, chrome, [[82, 6], [83, 3], [84, 1], [86, 0], [88, 0.6], [89, 2], [90, 8]]);
        turn(lens, C("fa180e"), [
          [38, 6], [40, 2.5], [44, 1], [48, 1.5], [51, 4], [53, 3],
          [58, 0], [64, -2.4], [70, -3.2], [76, -2], [80, 1], [82, 6],
        ]);
        turn(backing, C("500806"), [[0, 3], [19, 3.8], [32, 5], [36, 6.5], [38, 6]]);
      }
    }
  }
  function fascia(parts) {
    const paint = parts.get("paint"),
      blackwork = parts.get("plain"),
      silver = parts.get("chrome"),
      mesh = parts.get("brushed");
    const lamp = parts.get("lens"),
      amber = parts.get("amber");
    const frontX = (q) => roundEnd(nose, q);
    for (const s of [-1, 1]) {
      const x = s > 0 ? nose : tail,
        w = bonnet(x, 1)[2];
      const panel = (q, v) => {
        const [xx, y, z] = bonnet(x, q);
        const lower = 0.041 * smooth(0.69, 0.979, v) * (1 - smooth(0.7, 1, Math.abs(q)));
        const height = mix(y, 0.204 + 0.013 * q * q, v);
        let depth = 0.021 * Math.sin(PI * v) - 0.013 * v + lower;
        if (s > 0) {
          const inlet = Math.hypot(Math.max(0, Math.abs(z) - 0.733), height - 0.277);
          depth -= 0.067 * (1 - smooth(0.023, 0.045, inlet));
        }
        return [xx + s * depth, height, z];
      };
      lampOpening(paint, panel, x);
      // Rolled edges cover the end of the sill and complete the curved corners.
      for (const q of [-1, 1])
        sweep(paint, 25, 5, (u, v) => blend(panel(q, u), sidePanel(x, u, q), v), lacquer, s * q < 0);
      const bumper = (u, y, extra = 0) => [
        roundEnd(x, u) + s * (0.048 + extra - 0.032 * Math.abs(u) ** 4),
        y + 0.013 * u * u,
        u * w,
      ];
      const height = s > 0 ? 0.354 : 0.39;
      // Fold the lower valance around the nose instead of leaving a gap under the lamps.
      sweep(
        paint,
        s > 0 ? 216 : 88,
        s > 0 ? 26 : 14,
        (u, v) => panel(2 * u - 1, 0.69 + 0.31 * v),
        rocker,
        s > 0,
      );
      sweep(
        blackwork,
        74,
        8,
        (u, v) => {
          const q = 2 * u - 1;
          const lip = bumper(q * 0.98, 0.207, 0.007);
          const base = panel(q, 1);
          return add(blend(lip, base, v), [0, -0.013 * Math.sin(v * PI), 0]);
        },
        graphite,
        s < 0,
      );
      const corners = (q) => [
        [x - s * 0.404, height + 0.014, q * (station(x - s * 0.404, 1) - 0.049)],
        [x - s * 0.337, height + 0.014, q * (station(x - s * 0.337, 1) - 0.015)],
        [x - s * 0.235, height + 0.014, q * (station(x - s * 0.31, 1) - 0.019)],
        add(bumper(q, height), [-0.049 * s, 0.001, 0.035 * q]),
      ];
      const points = [...corners(-1), ...path(34, (u) => bumper(2 * u - 1, height)), ...corners(1).reverse()];
      const taper = [0.009, 0.02, 0.03, 0.034];
      pipe(silver, points, [...taper, ...Array(35).fill(0.035), ...taper.slice().reverse()], chrome, 16, 134);
      line(blackwork, 80, (t) => bumper(2 * t - 1, height - 0.008, 0.032), 0.014, black, 8);
      line(blackwork, 68, (t) => bumper((2 * t - 1) * 0.98, 0.207, 0.007), 0.021, graphite, 9);
    }
    // A recessed, curved black grille and two fluted sealed beams on each side.
    function mask(b, xf, w, y0, h, rise, c, s) {
      sweep(
        b,
        92,
        16,
        (u, v) => {
          const q = 2 * u - 1,
            span = h * Math.pow(Math.max(0.0001, 1 - Math.abs(q) ** 16), 0.32);
          return [xf((q * w) / 0.86) + s * (rise + 0.007 * Math.sin(v * PI)), y0 + (v - 0.5) * span, w * q];
        },
        c,
        s < 0,
      );
    }
    sweep(
      blackwork,
      146,
      12,
      (u, v) => {
        const z = (2 * u - 1) * 0.81;
        const half = Math.sqrt(Math.max(0, 0.108 ** 2 - Math.max(0, Math.abs(z) - 0.703) ** 2));
        return [frontX(z / 0.86) - 0.044 + 0.005 * Math.sin(v * PI), 0.516 + (2 * v - 1) * half, z];
      },
      C("101317"),
      true,
    );
    mask(blackwork, frontX, 0.58, 0.277, 0.068, -0.016, C("0c0f13"), 1);
    for (let j = -4; j <= 4; j++)
      line(
        mesh,
        42,
        (u) => {
          const z = (u - 0.5) * 0.884;
          return [frontX(z / 0.86) - 0.016, 0.513 + 0.0185 * j, z];
        },
        0.0035,
        j === 0 ? chrome : C("535654"),
        5,
      );
    // A small enamel badge with a machined lip.
    oval(blackwork, [nose - 0.007, 0.513, 0], [0.008, 0.038, 0.038], C("331017"), 12, 24);
    arc(silver, [nose + 0.001, 0.513, 0], [0, 0, 1], [0, 1, 0], 0.035, 0.004, C("b09868"), 36);
    line(
      mesh,
      20,
      (u) => [nose + 0.002, 0.513 + 0.018 * Math.sin(0.67 + u * 4.93), -0.019 * Math.cos(0.67 + u * 4.93)],
      0.0037,
      C("dbc394"),
    );
    for (let i = -12; i <= 12; i++) {
      const z = 0.035 * i;
      pipe(
        mesh,
        [
          [frontX(z / 0.86) - 0.021, 0.434, z],
          [frontX(z / 0.86) - 0.021, 0.59, z],
        ],
        0.0024,
        graphite,
        4,
        2,
      );
    }
    for (const side of [-1, 1]) {
      for (const [z, r] of [
        [0.523, 0.08],
        [0.712, 0.087],
      ]) {
        const axis = unit([1, 0.021, side * (z > 0.65 ? 0.32 : 0.131)]),
          across = unit(cross([0, 1, 0], axis)),
          up = cross(axis, across);
        const mid = [frontX(z / 0.86) - 0.017, 0.516, side * z];
        sweep(
          blackwork,
          48,
          5,
          (u, v) => {
            const rim = add(mul(across, Math.cos(TAU * u)), mul(up, Math.sin(TAU * u)));
            return add(add(mid, mul(rim, r + 0.006 + v * 0.008)), mul(axis, -0.048 * v));
          },
          C("18191b"),
        );
        arc(blackwork, mid, across, up, r + 0.006, 0.009, black);
        arc(silver, mid, across, up, r, 0.0065, chrome);
        arc(mesh, add(mid, mul(axis, 0.006)), across, up, r - 0.009, 0.004, chrome);
        const offset = z > 0.65 ? 0.01 : 0.009;
        lamp.surface(
          14,
          48,
          (u, v) => {
            const a = v * TAU,
              rr = (r - 0.01) * u;
            const d = add(mul(across, rr * Math.cos(a)), mul(up, rr * Math.sin(a)));
            return {
              p: add(mid, add(d, mul(axis, 0.006 + offset * (1 - u * u)))),
              n: unit(add(axis, mul(d, 3.8))),
              c: z > 0.65 ? C("fff0d5") : C("f5ca87"),
              uv: [u * Math.cos(a), u * Math.sin(a)],
            };
          },
          { wrapV: true },
        );
      }
      const base = Geo.pose([frontX(0.69 / 0.86) - 0.015, 0.277, 0.69 * side], side * 0.297);
      oval(blackwork, [-0.007, 0, 0], [0.019, 0.025, 0.069], black, 11, 34, base);
      oval(amber, [0.005, 0, 0], [0.014, 0.016, 0.06], C("ff8a20"), 12, 36, base);
    }
    tailLights(parts);
    for (const side of [-1, 1]) {
      const tip = [-2.329, 0.185, side * 0.611];
      arc(silver, tip, [0, 0, 1], [0, 1, 0], 0.054, 0.0055, chrome);
      oval(blackwork, add(tip, [0.005, 0, 0]), [0.003, 0.05, 0.05], black, 8, 21);
      pipe(mesh, [add(tip, [0.006, 0, 0]), add(tip, [0.224, 0.022, 0])], 0.053, chrome, 14, 4);
    }
    line(paint, 68, (t) => add(bonnet(-2.221, (2 * t - 1) * 0.975), [0, 0.008, 0]), 0.013, lacquer, 10);
    // Small enamel shield on the bonnet.
    const crest = bonnet(2.237, 0);
    oval(silver, add(crest, [0, 0.003, 0]), [0.045, 0.006, 0.035], C("c7ae70"), 9, 20);
    oval(parts.get("enamel"), add(crest, [0, 0.009, 0]), [0.034, 0.004, 0.025], C("362e29"), 8, 16);
    plate(parts, 1, 2.394, 0.284);
  }

  function wheel(s, lod) {
    const bins = builders(lod),
      tyre = bins.get("rubber"),
      rim = bins.get("chrome"),
      metal = bins.get("brushed");
    const disk = bins.get("rotor"),
      spokes = bins.get("wheelAlloy"),
      dark = bins.get("plain");
    const polar = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z * s];
    function lathe(b, rows, c, n = 80) {
      b.surface(
        rows.length - 1,
        n,
        (u, v) => {
          const i = Math.round(u * (rows.length - 1)),
            [r, z] = rows[i],
            a = TAU * v;
          const prev = rows[Math.max(0, i - 1)],
            next = rows[Math.min(rows.length - 1, i + 1)];
          const dr = next[0] - prev[0],
            dz = next[1] - prev[1];
          return { p: polar(a, r, z), n: unit([Math.cos(a) * dz, Math.sin(a) * dz, -s * dr]), c, uv: [v, r] };
        },
        { wrapV: true },
      );
    }
    lathe(
      tyre,
      [
        [0.215, -0.097],
        [0.245, -0.119],
        [0.294, -0.127],
        [0.321, -0.122],
        [0.337, -0.113],
        [0.35, -0.091],
        [0.352, -0.071],
        [0.352, 0.071],
        [0.35, 0.091],
        [0.337, 0.113],
        [0.321, 0.122],
        [0.294, 0.127],
        [0.258, 0.125],
        [0.232, 0.119],
        [0.215, 0.103],
      ],
      rubber,
      100,
    );
    for (const r of [0.251, 0.255, 0.303, 0.325])
      arc(tyre, [0, 0, s * (r > 0.318 ? 0.121 : 0.126)], [1, 0, 0], [0, 1, 0], r, 0.00145, C("333638"), 88);
    // Rubber relief follows the sidewall curvature and rotates with the wheel.
    const lettering = {
      C: ["413000041545"],
      O: ["103041443514030110"],
      S: ["400002424505"],
      T: ["0040", "2025"],
      A: ["052045", "1333"],
      G: ["403010000515453322"],
      2: ["01103041420545"],
      4: ["3503" + "43", "3135"],
      5: ["4000023243443505"],
      R: ["05003041423202", "2245"],
      1: ["112025", "1535"],
      8: ["103041423212010010", "123243443515040312"],
      "/": ["0540"],
    };
    function emboss(word, mid, h) {
      const size = h / 5;
      [...word].forEach((ch, j) => {
        for (const str of lettering[ch] || []) {
          const points = [];
          for (let k = 0; k < str.length; k += 2) {
            const r = 0.281 + (2.5 - Number(str[k + 1])) * size;
            const a = mid - (s * ((j - (word.length - 1) / 2) * 7.4 + Number(str[k]) - 2) * size) / 0.281;
            points.push(polar(a, r, 0.1254 + 0.056 * (r - 0.258)));
          }
          pipe(tyre, points, h * 0.06, C("353739"), 5, points.length * 2);
        }
      });
    }
    emboss("COSTA GT", PI / 2, 0.02);
    emboss("245/45 R18", -PI / 2, 0.014);
    for (let k = 0; k < 78; k++) {
      const a = (TAU * k) / 78;
      for (const side of [-1, 1]) {
        const q = side * 0.09;
        face(
          tyre,
          [
            polar(a, 0.3522, 0.012 * side),
            polar(a + 0.052, 0.3522, 0.012 * side),
            polar(a + 0.087, 0.3506, q),
            polar(a + 0.037, 0.3506, q),
          ],
          C("292b2d"),
          [Math.cos(a), Math.sin(a), 0],
        );
      }
    }
    lathe(
      rim,
      [
        [0.211, -0.106],
        [0.237, -0.103],
        [0.238, 0.096],
        [0.235, 0.118],
        [0.229, 0.128],
        [0.222, 0.128],
        [0.218, 0.12],
        [0.206, 0.098],
        [0.202, 0.08],
      ],
      chrome,
      94,
    );
    lathe(
      metal,
      [
        [0.201, -0.072],
        [0.204, 0.071],
        [0.202, 0.091],
        [0.197, 0.088],
        [0.194, 0.06],
      ],
      C("525454"),
    );
    lathe(
      disk,
      [
        [0.006, 0.012],
        [0.183, 0.01],
        [0.189, 0.028],
        [0.183, 0.039],
        [0.068, 0.039],
        [0.06, 0.047],
      ],
      C("8d8982"),
    );
    for (let k = 0; k < 48; k++) {
      const a = (TAU * k) / 48;
      for (const [r, offset] of [
        [0.141, 0],
        [0.166, 0.026],
      ]) {
        const p = polar(a + offset, r, 0.04);
        face(
          dark,
          [0, 1, 2, 3, 4, 5].map((j) => add(p, polar((j * PI) / 3, 0.0045, 0))),
          graphite,
          [0, 0, s],
        );
      }
    }
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10;
      for (const side of [-1, 1]) {
        const p = polar(a + side * 0.065, 0.054, 0.099),
          q = polar(a + side * 0.14, 0.131, 0.115),
          t = polar(a + side * 0.219, 0.214, 0.089);
        const axis = unit([-Math.sin(a), Math.cos(a), 0]);
        const widths = [0.009, 0.008, 0.0065];
        const pairs = [p, q, t].map((c, i) => [add(c, mul(axis, -widths[i])), add(c, mul(axis, widths[i]))]);
        for (let i = 0; i < 2; i++) {
          const [a0, b0] = pairs[i],
            [a1, b1] = pairs[i + 1];
          const ridge = [0, 0, s * 0.0023],
            normal = [0.08 * Math.cos(a), 0.08 * Math.sin(a), s];
          const a2 = add(blend(a0, b0, 0.16), ridge),
            b2 = add(blend(a0, b0, 0.84), ridge);
          const a3 = add(blend(a1, b1, 0.16), ridge),
            b3 = add(blend(a1, b1, 0.84), ridge);
          face(spokes, [a2, b2, b3, a3], C("b79978"), unit(normal));
          face(spokes, [a0, a2, a3, a1], C("b2997c"), unit(sub(normal, mul(axis, 0.76))));
          face(spokes, [b2, b0, b1, b3], C("b2997c"), unit(add(normal, mul(axis, 0.76))));
          for (const [p0, p1, sign] of [
            [a0, a1, -1],
            [b0, b1, 1],
          ]) {
            face(
              metal,
              [p0, p1, add(p1, [0, 0, -s * 0.025]), add(p0, [0, 0, -s * 0.025])],
              C("655746"),
              mul(axis, sign),
            );
          }
        }
      }
      for (let q = 0; q < 3; q++)
        oval(rim, polar(a + q * 0.209, 0.212, 0.109), [0.0043, 0.0043, 0.0045], chrome, 5, 8);
    }
    lathe(
      spokes,
      [
        [0.001, 0.069],
        [0.069, 0.08],
        [0.073, 0.097],
        [0.064, 0.108],
        [0.024, 0.116],
        [0.001, 0.116],
      ],
      C("958371"),
      52,
    );
    for (let k = 0; k < 5; k++)
      oval(rim, polar((k * TAU) / 5, 0.045, 0.111), [0.008, 0.008, 0.009], C("555354"), 6, 8);
    arc(rim, [0, 0, s * 0.118], [1, 0, 0], [0, 1, 0], 0.027, 0.003, chrome, 32);
    oval(dark, [0, 0, 0.117 * s], [0.024, 0.024, 0.006], black, 9, 18);
    pipe(
      rim,
      [
        [0.012, 0.01, s * 0.124],
        [-0.011, 0.01, s * 0.124],
        [-0.011, -0.01, s * 0.124],
        [0.012, -0.01, s * 0.124],
      ],
      0.0024,
      C("dbc394"),
      6,
      12,
    );
    pipe(dark, [polar(0.32, 0.213, 0.104), polar(0.32, 0.205, 0.135)], 0.0046, black, 8, 2);
    oval(rim, polar(0.32, 0.205, 0.135), [0.005, 0.005, 0.006], chrome, 6, 9);
    return bins.finish();
  }
  // A fixed split casting over the disc. Dimensions below are millimetres in
  // radial, tangential and axial coordinates, independent of the spinning rim.
  function caliper(side, front) {
    const b = new Builder("caliper");
    const angle = front ? 0.135 : 0.08,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const at = (r, h, z) => {
      if (!front) h *= 0.81;
      return [(-r * c + h * s) * 0.001, (h * c + r * s) * 0.001, side * z * 0.001];
    };
    const lacquerRed = C("d72e1c"),
      edge = C("a42318"),
      dark = C("31191a");
    function cast(outline, z0, z1, bevel, color) {
      const centre = outline.reduce(
        (a, p) => [a[0] + p[0] / outline.length, a[1] + p[1] / outline.length],
        [0, 0],
      );
      const ring = (scale, z) =>
        outline.map(([x, y]) => at(mix(centre[0], x, scale), mix(centre[1], y, scale), z));
      const back = ring(1, z0),
        lip = ring(1, z1 - bevel),
        top = ring(1 - bevel * 0.023, z1);
      face(b, back, edge, [0, 0, -side]);
      for (let i = 0; i < top.length; i++) {
        const j = (i + 1) % top.length;
        face(b, [back[i], back[j], lip[j], lip[i]], edge);
        face(b, [lip[i], lip[j], top[j], top[i]], color);
      }
      face(b, top, color, [0, 0, side]);
    }
    const casting = [
      [101, -73],
      [113, -88],
      [149, -88],
      [172, -67],
      [185, -36],
      [185, 36],
      [172, 67],
      [149, 88],
      [113, 88],
      [101, 73],
    ];
    cast(casting, 40, 59, 3.8, lacquerRed);
    // Bridge over the outer edge and the two machined end pads.
    cast(
      [
        [190, -34],
        [193, -34],
        [193, 34],
        [190, 34],
      ],
      -12,
      54,
      0.65,
      edge,
    );
    cast(
      [
        [179, -33],
        [193, -33],
        [193, 33],
        [179, 33],
      ],
      42,
      56,
      1.5,
      edge,
    );
    for (const a of [-1, 1]) {
      const end = [
        [105, 44],
        [170, 44],
        [170, 58],
        [147, 82],
        [114, 82],
        [105, 74],
      ];
      cast(
        end.map(([x, y]) => [x, y * a]),
        57,
        64,
        2.4,
        C("ed3920"),
      );
      const bolt = (radius, z, tint) =>
        face(
          b,
          Array.from({ length: 6 }, (_, i) => {
            const u = (i * PI) / 3;
            return at(127 + radius * Math.cos(u), 63 * a + radius * Math.sin(u), z);
          }),
          tint,
          [0, 0, side],
        );
      bolt(6, 64.4, dark);
      bolt(4.2, 64.9, C("938779"));
      bolt(2, 65.3, graphite);
    }
    cast(
      [
        [106, -34],
        [115, -39],
        [173, -39],
        [180, -28],
        [180, 28],
        [173, 39],
        [115, 39],
        [106, 34],
      ],
      58,
      65,
      2.5,
      lacquerRed,
    );
    for (const y of [-12, 0, 12]) {
      face(
        b,
        [
          [126, y - 7],
          [160, y + 1],
          [160, y + 7],
          [126, y - 1],
        ].map(([r, t]) => at(r, t, 65.4)),
        C("e6d9ba"),
        [0, 0, side],
      );
    }
    return b.build();
  }
  // Rotating about a fixed attachment keeps the mirror foot seated and avoids
  // dragging the wheel openings sideways with roll about the ground plane.
  function pivotPose(pivot, up, pitch, roll) {
    const m = pose([0, 0, 0], 0, pitch, roll);
    const shift = sub(pivot, point(m, pivot));
    m[3] = shift[0]; m[7] = shift[1] + up; m[11] = shift[2];
    return m;
  }
  function bodyPose(st, ground = pose(st.p, st.yaw, st.pitch, st.bank)) {
    const { heave, pitch, roll } = st.ride;
    return compose(ground, pivotPose([cg, RADIUS, 0], heave, pitch, roll));
  }
  function create(lod = false) {
    const bins = builders(lod);
    body(bins);
    fascia(bins);
    interior(bins);
    const glass = glazing(bins),
      shell = bins.finish().concat(glass),
      wheels = [];
    const mirrors = [-1, 1].map(side => {
      const parts = builders(lod);
      wingMirror(parts, side);
      return { pivot: [0.534, 0.807, side * 0.84], parts: parts.finish() };
    });
    for (const x of AXLES)
      for (const side of [-1, 1]) {
        wheels.push({ x, side, parts: wheel(side,lod), brake: caliper(side, x > 0) });
      }
    function instances(st, place) {
      const ground = pose(st.p, st.yaw, st.pitch, st.bank);
      const sprung = bodyPose(st, ground);
      const wings = mirrors.map(({ parts, pivot }, i) => {
        const angle = st.ride.mirrors[i];
        const mount = compose(sprung, pivotPose(pivot, 0, angle * 0.45, angle * (i ? -1 : 1)));
        for (const mesh of parts) place(mesh, mount);
        return mount;
      });
      for (const m of shell) place(m, sprung);
      const up = [ground[1], ground[5], ground[9]];
      for (let i = 0; i < wheels.length; i++) {
        const { x, side, brake, parts } = wheels[i];
        const { height, loadedRadius, extra, steer } = st.ride.wheels[i];
        const base = compose(ground, pose([x, height, side * TRACK], steer));
        place(brake, base);
        const spin = compose(base, pose([0, 0, 0], 0, -((st.dist + extra) / RADIUS) % TAU));
        // Only rubber is deformed. Discs and spokes share the moving hub.
        for (const m of parts) place(m, spin, m.mat === "rubber" ? [...up, loadedRadius] : null);
      }
      return { sprung, wings };
    }
    return { instances, mirrorFrame, bodyPose };
  }
  globalThis.CostaGT = { create, RADIUS, AXLES, TRACK };
})();
