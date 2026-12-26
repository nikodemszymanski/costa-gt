"use strict";
// Reference tests for this car. Recalibrate coordinates and counts for a different body.
const assert = require("node:assert/strict");
for (const n of ["geometria", "bryly", "trasa", "nadwozie", "kamera"]) require("./src/" + n + ".js");
// The two edges of the chrome inlay must meet the rubber all the way round.
// Check the finished meshes in car space, including the seam of the sweep.
function checkWindowBelt(rubber, chrome) {
  const key = (v, i) => [v[i], v[i + 1], v[i + 2]].join(",");
  const seal = new Set();
  for (let i = 0; i < rubber.length; i += Geo.STRIDE) {
    if (rubber[i + 1] < 0.78 || rubber[i + 1] > 0.98 || Math.abs(rubber[i + 2]) > 0.92) continue;
    if (rubber[i + 10] === 0 || rubber[i + 10] === 1) seal.add(key(rubber, i));
  }
  const edges = [[], []];
  for (let i = 0; i < chrome.length; i += Geo.STRIDE) {
    const side = chrome[i + 10];
    if ((side === 0 || side === 1) && seal.has(key(chrome, i))) {
      edges[side].push(chrome.subarray(i, i + 3));
    }
  }
  for (const edge of edges) {
    assert(edge.length > 1, "Missing chrome and rubber joint");
    assert.deepEqual(edge[0], edge.at(-1), "Open window surround");
    const steps = edge.slice(1).map((p, i) => Geo.sub(p, edge[i]));
    const lengths = steps.map((step) => Math.hypot(...step));
    assert(lengths.reduce((a, b) => a + b, 0) > 8, "Trim does not go around the cabin");
    assert(Math.max(...lengths) < 0.03, "Gap between the chrome and the seal");
    const dirs = steps.map(Geo.unit);
    dirs.forEach((v, i) => assert(Geo.dot(v, dirs[(i + 1) % dirs.length]) > 0.96, "Kink in window trim"));
  }
  console.log("Both chrome edges meet the rubber around all four window corners");
}

function checkTailLights({ tailLamp, chrome, paint }) {
  const lip = [], bezel = new Set(), lights = new Set();
  for (let i = 0; i < paint.length; i += Geo.STRIDE) {
    if (paint[i] < -2.14 && paint[i + 1] > 0.68 && paint[i + 1] < 0.77) {
      lip.push([paint[i], paint[i + 2]]);
    }
  }
  for (let i = 0; i < chrome.length; i += Geo.STRIDE) {
    if (chrome[i] < -2.14 && chrome[i + 1] > 0.5) bezel.add(chrome.subarray(i, i + 3).join(","));
  }
  for (let i = 0; i < tailLamp.length; i += Geo.STRIDE) {
    const z = tailLamp[i + 2];
    // At the same lateral position the painted lip must stand proud of
    // the entire lens, also at the corners where the back curves sharply.
    assert(lip.some(([x, w]) => Math.abs(z - w) < 0.007 && x < tailLamp[i]), "Protruding tail lens");
    const radius = Math.hypot(tailLamp[i + 9], tailLamp[i + 10]);
    if (radius < 0.0819) continue;
    assert(bezel.has(tailLamp.subarray(i, i + 3).join(",")), "Unseated tail-lamp rim");
    lights.add(Math.sign(z) * (Math.abs(z) > 0.622 ? 2 : 1));
  }
  assert.equal(lights.size, 4);
  console.log("All four rear lenses meet their bezels inside the bodywork");
}

