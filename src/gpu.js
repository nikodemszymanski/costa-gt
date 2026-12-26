/* An independent WebGL 2 backend for the same meshes, poses, track and camera as the CPU engine. */
(() => {
  "use strict";
  const { dot, cross, unit, sub, add, mul, point } = Geo;
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const sun = unit(CoastTrack.course.sun);
  const faceAxes = [
    [
      [1, 0, 0],
      [0, 0, -1],
      [0, -1, 0],
    ],
    [
      [-1, 0, 0],
      [0, 0, 1],
      [0, -1, 0],
    ],
    [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, -1],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, -1, 0],
    ],
    [
      [0, 0, -1],
      [-1, 0, 0],
      [0, -1, 0],
    ],
  ];
  function matrixFromPose(m) {
    return new Float32Array([
      m[0],
      m[4],
      m[8],
      0,
      m[1],
      m[5],
      m[9],
      0,
      m[2],
      m[6],
      m[10],
      0,
      m[3],
      m[7],
      m[11],
      1,
    ]);
  }
  function invertPose(m) {
    const t = [m[3], m[7], m[11]],
      r = [m[0], m[4], m[8]],
      u = [m[1], m[5], m[9]],
      f = [m[2], m[6], m[10]];
    return [...r, -dot(r, t), ...u, -dot(u, t), ...f, -dot(f, t)];
  }
  function viewMatrix(v, tx, ty, near, far, ortho = false) {
    const r = v.right,
      u = v.up,
      f = v.forward,
      e = v.eye;
    const z = ortho ? 2 / (far - near) : (far + near) / (far - near);
    const offset = ortho ? -(far + near) / (far - near) : (-2 * far * near) / (far - near);
    return new Float32Array([
      r[0] / tx,
      u[0] / ty,
      z * f[0],
      ortho ? 0 : f[0],
      r[1] / tx,
      u[1] / ty,
      z * f[1],
      ortho ? 0 : f[1],
      r[2] / tx,
      u[2] / ty,
      z * f[2],
      ortho ? 0 : f[2],
      -dot(r, e) / tx,
      -dot(u, e) / ty,
      offset - z * dot(f, e),
      ortho ? 1 : -dot(f, e),
    ]);
  }
  function planes(m) {
    const result = [];
    for (let i = 0; i < 3; i++)
      for (const sign of [-1, 1]) {
        const p = [
          m[3] + sign * m[i],
          m[7] + sign * m[4 + i],
          m[11] + sign * m[8 + i],
          m[15] + sign * m[12 + i],
        ];
        const length = Math.hypot(p[0], p[1], p[2]);
        result.push(p.map((x) => x / length));
      }
    return result;
  }
  function visible(b, frustum) {
    for (const p of frustum) if (p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + p[3] < -b[3]) return false;
    return true;
  }
  function lightMatrix(center, span, depth, res) {
    const f = mul(sun, -1),
      r = unit(cross(f, [0, 1, 0])),
      u = cross(r, f),
      step = (2 * span) / res;
    const snap = (v) => Math.round(v / step) * step - v;
    const c = add(add(center, mul(r, snap(dot(r, center)))), mul(u, snap(dot(u, center))));
    return viewMatrix(
      { eye: add(c, mul(sun, depth * 0.5)), right: r, up: u, forward: f },
      span,
      span,
      0.1,
      depth,
      true,
    );
  }
  function mirrorView(view, normal, anchor) {
    const reflect = (v) => sub(v, mul(normal, 2 * dot(v, normal)));
    return {
      eye: add(anchor, reflect(sub(view.eye, anchor))),
      right: reflect(view.right),
      up: reflect(view.up),
      forward: reflect(view.forward),
    };
  }
  function wingCamera(car, cars, view, frustum, width, lens) {
    const side = Math.sign(point(invertPose(cars.body), view.eye)[2]) || 1;
    const body = cars.wings[side > 0 ? 1 : 0];
    const frame = car.mirrorFrame(side);
    const center = point(body, frame.center);
    if (!visible([...center, 0.12], frustum)) return null;
    const offset = sub(view.eye, center),
      range = Math.max(0.06, Math.hypot(...offset));
    const pixels = (width * 0.1) / (lens * range);
    if (pixels < 24) return null;
    const normal = unit(sub(point(body, add(frame.center, frame.normal)), center));
    const towards = unit(offset),
      incidence = dot(normal, towards);
    if (incidence < 0.035) return null;
    const forward = sub(mul(normal, 2 * incidence), towards);
    const right = unit(cross(forward, Math.abs(forward[1]) < 0.995 ? [0, 1, 0] : [1, 0, 0]));
    const up = cross(right, forward);
    const reverse = { eye: center, forward, right, up };
    const tx = 0.31 + 0.16 / range,
      ty = 0.19 + 0.079 / range;
    return {
      view: reverse,
      tx,
      ty,
      vp: viewMatrix(reverse, tx, ty, 0.055, 1200),
      strength: side * Geo.smooth(24, 55, pixels) * Geo.smooth(0.035, 0.21, incidence),
    };
  }
  const materials = {
    paint: 1,
    enamel: 2,
    chrome: 3,
    brushed: 4,
    glass: 5,
    lens: 6,
    tailLamp: 7,
    road: 8,
    deck: 9,
    mountain: 10,
    plain: 11,
    rail: 12,
    reflector: 13,
    concrete: 14,
    cement: 15,
    litWindows: 16,
    steelwork: 17,
    lights: 18,
    amber: 19,
    rubber: 20,
    cabin: 21,
    leather: 22,
    wheelAlloy: 23,
    rotor: 24,
    number: 25,
    boat: 26,
    badge: 27,
    caliper: 28,
    mirrorGlass: 29,
    crag:30,soil:31,looseRock:32,fur:33,summit:34,debris:35,foothill:31,village:36,
  };
  function material(m) {
    if (!materials[m.mat]) throw Error("Nieznany materiał " + m.mat);
    return materials[m.mat];
  }
  // Width/height multipliers and total pixel limits are independent of the HUD.
  // The default outside the game (offline shots and comparisons) stays unchanged.
  const profiles = {
    low:    { scale:.65, pixels: 921600, touch: 460800, shadow: 768, msaa:0, mirror:.34, sea:0,   rt:0,      fx:0 },
    medium: { scale:.84, pixels:1600000, touch: 840000, shadow:1280, msaa:2, mirror:.52, sea:.30, rt:0,      fx:1 },
    high:   { scale:1,   pixels:2304000, touch:1310720, shadow:2048, msaa:4, mirror:.75, sea:.47, rt:400000, fx:2 },
    ultra:  { scale:1.2, pixels:4096000, touch:2073600, shadow:3072, msaa:4, mirror:1,   sea:.66, rt:800000, fx:2 },
  };
  function create(canvas, { capture = false, deferRT = false } = {}) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: capture,
      powerPreference: "high-performance",
    });
    if (!gl) throw Error("WebGL 2 jest niedostępny.");
    const resources = new Map(),
      gpuMeshes = new WeakMap();
    function make(type, ...args) {
      const obj = gl["create" + type](...args);
      if (!obj) throw Error("Brak pamięci na obraz 3D.");
      if (!resources.has(type)) resources.set(type, new Set());
      resources.get(type).add(obj);
      return obj;
    }
    function drop(type, obj) {
      if (obj && resources.get(type)?.delete(obj)) gl["delete" + type](obj);
    }
    function dispose() {
      for (const [type, items] of resources) for (const obj of items) drop(type, obj);
    }
    try {
      const hd = !!gl.getExtension("EXT_color_buffer_float");
      const format = hd ? gl.RGBA16F : gl.RGBA8;
      const anis = gl.getExtension("EXT_texture_filter_anisotropic");
      function program(vs, fs) {
        const p = make("Program");
        for (const [type, source] of [
          [gl.VERTEX_SHADER, vs],
          [gl.FRAGMENT_SHADER, fs],
        ]) {
          const s = make("Shader", type);
          gl.shaderSource(s, source);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
          gl.attachShader(p, s);
          drop("Shader", s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
        const u = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
          const name = gl.getActiveUniform(p, i).name;
          u[name] = gl.getUniformLocation(p, name);
        }
        return { p, u };
      }
      const S = CoastShadersHD;
      const rays = { available: false, enabled: false, triangles: 0 };
      const programs = {
        sky: program(S.screen, S.sky),
        back: program(S.screen, S.background),
        depth: program(S.depth, S.depthFragment),
        probe: program(S.geometry, S.probe),
        lit: program(S.geometry, S.lighting),
        post: program(S.screen, S.post),
      };
      const rectVAO = make("VertexArray");
      const mud=CoastTrack.id===1?Mud.create(gl,program,make,bind):null;
      const drawBonuses=BonusArt.create(gl,program,make,bind,rectVAO);
      function bind(unit, target, tex) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(target, tex);
      }
      function texParams(type, min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
        gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, min);
        gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, mag);
        gl.texParameteri(type, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(type, gl.TEXTURE_WRAP_T, wrap);
        if (type === gl.TEXTURE_CUBE_MAP) gl.texParameteri(type, gl.TEXTURE_WRAP_R, wrap);
      }
      function checked() {
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error("Niekompletny bufor obrazu (" + status + ").");
      }
      function depthBuffer(w, h, samples = 0) {
        const rb = make("Renderbuffer");
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        return rb;
      }
      function shadowTarget(size) {
        const tex = make("Texture"),
          fb = make("Framebuffer");
        bind(0, gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
        texParams(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
        gl.drawBuffers([gl.NONE]);
        gl.readBuffer(gl.NONE);
        checked();
        return { tex, fb, size };
      }
      function cube(size, withDepth) {
        const tex = make("Texture"),
          fb = make("Framebuffer");
        bind(2, gl.TEXTURE_CUBE_MAP, tex);
        gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.floor(Math.log2(size)) + 1, format, size, size);
        texParams(gl.TEXTURE_CUBE_MAP, gl.LINEAR_MIPMAP_LINEAR);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        const depth = withDepth ? depthBuffer(size, size) : null;
        return { tex, fb, size, depth };
      }
      function surface(w, h, mip, samples = 0, readDepth = mip) {
        const tex = make("Texture"),
          fb = make("Framebuffer"),
          levels = mip ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1;
        bind(0, gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
        texParams(gl.TEXTURE_2D, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        let renderFB = fb,
          color = null,
          z = null,
          depthTex = null;
        if (readDepth) {
          depthTex = make("Texture");
          bind(7, gl.TEXTURE_2D, depthTex);
          gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
          texParams(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
        }
        if (samples) {
          checked();
          renderFB = make("Framebuffer");
          gl.bindFramebuffer(gl.FRAMEBUFFER, renderFB);
          color = make("Renderbuffer");
          gl.bindRenderbuffer(gl.RENDERBUFFER, color);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
        }
        if (samples || !depthTex) z = depthBuffer(w, h, samples);
        checked();
        return {
          w,
          h,
          tex,
          fb,
          renderFB,
          depthTex,
          dispose() {
            drop("Texture", tex);
            drop("Texture", depthTex);
            drop("Renderbuffer", z);
            drop("Renderbuffer", color);
            if (renderFB !== fb) drop("Framebuffer", renderFB);
            drop("Framebuffer", fb);
          },
        };
      }
      function upload(m) {
        if (gpuMeshes.has(m)) return gpuMeshes.get(m);
        const vao = make("VertexArray");
        gl.bindVertexArray(vao);
        const v = make("Buffer");
        gl.bindBuffer(gl.ARRAY_BUFFER, v);
        gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
        let i = 0;
        for (const [n, offset] of [
          [3, 0],
          [3, 12],
          [3, 24],
          [2, 36],
        ]) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, n, gl.FLOAT, false, Geo.STRIDE * 4, offset);
          i++;
        }
        if(m.skin){
          gl.bindBuffer(gl.ARRAY_BUFFER,make("Buffer"));
          gl.bufferData(gl.ARRAY_BUFFER,m.skin,gl.STATIC_DRAW);
          gl.enableVertexAttribArray(4);
          gl.vertexAttribPointer(4,4,gl.FLOAT,false,16,0);
        }
        const index = make("Buffer");
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
        let indices = m.i;
        if (m.v.length / Geo.STRIDE <= 65535) indices = new Uint16Array(m.i);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        const part = {
          vao,
          count: indices.length,
          type: indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
          mat: material(m),bones:m.bones,
          bounds: m.bounds,
          ground: !!m.ground,
          cast: m.cast !== false,
          sort: m.sortPoint,
          model: identity,
        };
        gpuMeshes.set(m, part);
        return part;
      }
      function aggregate() {
        const size = 512,
          data = new Uint8Array(size * size * 4),
          rng = Geo.random(0xf347bc1);
        const grain = new Uint8Array(size * size),
          grits = new Uint8Array(size * size);
        for (let i = 0; i < grain.length; i++) {
          grain[i] = Math.round(255 * (0.21 * rng() + 0.67 * rng() + 0.12 * rng()));
          grits[i] = Math.round(255 * rng());
        }
        const mask = size - 1,
          sample = (a, x, y) => a[(y & mask) * size + (x & mask)];
        for (let y = 0; y < size; y++)
          for (let x = 0; x < size; x++) {
            const i = y * size + x,
              k = i * 4,
              fleck = sample(grits, x >> 1, y >> 1);
            data[k] = Math.min(255, 0.67 * grain[i] + 0.27 * fleck + (fleck > 228 ? 32 : 0));
            data[k + 1] = 0.42 * grain[i] + 0.58 * sample(grits, x >> 2, y >> 2);
            data[k + 2] = 128 + 0.44 * (sample(grain, x + 1, y) - sample(grain, x - 1, y));
            data[k + 3] = 128 + 0.44 * (sample(grain, x, y + 1) - sample(grain, x, y - 1));
          }
        const tex = make("Texture");
        bind(5, gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        texParams(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
        gl.generateMipmap(gl.TEXTURE_2D);
        if (anis)
          gl.texParameterf(
            gl.TEXTURE_2D,
            anis.TEXTURE_MAX_ANISOTROPY_EXT,
            Math.min(8, gl.getParameter(anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
          );
        return tex;
      }
      function cloudVolume() {
        const n = 64,
          voxels = new Uint8Array(n * n * n),
          rng = Geo.random(0xc70ad1);
        for (let i = 0; i < voxels.length; i++) voxels[i] = rng() * 256;
        const tex = make("Texture");
        bind(7, gl.TEXTURE_3D, tex);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, n, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, voxels);
        texParams(gl.TEXTURE_3D, gl.LINEAR, gl.LINEAR, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
        return tex;
      }
      const mineral=make("Texture");
      {
        const {data,size}=Stoneworks.mineral();
        bind(8,gl.TEXTURE_2D,mineral);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
        texParams(gl.TEXTURE_2D,gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR,gl.REPEAT);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      const scenery = Bay.create();
      const roadEvent=RoadEvents.create();
      const forest=RallyForest.create(gl,make,drop,program,bind,visible,sun,CoastTrack.trees);
      const meadow=RallyMeadow.create(gl,make,program,upload,visible,sun,CoastTrack.plants);
      const world = scenery.map(upload);
      const car = CostaGT.create(), opponent = CostaGT.create(true);
      const traffic = new Float32Array(5*4);
      const tyreLoad=new Float32Array(5);
      const loadAt=car=>1-Geo.smooth(.01,.46,car.air||0)*.91;
      // Each longitudinal texel stores both rear tyre trails and their density.
      // Separate rows keep a rival's slide from erasing the player's line.
      const markTex=make("Texture"), markCount=4096, strips=new Uint8Array(markCount*8);
      bind(15,gl.TEXTURE_2D,markTex);
      texParams(gl.TEXTURE_2D,gl.LINEAR,gl.LINEAR,gl.REPEAT);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,markCount,2);
      const lastRear=new Array(6).fill(null);
      function uploadTracks(){
        bind(15,gl.TEXTURE_2D,markTex);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,markCount,2,gl.RGBA,gl.UNSIGNED_BYTE,strips);
      }
      function clearMarks(){
        strips.fill(0);lastRear.fill(null);uploadTracks();
      }
      function tyreMarks(st,id) {
        const slip=st.slip || 0;
        if(slip<.085 || st.speed<2 || st.air>.012){lastRear[id]=null;return false;}
        const h=st.heading, z=st.lane-1.355*Math.sin(h), width=.859*Math.cos(h);
        const rear={i:Math.floor((st.dist-1.355*Math.cos(h))*markCount/CoastTrack.length),
          a:z-width,b:z+width,v:slip};
        const from=lastRear[id] || rear, n=rear.i-from.i;
        for(let j=0;j<=Math.min(40,n);j++){
          const i=(((from.i+j)%markCount+markCount)%markCount+(id?markCount:0))*4,u=n?j/n:1;
          strips[i]=Math.round((Geo.mix(from.a,rear.a,u)+8.5)*15);
          strips[i+1]=Math.round((Geo.mix(from.b,rear.b,u)+8.5)*15);
          strips[i+2]=Math.round(Geo.mix(from.v,rear.v,u)*255);
        }
        lastRear[id]=rear;return true;
      }
      const rayMatrices = new Float32Array(CoastRays.GROUPS * 16);
      rayMatrices.set(identity);
      let anchors, rayTexture;
      function initializeRays() {
        programs.raySurface = program(S.geometry, S.raySurface);
        const lighting = program(S.screen, S.rayPass);
        // Distant peaks, tiny pebbles and grass use the shadow and reflection maps.
        const atlas = CoastRays.pack(scenery.filter(m=>m.mat!=="summit"&&m.mat!=="debris"&&m.mat!=="foothill"&&m.mat!=="village"), car, material);
        if (Math.max(atlas.width, atlas.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE))
          throw Error("Przekroczony rozmiar tekstury RT.");
        rayTexture = make("Texture");
        bind(12, gl.TEXTURE_2D, rayTexture);
        texParams(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, atlas.width, atlas.height, 0, gl.RGBA, gl.FLOAT, atlas.pixels);
        if (gl.getError() !== gl.NO_ERROR) throw Error("Brak pamięci na geometrię RT.");
        gl.useProgram(lighting.p);
        gl.uniform1i(lighting.u.rayAtlas, 12);
        gl.uniform2iv(lighting.u["rayRoot[0]"], atlas.roots);
        gl.uniform1i(lighting.u.rayInstances, atlas.groups);
        anchors = atlas.anchors;
        rays.available = rays.enabled = true;
        rays.triangles = atlas.triangles;
        programs.rayPass = lighting;
      }
      function setRayTracing(want) {
        // Avoid compiling ray shaders and building a large BVH on slower devices.
        if (want && !rays.available && !rays.failed) {
          try {
            initializeRays();
          } catch (error) {
            console.warn("Costa GT · RT", error);
            if (rayTexture) drop("Texture", rayTexture);
            rays.failed = true;
          }
          scenery.length = 0;
        }
        rays.enabled = rays.available && want;
      }
      if (!deferRT) setRayTracing(true);
      const wingTarget = surface(384, 224, false);
      const sky = cube(768, false),
        probes = [cube(256, true), cube(256, true)];
      const grain = aggregate(), clouds = cloudVolume();
      const maxSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
        ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES);
      const depthSupported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
      const sampleCount = limit => Math.max(0, ...Array.from(supported).filter(s=>s<=limit && depthSupported.includes(s)));
      let profile = profiles.high, samples = sampleCount(profile.msaa), near, wide, wideVP;
      let main, normals, illumination,
        mirror,
        water,
        lastFrame = null;
      function resize(w, h, next = profile) {
        w = Math.max(2, Math.round(w));
        h = Math.max(2, Math.round(h));
        const trace = rays.enabled || (capture && rays.available);
        if (main?.w === w && main.h === h && next === profile && !!normals === trace) return;
        profile = next;
        samples = sampleCount(profile.msaa);
        if (main) main.dispose();
        if (mirror) mirror.dispose();
        if (water) water.dispose();
        if (normals) normals.dispose();
        if (illumination) illumination.dispose();
        normals = illumination = water = null;
        rays.width = rays.height = 0;
        const shadowSize = Math.min(maxSize, profile.shadow);
        if (near?.size !== shadowSize) {
          for (const target of [near, wide]) if (target) {
            drop("Framebuffer", target.fb);
            drop("Texture", target.tex);
          }
          near = shadowTarget(shadowSize);
          wide = shadowTarget(shadowSize);
          wideVP = lightMatrix([0, 8, 24], 465, 1350, wide.size);
          drawShadow(wide, wideVP);
        }
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        main = surface(w, h, true, samples);
        if (trace) {
          // Cap secondary rays independently of the full-resolution MSAA image.
          const budget = matchMedia("(any-pointer:coarse)").matches ? profile.rt * .24 : profile.rt;
          const scale = Math.min(0.72, Math.sqrt(budget / (w * h)));
          const width = Math.max(2, Math.round(w * scale)), height = Math.max(2, Math.round(h * scale));
          normals = surface(width, height, false, 0, true);
          illumination = surface(width, height, false);
          rays.width = width;
          rays.height = height;
        }
        const scaled = (factor, mip) => surface(Math.max(2,Math.round(w*factor)), Math.max(2,Math.round(h*factor)), mip, 0, false);
        mirror = scaled(profile.mirror, true);
        if (profile.sea && (CoastTrack.id === 0 || CoastTrack.id === 4)) water = scaled(profile.sea, false);
        lastFrame = null;
      }
      function screenDraw() {
        gl.bindVertexArray(rectVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      function setView(u, v, tx, ty) {
        gl.uniform3fv(u.right, v.right);
        gl.uniform3fv(u.up, v.up);
        gl.uniform3fv(u.forward, v.forward);
        gl.uniform2f(u.lens, tx, ty);
        gl.uniform3fv(u.sun, sun);
      }
      const rigid = [0, 0, 0, 0];
      function drawParts(u, parts, frustum, predicate) {
        let lastPlane = null, lastModel = null,
          lastMaterial = -1;
        for (const m of parts) {
          if (predicate && !predicate(m)) continue;
          if (m.bounds && frustum && !visible(m.bounds, frustum)) continue;
          const plane = m.tyrePlane || rigid;
          if (plane !== lastPlane) {
            gl.uniform4fv(u.tyrePlane, plane);
            lastPlane = plane;
          }
          if (lastModel !== m.model) {
            gl.uniformMatrix4fv(u.model, false, m.model);
            lastModel = m.model;
          }
          if (u.mat && lastMaterial !== m.mat) {
            gl.uniform1i(u.mat, m.mat);
            lastMaterial = m.mat;
          }
          if(m.bones&&u["bones[0]"])gl.uniformMatrix4fv(u["bones[0]"],false,m.bones);
          gl.bindVertexArray(m.vao);
          gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
        }
      }
      function faceStart(target, i) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
          target.tex,
          0,
        );
        if (i === 0) checked();
        gl.viewport(0, 0, target.size, target.size);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      function finishCube(target, unit) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        bind(unit, gl.TEXTURE_CUBE_MAP, target.tex);
        gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
      }
      function back(v, tx, ty, time, under, waterReflection = false) {
        const { p, u } = programs.back;
        gl.useProgram(p);
        gl.disable(gl.DEPTH_TEST);
        bind(2, gl.TEXTURE_CUBE_MAP, sky.tex);
        gl.uniform1i(u.skyMap, 2);
        bind(8, gl.TEXTURE_2D, waterReflection ? water.tex : grain);
        gl.uniform1i(u.seaMirror, 8);
        gl.uniform1i(u.haveMirror, Number(waterReflection));
        setView(u, v, tx, ty);
        gl.uniform1f(u.time, time);
        gl.uniform3fv(u.eye, v.eye);
        gl.uniform1i(u.cutaway, +under);
        screenDraw();
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
      }
      const clearVAO = () => gl.bindVertexArray(null);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      for (let i = 0; i < 6; i++) {
        faceStart(sky, i);
        gl.disable(gl.DEPTH_TEST);
        const { p, u } = programs.sky;
        gl.useProgram(p);
        bind(7, gl.TEXTURE_3D, clouds);
        gl.uniform1i(u.volume, 7);
        const [forward, right, up] = faceAxes[i];
        setView(u, { forward, right, up }, 1, 1);
        screenDraw();
      }
      finishCube(sky, 2);
      function drawShadow(target, vp, cars,center,time) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
        gl.viewport(0, 0, target.size, target.size);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.25, 1.5);
        const { p, u } = programs.depth;
        gl.useProgram(p);
        gl.uniformMatrix4fv(u.vp, false, vp);
        const fr = planes(vp);
        drawParts(u, world, fr, (m) => m.cast || m.mat === 9);
        if (cars) drawParts(u, cars, null, (m) => m.cast);
        forest?.draw(vp,fr,null,-1);
        if(meadow&&center)meadow.draw(vp,fr,center,time,-1);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      const slots = probes.map((target) => ({ target, index: -1 }));
      const segments = Math.ceil(CoastTrack.length / 5.2),
        spacing = CoastTrack.length / segments;
      function makeProbe(slot, index) {
        const p0 = CoastTrack.atMeter(index * spacing, CoastTrack.LANE),
          eye = add(p0, [0, 1.1, 0]);
        for (let i = 0; i < 6; i++) {
          const [forward, right, up] = faceAxes[i],
            view = { eye, forward, right, up };
          faceStart(slot.target, i);
          back(view, 1, 1, 0, false);
          const { p, u } = programs.probe,
            vp = viewMatrix(view, 1, 1, 0.13, 1200);
          gl.useProgram(p);
          gl.uniform3fv(u.sun, sun);
          gl.uniform3fv(u.eye, eye);
          gl.uniformMatrix4fv(u.vp, false, vp);
          const probeFr=planes(vp);
          drawParts(u, world, probeFr);
          forest?.draw(vp,probeFr,eye,4);
        }
        finishCube(slot.target, 3);
        slot.index = index;
        slot.eye = eye;
      }
      function getProbes(dist) {
        const pos = dist / spacing,
          i0 = ((Math.floor(pos) % segments) + segments) % segments,
          i1 = (i0 + 1) % segments;
        for (const i of [i0, i1]) {
          if (slots.some((s) => s.index === i)) continue;
          makeProbe(
            slots.find((s) => s.index !== i0 && s.index !== i1),
            i,
          );
        }
        return [
          slots.find((s) => s.index === i0).target.tex,
          slots.find((s) => s.index === i1).target.tex,
          pos - Math.floor(pos),
          slots.find((s) => s.index === i0).eye,
          slots.find((s) => s.index === i1).eye,
        ];
      }
      function carParts(st, model=car) {
        const opaque = [],
          glass = [],
          matrices = new Map();
        const { sprung, wings } = model.instances(st, (m, pose, tyrePlane) => {
          // Mesh buffers are shared. Transforms and tyre planes belong to each car.
          const d = model === car ? upload(m) : { ...upload(m) };
          const slot = anchors?.get(m);
          if (slot && rays.enabled) rayMatrices.set(matrixFromPose(invertPose(pose)), slot * 16);
          d.tyrePlane = tyrePlane;
          if (!matrices.has(pose)) matrices.set(pose, matrixFromPose(pose));
          d.model = matrices.get(pose);
          if (d.sort) d.center = point(pose, d.sort);
          (d.mat === 5 ? glass : opaque).push(d);
        });
        return { opaque, glass, body: sprung, wings };
      }
      function traceLight(st, view, vp, tx, ty, cars, env, under) {
        // Resolve visibility once before walking the trees. Hidden surfaces,
        // including the interior behind the glass, launch no rays.
        gl.bindFramebuffer(gl.FRAMEBUFFER, normals.fb);
        gl.viewport(0, 0, normals.w, normals.h);
        gl.clearColor(0, 0, 0, 0);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const g = programs.raySurface;
        gl.useProgram(g.p);
        gl.uniformMatrix4fv(g.u.vp, false, vp);
        gl.uniform3fv(g.u.eye, view.eye);
        gl.uniform1i(g.u.cutaway, +under);
        gl.uniform1i(g.u.moving, 0);
        const fr = planes(vp);
        drawParts(g.u, world, fr, under ? (m) => !m.ground : null);
        if (visible([...add(st.p, [0, 0.65, 0]), 2.75], fr)) {
          gl.uniform1i(g.u.moving, 1);
          drawParts(g.u, cars.opaque, null);
          drawParts(g.u, cars.glass, null);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, illumination.fb);
        gl.disable(gl.DEPTH_TEST);
        const { p, u } = programs.rayPass;
        gl.useProgram(p);
        bind(3, gl.TEXTURE_CUBE_MAP, env[0]);
        bind(4, gl.TEXTURE_CUBE_MAP, env[1]);
        bind(12, gl.TEXTURE_2D, rayTexture);
        bind(13, gl.TEXTURE_2D, normals.tex);
        bind(14, gl.TEXTURE_2D, normals.depthTex);
        gl.uniform1i(u.raySurface, 13);
        gl.uniform1i(u.rayDepth, 14);
        gl.uniform1i(u.probeA, 3);
        gl.uniform1i(u.probeB, 4);
        gl.uniform3fv(u.eye, view.eye);
        gl.uniform3fv(u.car, st.p);
        gl.uniform1f(u.rayMix, env[2]);
        gl.uniformMatrix4fv(u["rayInverse[0]"], false, rayMatrices);
        gl.uniform3fv(u.probeEyeA, env[3]);
        gl.uniform3fv(u.probeEyeB, env[4]);
        setView(u, view, tx, ty);
        screenDraw();
        gl.enable(gl.DEPTH_TEST);
      }
      function render(st, view, time = 0, history = lastFrame, rivals=[], weather={rain:0,wet:1}, event=null, race=null) {
        if (!main) resize(canvas.width, canvas.height);
        const { w, h } = main,
          tx = (view.lens || 0.495) * Math.max(1, w / h / 2.39),
          ty = (tx * h) / w;
        const cars = carParts(st),
          env = getProbes(st.dist);
        const viewFar = Math.hypot(...sub(st.p, view.eye)) > 42;
        const center = viewFar ? add(view.eye, mul(view.forward, 11)) : add(st.p, [0, 1, 0]);
        const nearVP = lightMatrix(center, 23.5, 196, near.size);
        let marks=tyreMarks(st,0);
        for (const rival of rivals)if(rival.skidId&&tyreMarks(rival,rival.skidId))marks=true;
        if(marks)uploadTracks();
        const others=[];
        for (const state of rivals) {
          const distance=Math.hypot(...sub(state.p,view.eye));
          if(distance>146) continue;
          tyreLoad[others.length]=loadAt(state);
          traffic.set([state.p[0],state.p[2],Math.cos(state.yaw),Math.sin(state.yaw)],others.length*4);
          others.push({state,distance,parts:carParts(state,opponent)});
        }
        const obstacles=[];
        const eventShade=roadEvent(event,(m,pose)=>{
          obstacles.push({...upload(m),model:matrixFromPose(pose)});
        });
        const casters=cars.opaque.concat(obstacles);
        for (const q of others) if(q.distance<36) casters.push(...q.parts.opaque);
        drawShadow(near, nearVP, casters,center,time);
        const anchor=st.air?add(st.p,[0,-st.air,0]):st.p;
        const ground = Geo.pose(anchor, st.yaw, st.groundPitch??st.pitch, st.bank),
          normal = [ground[1], ground[5], ground[9]];
        const reflected = mirrorView(view, normal, anchor),
          mirrorVP = viewMatrix(reflected, tx, ty, 0.06, 1200);
        const height = view.eye[1] - CoastTrack.terrain(view.eye[0], view.eye[2]);
        const under =
          !view.fly &&
          height < 0.028 &&
          CoastTrack.roadDistance(view.eye[0], view.eye[2]) < 7.6 &&
          Math.hypot(...sub(view.eye, st.p)) < 18;
        const lampIndex = Math.round(st.dist / Bay.lampStep);
        const lamps = [];
        for (let i = -2; i <= 2; i++) lamps.push(...Bay.lampAt(lampIndex + i));
        const mainVP = viewMatrix(view, tx, ty, 0.06, 1200);
        const wing = profile.fx > 0 && wingCamera(car, cars, view, planes(mainVP), w, tx);
        function scene(target, v, vp, pass, sx = tx, sy = ty) {
          const reflection = pass !== 0;
          gl.bindFramebuffer(gl.FRAMEBUFFER, target.renderFB);
          gl.viewport(0, 0, target.w, target.h);
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          back(v, sx, sy, time, under || pass === 1 || pass === 2, !!water && !reflection && !under);
          const { p, u } = programs.lit;
          gl.useProgram(p);
          for (const [index, type, tex, name] of [
            [0, gl.TEXTURE_2D, near.tex, "nearShadow"],
            [1, gl.TEXTURE_2D, wide.tex, "wideShadow"],
            [15, gl.TEXTURE_2D, markTex, "skidMarks"],
            [3, gl.TEXTURE_CUBE_MAP, env[0], "probeA"],
            [4, gl.TEXTURE_CUBE_MAP, env[1], "probeB"],
            [5, gl.TEXTURE_2D, grain, "grainMap"],
            [8, gl.TEXTURE_2D, mineral, "strata"],
            [6, gl.TEXTURE_2D, reflection ? grain : mirror.tex, "mirrorMap"],
            [11, gl.TEXTURE_2D, !reflection && wing ? wingTarget.tex : grain, "wingMap"],
            [12, gl.TEXTURE_2D, rays.enabled ? illumination.tex : grain, "rayLight"],
            [13, gl.TEXTURE_2D, rays.enabled ? normals.tex : grain, "raySurface"],
            [14, gl.TEXTURE_2D, rays.enabled ? normals.depthTex : grain, "rayDepth"],
          ]) {
            bind(index, type, tex);
            gl.uniform1i(u[name], index);
          }
          gl.uniformMatrix4fv(u.vp, false, vp);
          gl.uniformMatrix4fv(u.nearVP, false, nearVP);
          gl.uniformMatrix4fv(u.wideVP, false, wideVP);
          gl.uniformMatrix4fv(u.mirrorVP, false, mirrorVP);
          gl.uniform1f(u.wingStrength, !reflection && wing ? wing.strength : 0);
          if (!reflection && wing) gl.uniformMatrix4fv(u.wingVP, false, wing.vp);
          gl.uniform3fv(u.eye, v.eye);
          gl.uniform3fv(u.sun, sun);
          gl.uniform3fv(u.car, st.p);
          gl.uniform2f(u.carDir, Math.cos(st.yaw), Math.sin(st.yaw));
          gl.uniform1f(u.probeMix, env[2]);
          gl.uniform1f(u.driveTime,time);
          gl.uniform2f(u.weather,weather.rain,weather.wet);
          gl.uniform4fv(u["traffic[0]"],traffic);
          gl.uniform1fv(u["rivalContact[0]"],tyreLoad);
          gl.uniform1f(u.groundContact,loadAt(st));
          if(mud) mud.bindSoil(u);
          gl.uniform1i(u.carCount,others.length);
          gl.uniform1f(u.braking,st.brake||0);
          gl.uniform4fv(u.hazardShadow,eventShade||rigid);
          gl.uniform4fv(u.paintOverride,st.paint || [0,0,0,0]);
          gl.uniform1i(u.rayMode, +(rays.enabled && pass === 0));
          gl.uniform2f(u.viewport, w, h);
          gl.uniform1i(u.pass, pass);
          gl.uniform1i(u.cutaway, +under);
          gl.uniform4f(u.clipPlane, ...normal, -dot(anchor, normal));
          gl.uniform3fv(u["lamps[0]"], lamps);
          gl.uniform1i(u.moving, 0);
          const fr = planes(vp);
          drawParts(u, world, fr, under || pass === 1 ? (m) => !m.ground : null);
          if(eventShade&&pass!==2){
            gl.uniform1i(u.rayMode,0);
            drawParts(u,obstacles,null);
          }
          if(forest||meadow) {
            const clip=pass===1?[...normal,-dot(anchor,normal)]:undefined;
            forest?.draw(vp,fr,v.eye,pass,clip,samples,weather.rain);
            meadow?.draw(vp,fr,v.eye,time,pass,nearVP,wideVP,weather.rain,clip);
            gl.useProgram(p);
          }
          // Rival body, glass, wheel rotation, shadows and planar road reflections.
          // Their direct lighting uses the shadow maps; only the hero car owns the dynamic BVH.
          for (const {state,parts,distance} of others) {
            if(pass===2 || (pass===1 && distance>68) ||
              !visible([...add(state.p,[0,.65,0]),2.76],fr)) continue;
            gl.uniform1i(u.moving,1);
            gl.uniform1i(u.rayMode,0);
            gl.uniform1f(u.braking,state.brake);
            gl.uniform4fv(u.paintOverride,state.paint);
            drawParts(u,parts.opaque,null, distance>40 ? m=>m.mat!==28 && m.mat!==24 && m.mat!==22:null);
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
            drawParts(u,parts.glass,null);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
          gl.uniform1i(u.rayMode,+(rays.enabled && pass===0));
          gl.uniform4fv(u.paintOverride,st.paint || [0,0,0,0]);
          gl.uniform1f(u.braking,st.brake||0);
          gl.uniform4fv(u.hazardShadow,eventShade||rigid);
          if (pass !== 2 && visible([...add(st.p, [0, 0.65, 0]), 2.75], fr)) {
            gl.uniform1i(u.moving, 1);
            drawParts(u, cars.opaque, null, pass === 3 ? (m) => m.mat !== materials.mirrorGlass : null);
            cars.glass.sort((a, b) => dot(v.forward, sub(b.center, a.center)));
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
            drawParts(u, cars.glass, null);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }
        if (!under && CoastTrack.id!==2 && !(mud && weather.wet<=.38)) {
          if (water) {
            const oceanCamera = mirrorView(view, [0, 1, 0], [0, 0, 0]);
            scene(water, oceanCamera, viewMatrix(oceanCamera, tx, ty, 0.06, 1200), 2);
          }
          scene(mirror, reflected, mirrorVP, 1);
          // Prefilter the reflected scene once before the asphalt samples it.
          // The brake pass reuses level zero only after the main scene is done.
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          bind(6, gl.TEXTURE_2D, mirror.tex);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
        if (wing) scene(wingTarget, wing.view, wing.vp, 3, wing.tx, wing.ty);
        if (rays.enabled) traceLight(st, view, mainVP, tx, ty, cars, env, under);
        scene(main, view, mainVP, 0);
        if(mud)mud.draw(mainVP,view.eye,st,others,time,weather.wet,history);
        if(race)drawBonuses(mainVP,race);
        if(mud||race)gl.useProgram(programs.lit.p);

        const dt = history ? time - history.time : 0;
        const shutter =
          profile.fx > 0 && dt > 0.0001 &&
          dt < 0.19 &&
          history.view.shot === view.shot &&
          dot(view.forward, history.view.forward) > 0.94
            ? Math.min(1, 1 / (dt * 68))
            : 0;
        const spin = shutter && !viewFar;
        const multisample = main.renderFB !== main.fb;
        if (multisample) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.renderFB);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.fb);
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        }
        if (spin) {
          // The main frame is already resolved. Borrow its sample buffer for
          // clean caliper edges, then reuse the larger road reflection image.
          bind(6, gl.TEXTURE_2D, grain);
          const { w: bw, h: bh } = mirror;
          gl.bindFramebuffer(gl.FRAMEBUFFER, multisample ? main.renderFB : mirror.fb);
          gl.viewport(0, 0, bw, bh);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          const { u } = programs.lit;
          gl.uniform1i(u.moving, 1);
          drawParts(u, cars.opaque, null, (m) => m.mat === materials.caliper || m.mat === materials.rotor);
          if (multisample) {
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, mirror.fb);
            gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        bind(0, gl.TEXTURE_2D, main.tex);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.DEPTH_TEST);
        const { p, u } = programs.post;
        gl.useProgram(p);
        gl.uniform1i(u.detailFX, profile.fx);
        gl.uniform1i(u.source, 0);
        bind(7, gl.TEXTURE_2D, main.depthTex);
        gl.uniform1i(u.sceneDepth, 7);
        bind(1,gl.TEXTURE_2D,wide.tex);
        gl.uniform1i(u.canopy,1);
        gl.uniformMatrix4fv(u.canopyVP,false,wideVP);
        bind(9, gl.TEXTURE_3D, clouds);
        gl.uniform1i(u.droplets, 9);
        gl.uniform3fv(u.eye, view.eye);
        gl.uniformMatrix4fv(u.toVehicle, false, matrixFromPose(invertPose(ground)));
        gl.uniform4fv(u.hubY, st.ride.wheels.map(w => w.height));
        gl.uniform1f(u.bend, st.bend);
        gl.uniform1f(u.travel, st.dist);
        gl.uniform1f(u.velocity, st.speed);
        gl.uniform1f(u.sliding,st.slip||0);
        if(u.tyreLoad)gl.uniform1f(u.tyreLoad,st.air>.012?0:1);
        const sliding=others.find(q=>q.state.skidId&&q.state.slip>.06&&q.distance<45)?.state;
        if(sliding){
          const body=Geo.pose(sliding.p,sliding.yaw,sliding.pitch,sliding.bank);
          gl.uniformMatrix4fv(u.toRival,false,matrixFromPose(invertPose(body)));
          gl.uniform3f(u.rivalSlide,sliding.slip,sliding.speed,sliding.dist);
        }else gl.uniform3f(u.rivalSlide,0,0,0);
        gl.uniform2f(u.weather,weather.rain,weather.wet);
        gl.uniform2f(u.lens, tx, ty);
        const focus = dot(sub(add(st.p, [0, 0.65, 0]), view.eye), view.forward);
        gl.uniform1f(u.focus, view.focus || (focus > 0 && focus < 55 ? Math.max(1.7, focus) : 36));
        gl.uniform1i(u.inspectView, view.focus == null ? 1 : 0);
        gl.uniform1f(u.aperture, view.aperture || 11);
        gl.uniform1f(u.clock, time);
        gl.uniform3fv(u.sun, sun);
        gl.uniform3fv(u.forward, view.forward);
        gl.uniform3fv(u.right, view.right);
        gl.uniform3fv(u.up, view.up);
        bind(10, gl.TEXTURE_2D, spin ? mirror.tex : grain);
        gl.uniform1i(u.brakeLayer, 10);
        gl.uniform1f(u.shutter, shutter*(CoastTrack.id===4?.68:.49));
        gl.uniform1f(u.wheelShutter, spin ? Math.min(0.019, Math.max(0.0115, dt * 0.63)) : 0);
        if (shutter) {
          const prevScale = (history.view.lens || 0.495) / (view.lens || 0.495);
          gl.uniformMatrix4fv(
            u.previousVP,
            false,
            viewMatrix(history.view, tx * prevScale, ty * prevScale, 0.06, 1200),
          );
          const prev = car.bodyPose(history.st);
          gl.uniformMatrix4fv(u.previousCar, false, matrixFromPose(Geo.compose(prev, invertPose(cars.body))));
        }
        screenDraw();
        clearVAO();
        lastFrame = { st, view, time };
      }
      function setPaint(value) {
        const { p, u } = programs.lit;
        gl.useProgram(p);
        gl.uniform4fv(u.paintOverride, value);
        if (rays.available) {
          gl.useProgram(programs.rayPass.p);
          gl.uniform3fv(programs.rayPass.u.rayPaint, value.slice(0, 3));
        }
      }
      function renderSettings() {
        return {width:main?.w,height:main?.h,shadow:near?.size,msaa:samples,
          mirror:mirror?.w,water:water?.w||0,fx:profile.fx,rt:rays.enabled};
      }
      return { render, resize, dispose, gl, hdr: hd, get samples(){return samples;}, maxSize,
        rays, setRayTracing, renderSettings, forest:forest?.stats, meadow:meadow?.stats, setPaint, clearMarks };
    } catch (error) {
      dispose();
      throw error;
    }
  }
  globalThis.CoastGPU = { create, profiles };
})();
