/* A closed road parameterized by lane distance and travel time. */
(() => {
  "use strict";
  const { clamp, mix, smooth, noise, unit, sub } = Geo;
  // Keep the painted race lanes fixed. The extra verge gives a sliding car
  // room to leave the lane before it reaches the guardrail or route markers.
  const edge=4.32,runoff=2.35,wall=5.225+runoff;
  const SEA = 0,
    LANE = -1.93;
  const courses = [
    {name:"Zatoka", surface:"Asfalt", start:285, grip:1, bonus:22, sun:[-.481,.102,-.877],
      terrain:(x,z)=>6.04+.28*Math.sin(.014*x)+.21*Math.sin(.019*z-.008*x)},
    {name:"Bór Północy",forest:true,surface:"Ziemia",start:112,grip:.84,bonus:24,sun:[-.66,.51,-.52],
      terrain:(x,z)=>13+3.45*Math.sin(.022*x+.007*z)+2.6*Math.cos(.027*z-.011*x),
      points:[[-270,-25],[-210,-57],[-140,-63],[-80,-47],[-25,-54],[28,-117],[80,-137],[123,-115],[138,-58],
        [192,-34],[255,-56],[295,-36],[304,19],[276,65],[203,90],[163,138],[97,158],[33,133],[-19,81],
        [-86,80],[-130,125],[-181,142],[-259,122],[-300,78],[-302,21]]},
    {name:"Czerwony Kanion",surface:"Piasek",start:131,grip:.78,bonus:26,sun:[.49,.68,-.54],
      terrain:(x,z)=>11+2.67*Math.sin(.013*x-.018*z)+1.84*Math.cos(.029*x+.023*z),
      points:[[-340,-27],[-289,-77],[-188,-97],[-99,-97],[-20,-79],[45,-29],[111,-42],[162,-120],
        [225,-150],[286,-133],[330,-61],[312,22],[231,73],[140,80],[43,135],[-52,156],[-123,122],
        [-136,61],[-187,32],[-236,68],[-280,106],[-340,96],[-366,34]]},
    {name:"Przełęcz Orłów",forest:true,surface:"Asfalt górski",start:131,grip:.95,bonus:28,sun:[.22,.45,-.93],
      terrain:(x,z)=>42+.106*x+5.4*Math.sin(.016*z+.009*x)+1.6*Math.cos(.023*x),
      points:[[-296,-88],[-245,-131],[-162,-149],[-63,-139],[50,-153],[165,-146],[259,-122],[304,-82],
        [285,-41],[222,-32],[138,-65],[80,-52],[65,-13],[104,16],[210,36],[267,78],[247,130],
        [167,160],[97,130],[28,61],[-38,50],[-102,105],[-163,155],[-242,163],[-295,122],[-278,78],
        [-223,57],[-139,44],[-102,3],[-128,-36],[-214,-24],[-279,-38]]},
    // Lake on the outside of the clockwise lap. The gentle grade stays continuous over the bridge.
    {name:"Jezioro Lume",surface:"Asfalt",start:101,grip:.98,bonus:26,sun:[.79,.50,-.36],
      trial:true,forest:true,showcase:365,
      terrain:(x,z)=>22.6+.043*z+2.55*Math.sin(x*.013+z*.006)+2.48*Math.cos(z*.019-x*.01),
      points:[[-295,-19],[-261,-70],[-188,-117],[-122,-153],[-67,-145],[-11,-111],[38,-122],
        [91,-175],[164,-182],[245,-133],[292,-87],[278,-39],[197,5],[185,50],[238,93],
        [266,163],[221,208],[143,211],[62,192],[-21,179],[-98,187],[-170,196],
        [-221,163],[-202,108],[-140,73],[-128,37],[-181,22],[-252,45],[-292,29]]}
  ];
  const id=globalThis.routeId || 0;
  const course=courses[id], terrain=course.terrain;
  const surface = (x, z, offset) => terrain(x, z) + 0.028 * (1 - (offset / 5.3) ** 2);
  // Over the bay, then a long return behind the headland.
  const points = course.points || [
    [-333, 62],
    [-309, 5],
    [-261, -14],
    [-211, -9],
    [-159, 0],
    [-107, -5],
    [-50, -13],
    [0, -9],
    [55, 4],
    [109, 2],
    [151, -14],
    [187, -33],
    [227, -33],
    [266, -3],
    [291, 42],
    [289, 86],
    [267, 123],
    [231, 146],
    [164, 157],
    [97, 148],
    [32, 134],
    [-36, 146],
    [-110, 170],
    [-181, 173],
    [-253, 153],
    [-309, 121],
  ];
  const N = 4096;
  function curve(u) {
    u = ((u % 1) + 1) % 1;
    const q = u * points.length,
      i = Math.floor(q),
      t = q - i,
      n = points.length;
    const a = points[(i + n - 1) % n],
      b = points[i],
      c = points[(i + 1) % n],
      d = points[(i + 2) % n];
    return b.map(
      (v, k) =>
        0.5 *
        (2 * v +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t +
          (-a[k] + 3 * v - 3 * c[k] + d[k]) * t * t * t),
    );
  }
  function road(u, side = 0) {
    const p = curve(u),
      a = curve(u - 0.00012),
      b = curve(u + 0.00012),
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz);
    const x = p[0] - (dz / l) * side,
      z = p[1] + (dx / l) * side;
    return [x, surface(x, z, side), z];
  }
  const lane = [],
    meters = new Float64Array(N + 1),
    times = new Float64Array(N + 1),
    curv = new Float64Array(N + 1),
    velocity = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    lane[i] = road(i / N, LANE);
    if (i) meters[i] = meters[i - 1] + Math.hypot(...sub(lane[i], lane[i - 1]));
  }
  for (let i = 0; i <= N; i++) {
    const a = lane[(i - 3 + N) % N],
      b = lane[i],
      c = lane[(i + 3) % N],
      ax = b[0] - a[0],
      az = b[2] - a[2],
      bx = c[0] - b[0],
      bz = c[2] - b[2];
    curv[i] =
      (2 * (ax * bz - az * bx)) /
      (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(c[0] - a[0], c[2] - a[2]) || 1);
    velocity[i] = clamp(Math.sqrt(4.6 / (Math.abs(curv[i]) + 0.00055)), 12, 22.8);
  }
  // Limit acceleration and braking across the lap seam as well as within the lap.
  for (let pass = 0; pass < 3; pass++) {
    velocity[0] = Math.min(velocity[0], velocity[N]);
    for (let i = 1; i <= N; i++)
      velocity[i] = Math.min(
        velocity[i],
        Math.sqrt(velocity[i - 1] ** 2 + 2 * 2.15 * (meters[i] - meters[i - 1])),
      );
    velocity[N] = Math.min(velocity[N], velocity[0]);
    for (let i = N - 1; i >= 0; i--)
      velocity[i] = Math.min(
        velocity[i],
        Math.sqrt(velocity[i + 1] ** 2 + 2 * 3.4 * (meters[i + 1] - meters[i])),
      );
  }
  for (let i = 1; i <= N; i++)
    times[i] = times[i - 1] + (2 * (meters[i] - meters[i - 1])) / (velocity[i] + velocity[i - 1]);
  function locate(table, value) {
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (table[mid] <= value) lo = mid;
      else hi = mid;
    }
    return [lo, clamp((value - table[lo]) / (table[lo + 1] - table[lo]))];
  }
  const start = times[Math.floor((N * 4) / points.length)],
    lap = times[N],
    length = meters[N];
  // Coordinates in the road frame: +X forward, +Y up, +Z across the car.
  // The rendered pavement and the four contact patches share this periodic profile.
  const AXLES = [-1.355, 1.305], TRACK = 0.859, RADIUS = 0.352;
  const slabs = Math.round(length * 0.102), slab = length / slabs;
  // Rounded crests, measured from the start line. The verge meets the original forest floor.
  const crests = id===1 ? [[99,8.9,.26],[493,8.3,.29],[814,8.6,.24],[1146,9.1,.30],[1525,8.2,.25]] : [];
  function hump(s,d=0) {
    if(!crests.length)return 0;
    const x=(s%length+length)%length;
    for(const [center,half,height] of crests){
      const u=(x-center)/half;
      if(Math.abs(u)<1)return .5*height*(1+Math.cos(Math.PI*u))*(1-smooth(3.5,6.7,Math.abs(d)));
    }
    return 0;
  }
  function relief(s, d) {
    const t = 2 * Math.PI * s / length;
    const seam = Math.floor(s / slab);
    const gap = Math.abs(s - (seam + 0.5) * slab);
    const lip = id!==1 && id!==2 && gap < 0.29
      ? (seam % 4 === 1 ? 0.007 : 0.0026) * (1 + 0.18 * Math.sin(2.2 * d)) * smooth(0.29, 0.02, gap)
      : 0;
    const rut=(id===1||id===2)? .009*Math.sin(187*t+d*.72)+.003*Math.sin(309*t-d*.5):0;
    return rut + lip + 0.0048 * Math.sin(97 * t + 0.22 * d)
      + 0.0028 * Math.sin(166 * t + 0.76 * d + 2.2)
      + 0.0016 * Math.sin(347 * t - 0.58 * d + 0.45 * Math.sin(27 * t));
  }
  // Project each hub onto the lane arc rather than sampling at the car centre.
  function patchHeight(s, k, x, z) {
    const ds = x / (1 - k * z);
    return relief(s + ds, LANE + z - 0.5 * k * x * ds) - 0.028 * (z / 5.3) ** 2;
  }

  // Seven vertical degrees of freedom about static equilibrium. Tuned GT parameters
  // in kg, m, s, N. Position order is rear-/rear+/front-/front+ for the wheels.
  const mass = 1320, unsprung = 41, cg = 0.075, tyreK = 224000;
  const corners = AXLES.flatMap((x, axle) => [-TRACK, TRACK].map(z => {
    const load = Math.abs(AXLES[1 - axle] - cg) / (AXLES[1] - AXLES[0]);
    return { x, z, arm: x - cg, spring: axle ? 35600 : 32400,
      damper: axle ? 2520 : 2320, bar: axle ? 6600 : 5100,
      sag: (0.5 * mass * load + unsprung) * 9.81 / tyreK };
  }));
  // Integrate the four rolling distances. The outside wheels cover more ground
  // and the front wheels take a slightly longer arc than the rear ones.
  const wheelbase = AXLES[1] - AXLES[0];
  const arcScale = (c, k) => Math.hypot(1 - c.z * k, c.x > 0 ? wheelbase * k : 0);
  // Keep st.dist as the common travel control, including for a manual scrub.
  const arcOffsets = corners.map(c => {
    const arc = new Float64Array(N + 1);
    let scale = arcScale(c, curv[0]);
    for (let i = 1; i <= N; i++) {
      const next = arcScale(c, curv[i]);
      arc[i] = arc[i - 1] + (meters[i] - meters[i - 1]) * (0.5 * (scale + next) - 1);
      scale = next;
    }
    return arc;
  });
  const ticks = Math.ceil(lap * 240), dt = lap / ticks, stride = 10;
  let motion;
  // Cache one warmed-up lap. Seeking, pausing and rendering out of order across
  // a camera cut must give the same pose as continuous playback at any refresh rate.
  function integrateLap() {
    const table = new Float32Array(ticks * stride);
    const hubs = new Float64Array(4), rates = new Float64Array(4);
    const roadY = new Float64Array(4), travel = new Float64Array(4);
    let y = 0, pitch = 0, roll = 0, vy = 0, vp = 0, vr = 0, camera = 0;
    const flex = [0, 0], flexRate = [0, 0];
    for (let frame = -Math.ceil(5 / dt); frame < ticks; frame++) {
      const t = frame * dt + (frame < 0 ? lap : 0);
      const [i, f] = locate(times, t);
      const s = mix(meters[i], meters[i + 1], f), k = mix(curv[i], curv[i + 1], f);
      const v = mix(velocity[i], velocity[i + 1], f);
      const ax = (velocity[i + 1] - velocity[i]) / (times[i + 1] - times[i]);
      // Positive pitch lifts the nose. Positive roll lowers the +Z side.
      let lift = 0, nose = mass * 0.54 * ax, lean = -mass * 0.435 * k * v * v;
      const base = frame * stride;
      if (frame >= 0) {
        table[base] = y;
        table[base + 1] = pitch;
        table[base + 2] = roll;
        table[base + 3] = camera;
        table[base + 4] = flex[0];
        table[base + 5] = flex[1];
      }
      for (let j = 0; j < 4; j++) {
        const c = corners[j];
        travel[j] = hubs[j] - (y + c.arm * pitch - c.z * roll);
        if (frame >= 0) table[base + 6 + j] = hubs[j];
      }
      for (let j = 0; j < 4; j++) {
        const c = corners[j], u = travel[j];
        const dy = rates[j] - (vy + c.arm * vp - c.z * vr);
        const stop = 220000 * Math.max(0, u - 0.029) - 145000 * Math.max(0, -u - 0.048);
        const force = c.spring * u + c.damper * dy + c.bar * (u - travel[j ^ 1]) + stop;
        lift += force;
        nose += force * c.arm;
        lean -= force * c.z;
        const h = patchHeight(s, k, c.x, c.z);
        const tyre = Math.max(-tyreK * c.sag, tyreK * (h - hubs[j]) + 160 * ((h - roadY[j]) / dt - rates[j]));
        roadY[j] = h;
        rates[j] += dt * (tyre - force) / unsprung;
        hubs[j] += dt * rates[j];
        if (j >= 2) {
          // A short, damped angular response of the mirror stalk on this side.
          const side = j - 2;
          flexRate[side] += dt * (0.255 * (tyre - force) / unsprung - 41 * flexRate[side] - 2740 * flex[side]);
          flex[side] += dt * flexRate[side];
        }
      }
      vy += dt * lift / mass;
      vp += dt * nose / 2140;
      vr += dt * lean / 581;
      y += dt * vy;
      pitch += dt * vp;
      roll += dt * vr;
      camera += dt * 12 * (y + 0.61 * pitch - camera);
    }
    return table;
  }
  function suspension(local, s, k, turn, segment, fraction) {
    if (!motion) motion = integrateLap();
    const phase = local / dt, tick = Math.floor(phase), a = (tick % ticks) * stride, b = ((tick + 1) % ticks) * stride;
    const read = index => mix(motion[a + index], motion[b + index], phase - tick);
    const wheels = corners.map((c, i) => {
      const height = RADIUS - c.sag + read(6 + i);
      const contact = patchHeight(s, k, c.x, c.z);
      const arc = arcOffsets[i];
      const extra = turn * arc[N] + mix(arc[segment], arc[segment + 1], fraction);
      const steer = c.x > 0 ? Math.atan2(wheelbase * k, 1 - c.z * k) : 0;
      return { height, contact, loadedRadius: Math.min(RADIUS, height - contact), extra, steer };
    });
    return { heave: read(0), pitch: read(1), roll: read(2), camera: read(3),
      mirrors: [read(4), read(5)], wheels };
  }
  function state(t) {
    const absolute = t + start,
      turn = Math.floor(absolute / lap),
      local = absolute - turn * lap,
      [i, f] = locate(times, local),
      u = (i + f) / N;
    const p = road(u, LANE),
      before = road(u - 0.00045, LANE),
      after = road(u + 0.00045, LANE),
      dir = unit(sub(after, before));
    const yaw = Math.atan2(dir[2], dir[0]),
      pitch = Math.asin(dir[1]),
      k = mix(curv[i], curv[i + 1], f),
      speed = mix(velocity[i], velocity[i + 1], f);
    const left = road(u, LANE - 0.7),
      right = road(u, LANE + 0.7);
    const distance = mix(meters[i], meters[i + 1], f);
    const ride = suspension(local, distance, k, turn, i, f);
    return {
      p,
      yaw,
      pitch,
      bank: -Math.atan2(right[1] - left[1], 1.4),
      bend: k,
      speed,
      steer: Math.atan(wheelbase * k),
      ride, roll: ride.roll,
      dist: turn * length + distance,
      u,
    };
  }
  const atMeter = (s, offset = 0) => {
    const value = ((s % length) + length) % length,
      [i, f] = locate(meters, value);
    const pt=road((i + f) / N, offset);
    if(crests.length)pt[1]+=hump(value-course.start,offset);
    return pt;
  };
  function roadDistance(x, z) {
    let best = Infinity;
    for (let i = 0; i < N; i += 3) {
      const dx = x - lane[i][0],
        dz = z - lane[i][2];
      best = Math.min(best, dx * dx + dz * dz);
    }
    return Math.sqrt(best);
  }
  globalThis.CoastTrack = {
    id,course,courses,state,edge,runoff,wall,
    road,
    atMeter,
    relief, hump, crests, slab, AXLES, TRACK, RADIUS, cg,
    terrain,
    surface,
    roadDistance,
    lap,
    length,
    LANE,
    SEA,
  };
})();