function checkCar() {
  const car = CostaGT.create(),
    st = CoastTrack.state(0);
  const fixed = new Map(),
    rotors = new Map();
  const joints = [[], []],
    seam = Geo.color("130f10");
  const shell = new Map();
  let bodyPose;
  car.instances(st, (mesh, model) => {
    assert(mesh.v.every(Number.isFinite), "Nonfinite position, normal or colour in " + mesh.mat);
    if (mesh.mat === "caliper") fixed.set(mesh, model);
    if (mesh.mat === "rotor") rotors.set(mesh, model);
    // Wheels have their own plain and chrome meshes in wheel space.
    if (mesh.mat === "paint") bodyPose = model;
    if (!shell.has(model)) shell.set(model, {});
    shell.get(model)[mesh.mat] = mesh.v;
    if (mesh.mat !== "plain") return;
    // Sample one point per ring of the door seam below the vertical flanks.
    const v = mesh.v;
    for (let i = 0; i < v.length; i += Geo.STRIDE) {
      if (v[i + 1] > 0.35 || v[i + 10] !== 0 || !seam.every((c, k) => Math.abs(v[i + 6 + k] - c) < 1e-5))
        continue;
      joints[+(v[i + 2] > 0)].push([v[i], v[i + 1]]);
    }
  });
  const body = shell.get(bodyPose);
  checkWindowBelt(body.plain, body.chrome);
  checkTailLights(body);
  for (const joint of joints) {
    assert(joint.length > 10 && joint[0][0] < -0.75 && joint.at(-1)[0] > 0.6, "Missing lower door corners");
    const floor = Math.min(...joint.map((p) => p[1]));
    joint.forEach(([x, y], i) => {
      if (i) assert(x >= joint[i - 1][0] - 0.0005, "Door seam doubles back");
      if (Math.abs(x) < 0.51) assert(y - floor < 0.001, "Uneven door sill");
    });
  }
  assert.equal(fixed.size, 4);
  assert.equal(rotors.size, 4);
  car.instances({ ...st, dist: st.dist + 0.29 }, (mesh, model) => {
    if (fixed.has(mesh)) assert.deepEqual(model, fixed.get(mesh), "A caliper spun with a wheel");
    if (rotors.has(mesh)) assert.notDeepEqual(model, rotors.get(mesh), "Wheel rotation missing");
  });
  for (const s of [-1, 1]) {
    const { center, normal, up, across } = car.mirrorFrame(s);
    assert(center[2] * s > 1 && normal[0] < -0.9);
    assert(Math.abs(Geo.dot(normal, up)) + Math.abs(Geo.dot(normal, across)) < 1e-6);
  }
  console.log("Both door seams, mirror axes and all four wheel assemblies OK");
}

function checkZoom() {
  const { Rig } = DriveCamera;
  const length = (a, b) => Math.hypot(...Geo.sub(a, b));
  const samples = [
    // Azimuth, elevation, centre of interest, closest acceptable distance.
    [0, 0, [0, 0, 0], 2.49],
    [Math.PI, 0, [0, 0, 0], 2.56],
    [Math.PI / 2, 0, [0, 0, 0], 1.02],
    [-Math.PI / 2, 0, [0.4, 0.258, 0], 1.28],
    [0, Math.PI / 2, [-0.35, 0, 0], 0.74],
    [0, -Math.PI / 2, [-0.35, 0, 0], 0.68],
    [Math.PI / 2, 0, [1.235, -0.32, -3], 4.12],
  ];
  for (const time of [0, 3.4, 17.2, 34, 51.2, 66.7]) {
    const st = CoastTrack.state(time);
    for (const [azimuth, elevation, pan, min] of samples) {
      const pivot = DriveCamera.focus(st, pan);
      for (const mode of ["orbit", "free"]) {
        const rig = new Rig({ azimuth, elevation, pan, radius: 8 });
        rig.modeTo(mode, st);
        for (let i = 0; i < 5; i++) rig.zoom(-40, st);
        const before = rig.view(st);
        const distance = Geo.dot(Geo.sub(pivot, before.eye), before.forward);
        assert(
          distance >= min && distance < min + 0.55,
          "Zoom crossed the body or stopped too early: " + distance,
        );
        rig.update(0.2, { side: 0, lift: 0, ahead: 1, fast: true }, st);
        assert(length(before.eye, rig.view(st).eye) < 1e-4);
        rig.zoom(0.05, st);
        assert(
          length(rig.view(st).eye, pivot) > distance + 0.01,
          "Zoom out should respond on the first step",
        );
      }
    }
    // A ray that misses the car must stay free, even when aimed close to it.
    const high = new Rig({ azimuth: 0, elevation: 0, pan: [0, 3, 0], radius: 7 });
    high.modeTo("free", st);
    const eye = high.eye;
    high.zoom(-2, st);
    assert(Math.abs(length(high.eye, eye) - 12) < 1e-6);
  }
  console.log("Wheel, keyboard, panned and free-flight zoom limits OK");
}

checkCar();
checkZoom();
