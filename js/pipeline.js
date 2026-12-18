(function () {
  'use strict';

  window.FrameWarp = window.FrameWarp || {};

  var MODES = window.FrameWarp.MODES;
  var Shaders = window.FrameWarp.Shaders;

  function createWarpGridGeometry(gridW, gridH) {
    var quadCount = gridW * gridH;
    var vertexCount = quadCount * 6;

    var positions = new Float32Array(vertexCount * 3);
    var otherUvs = new Float32Array(vertexCount * 4);

    var pIdx = 0;
    var oIdx = 0;

    for (var iy = 0; iy < gridH; iy++) {
      var v0 = iy / gridH;
      var v1 = (iy + 1) / gridH;
      for (var ix = 0; ix < gridW; ix++) {
        var u0 = ix / gridW;
        var u1 = (ix + 1) / gridW;

        // Triangle 1 (CCW): (u0,v0) -> (u1,v0) -> (u1,v1)
        // Vertex 0
        positions[pIdx++] = u0; positions[pIdx++] = v0; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v0; otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v1;
        // Vertex 1
        positions[pIdx++] = u1; positions[pIdx++] = v0; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v1; otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v0;
        // Vertex 2
        positions[pIdx++] = u1; positions[pIdx++] = v1; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v0; otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v0;

        // Triangle 2 (CCW): (u0,v0) -> (u1,v1) -> (u0,v1)
        // Vertex 3
        positions[pIdx++] = u0; positions[pIdx++] = v0; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v1; otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v1;
        // Vertex 4
        positions[pIdx++] = u1; positions[pIdx++] = v1; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v1; otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v0;
        // Vertex 5
        positions[pIdx++] = u0; positions[pIdx++] = v1; positions[pIdx++] = 0;
        otherUvs[oIdx++] = u0; otherUvs[oIdx++] = v0; otherUvs[oIdx++] = u1; otherUvs[oIdx++] = v1;
      }
    }

    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aOtherUvs', new THREE.BufferAttribute(otherUvs, 4));
    return geom;
  }

  function createFullscreenQuadGeometry() {
    var geom = new THREE.BufferGeometry();
    var verts = new Float32Array([
      -1, -1, 0,
       1, -1, 0,
       1,  1, 0,
      -1, -1, 0,
       1,  1, 0,
      -1,  1, 0
    ]);
    var uvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 0,
      1, 1,
      0, 1
    ]);
    geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geom;
  }

  function createReprojectionPipeline(renderer, sceneBundle, cameraController) {
    var worldScene = sceneBundle.scene || sceneBundle;
    var NEAR = 0.15;
    var FAR = 55.0;
    var FOV = 68;

    var isWebGL2 = renderer.capabilities.isWebGL2;
    var canHalfFloat = isWebGL2 && !!(
      renderer.extensions.get('EXT_color_buffer_float') ||
      renderer.extensions.get('EXT_color_buffer_half_float')
    );
    var colorBufferType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    var depthTexType = isWebGL2 ? THREE.FloatType : THREE.UnsignedIntType;

    // Cameras
    var displayCamera = new THREE.PerspectiveCamera(FOV, 16 / 9, NEAR, FAR);
    var baseCamera = new THREE.PerspectiveCamera(FOV, 16 / 9, NEAR, FAR);
    var rawAimCamera = new THREE.PerspectiveCamera(FOV, 16 / 9, NEAR, FAR);
    var weaponCamera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.08, 5.0);
    var quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Dual-slot branch states (current slot + previous temporal-history slot for zero-copy Reflex-2 history)
    function createSlotState() {
      return {
        invProj: new THREE.Matrix4(),
        matrixWorld: new THREE.Matrix4(),
        viewMatrix: new THREE.Matrix4(),
        viewProj: new THREE.Matrix4(),
        posePos: new THREE.Vector3(),
        poseYaw: 0,
        posePitch: 0,
        poseLinVel: new THREE.Vector3(),
        poseAngVelYaw: 0,
        poseAngVelPitch: 0,
        warpedPos: new THREE.Vector3(),
        warpedYaw: 0,
        warpedPitch: 0,
        warpedClock: 0,
        warpedObjectClock: 0,
        hasWarpedPose: false,
        capturedAtMs: 0,
        simClock: 0,
        objectClock: 0,
        effectiveTargetClock: 0,
        predHorizonSec: 0,
        predModel: 'velocity',
        targetsPredicted: false,
        valid: false
      };
    }
    var unpredBranch = { slots: [createSlotState(), createSlotState()], curIdx: 0 };
    var predBranch = { slots: [createSlotState(), createSlotState()], curIdx: 0 };

    function getCurSlot(branch) { return branch.slots[branch.curIdx]; }
    function getPrevSlot(branch) { return branch.slots[1 - branch.curIdx]; }

    function computePoseDistance(posA, yawA, pitchA, posB, yawB, pitchB) {
      var dx = posA.x - posB.x;
      var dy = posA.y - posB.y;
      var dz = posA.z - posB.z;
      var linDist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      var dYaw = yawA - yawB;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      var dPitch = pitchA - pitchB;
      var angDist = Math.sqrt(dYaw * dYaw + dPitch * dPitch);

      // Weight 1 rad of angular discrepancy roughly equal to ~2.2 m of translation in warp error
      return linDist + angDist * 2.2;
    }

    var forcePredRefresh = false;

    var targetViewProj = new THREE.Matrix4();

    // Render targets (sized on resize())
    var renderW = 1280;
    var renderH = 720;
    var baseW = 1280;
    var baseH = 720;
    var jfaW = 640;
    var jfaH = 360;
    var activeOverscanPct = 0;
    var overscanScale = 1.0;
    var targets = {};

    function computeBaseFov(scale) {
      var halfRad = (FOV * 0.5) * (Math.PI / 180.0);
      return Math.min(155.0, (2.0 * Math.atan(Math.tan(halfRad) * scale)) * (180.0 / Math.PI));
    }

    function computeBaseDimensions(w, h, scale) {
      var maxDim = Math.min(2560, (renderer.capabilities && renderer.capabilities.maxTextureSize) || 2048);
      var bw = Math.max(64, Math.round(w * scale));
      var bh = Math.max(64, Math.round(h * scale));
      if (bw > maxDim || bh > maxDim) {
        var fit = maxDim / Math.max(bw, bh);
        bw = Math.max(64, Math.round(bw * fit));
        bh = Math.max(64, Math.round(bh * fit));
      }
      return { w: bw, h: bh };
    }

    // Optional WebGL2 GPU timer query for measuring real GPU Frame Warp + Inpainting execution time
    var glCtx = renderer.getContext();
    var timerExt = (isWebGL2 && glCtx) ? glCtx.getExtension('EXT_disjoint_timer_query_webgl2') : null;
    var pendingGpuQueries = [];
    var hasValidGpuTimer = false;
    var gpuWarpMsEma = 0;
    var cpuWarpMsEma = 0;
    var lastDisocclusionReadMs = -9999;

    function pollGpuTimerQueries(nowMs) {
      if (!timerExt || pendingGpuQueries.length === 0) return;
      var disjoint = glCtx.getParameter(timerExt.GPU_DISJOINT_EXT);
      while (pendingGpuQueries.length > 0) {
        var entry = pendingGpuQueries[0];
        var q = entry.query;
        var available = glCtx.getQueryParameter(q, glCtx.QUERY_RESULT_AVAILABLE);
        if (!available) {
          // Expire stale queries (> 1000 ms) so experimental ANGLE builds cannot wedge the queue
          if ((nowMs - entry.createdAt) > 1000) {
            pendingGpuQueries.shift();
            glCtx.deleteQuery(q);
            continue;
          }
          break;
        }
        pendingGpuQueries.shift();
        if (!disjoint) {
          var ns = glCtx.getQueryParameter(q, glCtx.QUERY_RESULT);
          if (typeof ns === 'number' && ns >= 0 && ns < 5e8) {
            var ms = ns * 1e-6;
            gpuWarpMsEma = hasValidGpuTimer ? (gpuWarpMsEma * 0.82 + ms * 0.18) : ms;
            hasValidGpuTimer = true;
          }
        }
        glCtx.deleteQuery(q);
      }
    }

    function createBaseTarget(w, h) {
      var depthTex = new THREE.DepthTexture(w, h, depthTexType);
      depthTex.format = THREE.DepthFormat;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      depthTex.generateMipmaps = false;

      // Pure SDR 0-1 scene color uses RGBA8 (half VRAM & bandwidth; full depth precision is in depthTex)
      return new THREE.WebGLRenderTarget(w, h, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture: depthTex
      });
    }

    function createNearestTarget(w, h, withDepth, texType) {
      return new THREE.WebGLRenderTarget(w, h, {
        type: texType || colorBufferType,
        format: THREE.RGBAFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: !!withDepth,
        stencilBuffer: false
      });
    }

    function disposeTargets() {
      var keys = Object.keys(targets);
      for (var i = 0; i < keys.length; i++) {
        var t = targets[keys[i]];
        if (t) {
          if (t.depthTexture) t.depthTexture.dispose();
          t.dispose();
        }
      }
      targets = {};
    }

    function allocateBaseTargets() {
      var baseKeys = ['baseUnpred0', 'baseUnpred1', 'velUnpred0', 'velUnpred1', 'basePred0', 'basePred1', 'velPred0', 'velPred1', 'ssrScratch'];
      for (var i = 0; i < baseKeys.length; i++) {
        var t = targets[baseKeys[i]];
        if (t) {
          if (t.depthTexture) t.depthTexture.dispose();
          t.dispose();
        }
      }

      var dims = computeBaseDimensions(renderW, renderH, overscanScale);
      baseW = dims.w;
      baseH = dims.h;

      targets.baseUnpred0 = createBaseTarget(baseW, baseH);
      targets.baseUnpred1 = createBaseTarget(baseW, baseH);
      targets.velUnpred0 = createNearestTarget(baseW, baseH, true);
      targets.velUnpred1 = createNearestTarget(baseW, baseH, true);

      targets.basePred0 = createBaseTarget(baseW, baseH);
      targets.basePred1 = createBaseTarget(baseW, baseH);
      targets.velPred0 = createNearestTarget(baseW, baseH, true);
      targets.velPred1 = createNearestTarget(baseW, baseH, true);
      targets.ssrScratch = new THREE.WebGLRenderTarget(baseW, baseH, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false
      });

      unpredBranch.slots[0].colorTarget = targets.baseUnpred0;
      unpredBranch.slots[0].velTarget = targets.velUnpred0;
      unpredBranch.slots[1].colorTarget = targets.baseUnpred1;
      unpredBranch.slots[1].velTarget = targets.velUnpred1;

      predBranch.slots[0].colorTarget = targets.basePred0;
      predBranch.slots[0].velTarget = targets.velPred0;
      predBranch.slots[1].colorTarget = targets.basePred1;
      predBranch.slots[1].velTarget = targets.velPred1;

      unpredBranch.slots[0].valid = false;
      unpredBranch.slots[1].valid = false;
      predBranch.slots[0].valid = false;
      predBranch.slots[1].valid = false;

      baseCamera.fov = computeBaseFov(overscanScale);
      baseCamera.updateProjectionMatrix();
      if (warpMat) {
        warpMat.uniforms.uBaseResolution.value.set(baseW, baseH);
      }
    }

    function allocateTargets(w, h) {
      disposeTargets();
      renderW = Math.max(64, Math.floor(w));
      renderH = Math.max(64, Math.floor(h));
      jfaW = Math.max(64, Math.floor(renderW * 0.5));
      jfaH = Math.max(64, Math.floor(renderH * 0.5));

      allocateBaseTargets();

      targets.warpedUnpred = createNearestTarget(renderW, renderH, true);
      targets.warpedPred = createNearestTarget(renderW, renderH, true);
      targets.warpedInterpA = createNearestTarget(renderW, renderH, true);
      targets.warpedInterpB = createNearestTarget(renderW, renderH, true);
      targets.inpaintUnpred = createNearestTarget(renderW, renderH, false);
      targets.inpaintPred = createNearestTarget(renderW, renderH, false);
      targets.inpaintScratch = createNearestTarget(renderW, renderH, false);
      targets.jfaPing = createNearestTarget(jfaW, jfaH, false);
      targets.jfaPong = createNearestTarget(jfaW, jfaH, false);
      targets.groundTruth = createBaseTarget(renderW, renderH);
      targets.ssrGtScratch = new THREE.WebGLRenderTarget(renderW, renderH, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false
      });
      targets.weaponOverlay = createNearestTarget(renderW, renderH, true, THREE.UnsignedByteType);
      // Linear-filtered sRGB + Luma target for post-process FXAA 3.11
      targets.aaComposite = new THREE.WebGLRenderTarget(renderW, renderH, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false
      });
    }

    function setOverscan(pct) {
      var clamped = Math.max(0, Math.min(50, Math.round(pct || 0)));
      if (clamped === activeOverscanPct) return;
      activeOverscanPct = clamped;
      overscanScale = 1.0 + activeOverscanPct * 0.01;
      allocateBaseTargets();
      forceBaseCapture();
    }

    function setFov(deg) {
      var clamped = Math.max(50, Math.min(110, Math.round(deg || 68)));
      if (clamped === FOV) return;
      FOV = clamped;
      displayCamera.fov = FOV;
      displayCamera.updateProjectionMatrix();
      rawAimCamera.fov = FOV;
      rawAimCamera.updateProjectionMatrix();
      fgExtrapCamera.fov = FOV;
      fgExtrapCamera.updateProjectionMatrix();
      baseCamera.fov = computeBaseFov(overscanScale);
      baseCamera.updateProjectionMatrix();
      forceBaseCapture();
    }

    // Tiny GPU coverage reduction target (64x36 * 16 taps = 36,864 samples)
    var COV_W = 64;
    var COV_H = 36;
    var coverageTarget = new THREE.WebGLRenderTarget(COV_W, COV_H, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false
    });
    var coverageBuffer = new Uint8Array(COV_W * COV_H * 4);

    // --- Pass 1: Frame Warp Screen-Space Grid Scene ---
    var WARP_QUALITY_PRESETS = {
      fast:  { w: 208, h: 130, tear: 0.15 },
      high:  { w: 384, h: 240, tear: 0.115 },
      ultra: { w: 512, h: 320, tear: 0.095 }
    };
    var activeWarpQuality = 'high';
    var activeTearThreshold = WARP_QUALITY_PRESETS.high.tear;

    var warpScene = new THREE.Scene();
    var warpGridGeom = createWarpGridGeometry(WARP_QUALITY_PRESETS.high.w, WARP_QUALITY_PRESETS.high.h);
    var warpMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FRAME_WARP_VERTEX,
      fragmentShader: Shaders.FRAME_WARP_FRAGMENT,
      uniforms: {
        uBaseColor: { value: null },
        uBaseDepth: { value: null },
        uBaseVelocity: { value: null },
        uBaseInvProjection: { value: new THREE.Matrix4() },
        uBaseMatrixWorld: { value: new THREE.Matrix4() },
        uTargetView: { value: new THREE.Matrix4() },
        uTargetViewProjection: { value: new THREE.Matrix4() },
        uGridStep: { value: new THREE.Vector2(1 / WARP_QUALITY_PRESETS.high.w, 1 / WARP_QUALITY_PRESETS.high.h) },
        uBaseResolution: { value: new THREE.Vector2(renderW, renderH) },
        uNear: { value: NEAR },
        uFar: { value: FAR },
        uTearThreshold: { value: activeTearThreshold },
        uUseMotionVectors: { value: 1.0 },
        uMotionElapsedSec: { value: 0.0 },
        uObjectMotionElapsedSec: { value: 0.0 },
        uBridgePass: { value: 0 }
      },
      depthTest: true,
      depthWrite: true,
      side: THREE.FrontSide
    });
    var warpMesh = new THREE.Mesh(warpGridGeom, warpMat);
    warpMesh.frustumCulled = false;
    warpScene.add(warpMesh);

    function setWarpQuality(quality) {
      var preset = WARP_QUALITY_PRESETS[quality] || WARP_QUALITY_PRESETS.high;
      if (quality === activeWarpQuality && warpGridGeom) return;
      activeWarpQuality = quality;
      activeTearThreshold = preset.tear;
      var newGeom = createWarpGridGeometry(preset.w, preset.h);
      warpMesh.geometry = newGeom;
      if (warpGridGeom) warpGridGeom.dispose();
      warpGridGeom = newGeom;
      warpMat.uniforms.uGridStep.value.set(1 / preset.w, 1 / preset.h);
      warpMat.uniforms.uTearThreshold.value = activeTearThreshold;
    }

    // Shared fullscreen quad geometry
    var fsQuadGeom = createFullscreenQuadGeometry();

    // --- Pass 2: Multi-Step Background-Biased Inpainting Scene ---
    var inpaintScene = new THREE.Scene();
    var inpaintMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.INPAINT_FRAGMENT,
      uniforms: {
        uOriginalWarped: { value: null },
        uPrevPass: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / renderW, 1 / renderH) },
        uRadius: { value: 1.0 },
        uPassMode: { value: 0 }
      },
      depthTest: false,
      depthWrite: false
    });
    var inpaintMesh = new THREE.Mesh(fsQuadGeom, inpaintMat);
    inpaintMesh.frustumCulled = false;
    inpaintScene.add(inpaintMesh);

    // 11 passes (odd count -> final pass lands directly in resultTarget with zero extra copy!)
    // First 9 passes propagate background depth & color across wide fast-turn gaps;
    // final 2 passes softly blend residual step boundaries strictly inside disoccluded pixels.
    var INPAINT_SCHEDULE = [
      { radius: 256.0, mode: 0 },
      { radius: 160.0, mode: 0 },
      { radius: 96.0,  mode: 0 },
      { radius: 56.0,  mode: 0 },
      { radius: 32.0,  mode: 0 },
      { radius: 16.0,  mode: 0 },
      { radius: 8.0,   mode: 0 },
      { radius: 4.0,   mode: 0 },
      { radius: 2.0,   mode: 0 },
      { radius: 3.5,   mode: 1 },
      { radius: 1.5,   mode: 1 }
    ];

    // --- Pass 2B: Sharp Mirror-Clone Jump-Flood Inpainting Scenes ---
    var jfaSeedScene = new THREE.Scene();
    var jfaSeedMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.JFA_SEED_FRAGMENT,
      uniforms: {
        uOriginalWarped: { value: null },
        uPrevPass: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / renderW, 1 / renderH) },
        uAspect: { value: 16 / 9 },
        uRadius: { value: 64.0 },
        uIsInit: { value: 1 }
      },
      depthTest: false,
      depthWrite: false
    });
    var jfaSeedMesh = new THREE.Mesh(fsQuadGeom, jfaSeedMat);
    jfaSeedMesh.frustumCulled = false;
    jfaSeedScene.add(jfaSeedMesh);

    var jfaResolveScene = new THREE.Scene();
    var jfaResolveMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.JFA_SHARP_RESOLVE_FRAGMENT,
      uniforms: {
        uOriginalWarped: { value: null },
        uSeedMap: { value: null },
        uPrevBaseColor: { value: null },
        uPrevBaseDepth: { value: null },
        uPrevBaseVelocity: { value: null },
        uDisplayInvProjection: { value: new THREE.Matrix4() },
        uDisplayMatrixWorld: { value: new THREE.Matrix4() },
        uPrevBaseViewProj: { value: new THREE.Matrix4() },
        uPrevBaseView: { value: new THREE.Matrix4() },
        uTexelSize: { value: new THREE.Vector2(1 / renderW, 1 / renderH) },
        uResolution: { value: new THREE.Vector2(renderW, renderH) },
        uWarpShiftUv: { value: new THREE.Vector2(0, 0) },
        uNear: { value: NEAR },
        uFar: { value: FAR },
        uSharpness: { value: 0.85 },
        uEdgeDither: { value: 1.0 },
        uDitherBandPx: { value: 28.0 },
        uCloneMode: { value: 0.0 },
        uUseTemporalHistory: { value: 0.0 },
        uNoisePhase: { value: 0.0 }
      },
      depthTest: false,
      depthWrite: false
    });
    var jfaResolveMesh = new THREE.Mesh(fsQuadGeom, jfaResolveMat);
    jfaResolveMesh.frustumCulled = false;
    jfaResolveScene.add(jfaResolveMesh);

    // 7 half-res JFA seed steps (odd count -> ends in jfaPing; 320 half-res texels = 640 full-res px,
    // full-screen reach at ~10x lower GPU cost) + 1 full-res resolve pass into resultTarget
    var JFA_RADII = [320.0, 160.0, 80.0, 40.0, 20.0, 8.0, 2.0];

    // --- Pass 2C: Simple Last-Frame Background Inpainting Scene ---
    var simpleInpaintScene = new THREE.Scene();
    var simpleInpaintMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.SIMPLE_LASTFRAME_INPAINT_FRAGMENT,
      uniforms: {
        uOriginalWarped: { value: null },
        uBaseColor: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / renderW, 1 / renderH) },
        uResolution: { value: new THREE.Vector2(renderW, renderH) },
        uOverscanScale: { value: 1.0 },
        uSharpness: { value: 0.9 },
        uEdgeDither: { value: 1.0 },
        uDitherBandPx: { value: 28.0 },
        uNoisePhase: { value: 0.0 }
      },
      depthTest: false,
      depthWrite: false
    });
    var simpleInpaintMesh = new THREE.Mesh(fsQuadGeom, simpleInpaintMat);
    simpleInpaintMesh.frustumCulled = false;
    simpleInpaintScene.add(simpleInpaintMesh);

    // --- Pass 3: Final Composite / Split-Screen Wiper Scene ---
    var compositeScene = new THREE.Scene();
    var compositeMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.COMPOSITE_FRAGMENT,
      uniforms: {
        uWarpedUnpred: { value: null },
        uInpaintUnpred: { value: null },
        uWarpedPred: { value: null },
        uInpaintPred: { value: null },
        uGroundTruth: { value: null },
        uBaseRaw: { value: null },
        uWeaponOverlay: { value: null },
        uShowWeapon: { value: 1.0 },
        uOverscanScale: { value: 1.0 },
        uSplitEnabled: { value: 0.0 },
        uSplitPos: { value: 0.5 },
        uLeftMode: { value: MODES.RAW_VOIDS },
        uRightMode: { value: MODES.INPAINTED },
        uDepthUsePred: { value: 0 },
        uResolution: { value: new THREE.Vector2(renderW, renderH) },
        uNear: { value: NEAR },
        uFar: { value: FAR },
        uShowLatencyDot: { value: 0.0 },
        uLatencyDotPos: { value: new THREE.Vector2(renderW * 0.5, renderH * 0.5) },
        uDpr: { value: 1.0 }
      },
      depthTest: false,
      depthWrite: false
    });
    var compositeMesh = new THREE.Mesh(fsQuadGeom, compositeMat);
    compositeMesh.frustumCulled = false;
    compositeScene.add(compositeMesh);

    // --- Pass 3B: FXAA 3.11 Post-Process Anti-Aliasing Scene ---
    var fxaaScene = new THREE.Scene();
    var fxaaMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.FXAA_FRAGMENT,
      uniforms: {
        uInputTex: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / renderW, 1 / renderH) },
        uSplitEnabled: { value: 0.0 },
        uSplitPos: { value: 0.5 }
      },
      depthTest: false,
      depthWrite: false
    });
    var fxaaMesh = new THREE.Mesh(fsQuadGeom, fxaaMat);
    fxaaMesh.frustumCulled = false;
    fxaaScene.add(fxaaMesh);

    // --- Pass 4: GPU Disocclusion Coverage Reduction Scene ---
    var coverageScene = new THREE.Scene();
    var coverageMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.COVERAGE_REDUCE_FRAGMENT,
      uniforms: {
        uWarpedUnpred: { value: null },
        uWarpedPred: { value: null },
        uCellSize: { value: new THREE.Vector2(1 / COV_W, 1 / COV_H) }
      },
      depthTest: false,
      depthWrite: false
    });
    var coverageMesh = new THREE.Mesh(fsQuadGeom, coverageMat);
    coverageMesh.frustumCulled = false;
    coverageScene.add(coverageMesh);

    // --- Pass 5: Screen-Space Reflections (SSR) & Copy Scenes ---
    var ssrScene = new THREE.Scene();
    var ssrMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.SSR_FRAGMENT,
      uniforms: {
        uBaseColor: { value: null },
        uBaseDepth: { value: null },
        uInvProjection: { value: new THREE.Matrix4() },
        uMatrixWorld: { value: new THREE.Matrix4() },
        uView: { value: new THREE.Matrix4() },
        uViewProj: { value: new THREE.Matrix4() },
        uResolution: { value: new THREE.Vector2(renderW, renderH) },
        uNear: { value: NEAR },
        uFar: { value: FAR }
      },
      depthTest: false,
      depthWrite: false
    });
    var ssrMesh = new THREE.Mesh(fsQuadGeom, ssrMat);
    ssrMesh.frustumCulled = false;
    ssrScene.add(ssrMesh);

    var copyScene = new THREE.Scene();
    var copyMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.COPY_FRAGMENT,
      uniforms: { uTex: { value: null } },
      depthTest: false,
      depthWrite: false
    });
    var copyMesh = new THREE.Mesh(fsQuadGeom, copyMat);
    copyMesh.frustumCulled = false;
    copyScene.add(copyMesh);

    var bidirInterpScene = new THREE.Scene();
    var bidirInterpMat = new THREE.ShaderMaterial({
      vertexShader: Shaders.FULLSCREEN_VERTEX,
      fragmentShader: Shaders.BIDIR_INTERP_FRAGMENT,
      uniforms: {
        uWarpedA: { value: null },
        uWarpedB: { value: null },
        uAlpha: { value: 0.5 }
      },
      depthTest: false,
      depthWrite: false
    });
    var bidirInterpMesh = new THREE.Mesh(fsQuadGeom, bidirInterpMat);
    bidirInterpMesh.frustumCulled = false;
    bidirInterpScene.add(bidirInterpMesh);

    var fgInterpViewProj = new THREE.Matrix4();

    var ssrViewProjTmp = new THREE.Matrix4();
    function applySsrPass(colorTarget, scratchTarget, cam, w, h) {
      ssrMat.uniforms.uBaseColor.value = colorTarget.texture;
      ssrMat.uniforms.uBaseDepth.value = colorTarget.depthTexture;
      ssrMat.uniforms.uInvProjection.value.copy(cam.projectionMatrixInverse);
      ssrMat.uniforms.uMatrixWorld.value.copy(cam.matrixWorld);
      ssrMat.uniforms.uView.value.copy(cam.matrixWorldInverse);
      ssrViewProjTmp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      ssrMat.uniforms.uViewProj.value.copy(ssrViewProjTmp);
      ssrMat.uniforms.uResolution.value.set(w, h);

      renderer.setRenderTarget(scratchTarget);
      renderer.render(ssrScene, quadCamera);

      // Copy SSR result back into colorTarget without touching its DepthTexture
      copyMat.uniforms.uTex.value = scratchTarget.texture;
      renderer.setRenderTarget(colorTarget);
      renderer.render(copyScene, quadCamera);
    }

    // Pipeline state & telemetry
    var lastBaseCaptureMs = -99999;
    var prevBaseGapMs = 16.67;
    var baseAccumMs = 0;
    var scheduledBaseIntervalMs = 16.67;
    var nextStutterAtMs = 0;
    var stutterFramesLeft = 0;
    var activeStutterDip = 0;
    var lastFluctLevel = 0;
    var lastFluctEnabled = false;
    var fgGenCountThisCycle = 0;
    var fgLastFrameWasGenerated = false;
    var fgCurrentSubStepMs = 0;
    var baseCaptureTimes = [];
    var displayFrameTimes = [];
    var fgOutputTimes = [];
    var recentFrameDeltas = [];
    var prevRenderNowMs = 0;
    var frameCounter = 0;
    var fgExtrapCamera = new THREE.PerspectiveCamera(FOV, 16 / 9, NEAR, FAR);
    var fgExtrapPos = new THREE.Vector3();
    var fgHeldActive = false;
    var fgHeldTargetClock = 0;
    var currentDpr = 1.0;
    var latDotNdcTmp = { x: 0, y: 0 };

    var STANDARD_HZ = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 160, 165, 180, 240, 300, 360];

    // 5-level organic GPU frame-rate fluctuation & traversal/shader-compile stutter profiles
    var FPS_FLUCT_PROFILES = [
      null,
      { maxFluct: 0.10, stutterProb: 0.0,  minGapSec: 99,  maxGapSec: 99,  dipMin: 0.0,  dipMax: 0.0,  multiFrameProb: 0.0  }, // 1: Normal (~10% gentle wave)
      { maxFluct: 0.14, stutterProb: 0.55, minGapSec: 4.5, maxGapSec: 7.5, dipMin: 0.25, dipMax: 0.35, multiFrameProb: 0.0  }, // 2: Mild
      { maxFluct: 0.16, stutterProb: 0.80, minGapSec: 2.8, maxGapSec: 5.0, dipMin: 0.45, dipMax: 0.55, multiFrameProb: 0.15 }, // 3: Uneven
      { maxFluct: 0.18, stutterProb: 0.92, minGapSec: 1.8, maxGapSec: 3.4, dipMin: 0.62, dipMax: 0.72, multiFrameProb: 0.25 }, // 4: Rough
      { maxFluct: 0.20, stutterProb: 1.00, minGapSec: 1.1, maxGapSec: 2.5, dipMin: 0.75, dipMax: 0.82, multiFrameProb: 0.35 }  // 5: Stutter Struggle (~20% wave + ~80% stutter dips)
    ];

    function sampleNextFluctuatedIntervalMs(targetMs, runAtDisplayHz, displayHz, nowMs, level) {
      var idx = Math.max(1, Math.min(5, Math.round(level || 1)));
      var prof = FPS_FLUCT_PROFILES[idx];
      var t = nowMs * 0.001;

      // Smooth organic GPU-load wave + tiny per-frame noise
      var wave =
        Math.sin(t * 2.71) * 0.50 +
        Math.sin(t * 7.35 + 1.3) * 0.32 +
        Math.sin(t * 16.4 + 2.9) * 0.18;
      var jitter = (Math.random() * 2.0 - 1.0) * 0.025;

      var fpsScale;
      if (runAtDisplayHz) {
        // Cannot exceed Display Hz VSync, so bias organic load drift downward (0% .. -maxFluct)
        var downFrac = Math.max(0.0, Math.min(1.0, wave * 0.5 + 0.5));
        fpsScale = 1.0 - downFrac * prof.maxFluct + jitter;
        fpsScale = Math.max(1.0 - prof.maxFluct, Math.min(1.0, fpsScale));
      } else {
        fpsScale = 1.0 + wave * prof.maxFluct + jitter;
        fpsScale = Math.max(1.0 - prof.maxFluct, Math.min(1.0 + prof.maxFluct, fpsScale));
      }

      // Periodic traversal / shader-compile stutter hitch injection
      if (prof.stutterProb > 0) {
        if (stutterFramesLeft <= 0 && nextStutterAtMs > 0 && nowMs >= nextStutterAtMs) {
          if (Math.random() <= prof.stutterProb) {
            activeStutterDip = prof.dipMin + Math.random() * (prof.dipMax - prof.dipMin);
            stutterFramesLeft = (Math.random() < prof.multiFrameProb) ? 2 : 1;
          }
          var gapSec = prof.minGapSec + Math.random() * (prof.maxGapSec - prof.minGapSec);
          nextStutterAtMs = nowMs + gapSec * 1000;
        }
        if (stutterFramesLeft > 0) {
          fpsScale = Math.max(0.16, 1.0 - activeStutterDip);
          stutterFramesLeft--;
        }
      }

      var minDisplayMs = 1000 / Math.max(20, displayHz);
      return Math.max(minDisplayMs, Math.min(450.0, targetMs / Math.max(0.16, fpsScale)));
    }

    function snapDisplayHz(rawHz) {
      var clamped = Math.max(20, Math.min(1000, rawHz));
      if (clamped <= 380) {
        for (var i = 0; i < STANDARD_HZ.length; i++) {
          var std = STANDARD_HZ[i];
          if (Math.abs(clamped - std) / std <= 0.065) {
            return std;
          }
        }
      }
      return Math.round(clamped);
    }

    var telemetry = {
      displayFps: 60,
      detectedDisplayHz: 60,
      baseFps: 60,
      fgFps: 60,
      fgActive: false,
      simulatedLatencyMs: 106.7,
      interpHoldbackMs: 0,
      interpHoldMode: 'none', // 'none' | 'classic' | 'postwarp' | 'predictive'
      engineLatencyMs: 90,
      frameIntervalMs: 16.7,
      predictionOffsetMs: 0,
      disoccludedUnpredPct: 0,
      disoccludedPredPct: 0,
      activeDisoccludedPct: 0,
      edgeVoidUnpredPct: 0,
      edgeVoidPredPct: 0,
      activeEdgeVoidPct: 0,
      warpAutoDisengaged: false,
      warpProcessMs: 0,
      warpTimerSource: 'CPU',
      baseCapturePulse: 0
    };

    function resize(cssWidth, cssHeight) {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      currentDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(cssWidth, cssHeight, false);

      var w = Math.max(64, Math.floor(cssWidth * dpr));
      var h = Math.max(64, Math.floor(cssHeight * dpr));

      var aspect = Math.max(0.2, cssWidth / Math.max(1, cssHeight));
      displayCamera.aspect = aspect;
      displayCamera.updateProjectionMatrix();
      baseCamera.aspect = aspect;
      baseCamera.updateProjectionMatrix();
      rawAimCamera.aspect = aspect;
      rawAimCamera.updateProjectionMatrix();
      fgExtrapCamera.aspect = aspect;
      fgExtrapCamera.updateProjectionMatrix();
      weaponCamera.aspect = aspect;
      weaponCamera.updateProjectionMatrix();

      allocateTargets(w, h);
      warpMat.uniforms.uBaseResolution.value.set(baseW, baseH);
      compositeMat.uniforms.uResolution.value.set(w, h);
      inpaintMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
      jfaSeedMat.uniforms.uTexelSize.value.set(1 / jfaW, 1 / jfaH);
      jfaSeedMat.uniforms.uAspect.value = aspect;
      jfaResolveMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
      jfaResolveMat.uniforms.uResolution.value.set(w, h);
      simpleInpaintMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
      simpleInpaintMat.uniforms.uResolution.value.set(w, h);
      fxaaMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    }

    function captureBaseBranch(branch, pose, nowMs, simClock, objectClockVal, renderMotionVectors, frameIntervalMs, targetMeta, showWeapon, enableSsr, forcePromote, livePoseNow, liveClockNow, liveObjectClockNow) {
      // Promote current slot to previous temporal-history slot once enough time has elapsed (~45ms),
      // whenever Base FPS is capped below ~35 FPS, or on every capture when Interpolation FG is active.
      var curSlot = getCurSlot(branch);
      var prevSlot = getPrevSlot(branch);
      if (curSlot.valid && (forcePromote || !prevSlot.valid || frameIntervalMs >= 28 || (nowMs - prevSlot.capturedAtMs) >= 48)) {
        branch.curIdx = 1 - branch.curIdx;
        curSlot = getCurSlot(branch);
      }

      cameraController.applyPoseToCamera(baseCamera, pose);
      baseCamera.updateMatrixWorld(true);

      renderer.setRenderTarget(curSlot.colorTarget);
      renderer.setClearColor(0x0c1320, 1.0);
      renderer.clear(true, true, false);
      renderer.render(worldScene, baseCamera);

      if (enableSsr && targets.ssrScratch) {
        applySsrPass(curSlot.colorTarget, targets.ssrScratch, baseCamera, baseW, baseH);
      }

      if (renderMotionVectors && sceneBundle.renderVelocityPass) {
        sceneBundle.renderVelocityPass(renderer, baseCamera, curSlot.velTarget);
      }

      curSlot.invProj.copy(baseCamera.projectionMatrixInverse);
      curSlot.matrixWorld.copy(baseCamera.matrixWorld);
      curSlot.viewMatrix.copy(baseCamera.matrixWorldInverse);
      curSlot.viewProj.multiplyMatrices(baseCamera.projectionMatrix, baseCamera.matrixWorldInverse);
      curSlot.posePos.copy(pose.pos);
      curSlot.poseYaw = pose.yaw;
      curSlot.posePitch = pose.pitch;
      if (pose.linVel) curSlot.poseLinVel.copy(pose.linVel);
      else curSlot.poseLinVel.set(0, 0, 0);
      curSlot.poseAngVelYaw = pose.angVelYaw || 0;
      curSlot.poseAngVelPitch = pose.angVelPitch || 0;
      curSlot.capturedAtMs = nowMs;
      curSlot.simClock = simClock;
      curSlot.objectClock = objectClockVal;
      curSlot.targetsPredicted = !!(targetMeta && targetMeta.predicted);
      curSlot.predHorizonSec = (targetMeta && targetMeta.predicted) ? targetMeta.horizonSec : 0;
      curSlot.predModel = (targetMeta && targetMeta.model) || 'velocity';
      // Effective timestamp the rendered targets already represent (prevents double-extrapolation!)
      curSlot.effectiveTargetClock = simClock + curSlot.predHorizonSec;
      if (livePoseNow) {
        curSlot.warpedPos.copy(livePoseNow.pos);
        curSlot.warpedYaw = livePoseNow.yaw;
        curSlot.warpedPitch = livePoseNow.pitch;
        curSlot.warpedClock = (typeof liveClockNow === 'number') ? liveClockNow : simClock;
        curSlot.warpedObjectClock = (typeof liveObjectClockNow === 'number') ? liveObjectClockNow : objectClockVal;
        curSlot.hasWarpedPose = true;
      } else {
        curSlot.hasWarpedPose = false;
      }
      curSlot.valid = true;
    }

    function runFrameWarp(branch, destWarpedTarget, tearThreshold, useMotionVectors, liveClock, liveObjectClock, overrideElapsedSec, overrideCam, overrideViewProj, overrideSlot) {
      var curSlot = overrideSlot || getCurSlot(branch);
      var warpCam = overrideCam || displayCamera;
      var warpVP = overrideViewProj || targetViewProj;
      // Only extrapolate the remaining time NOT already compensated by in-engine target prediction
      var elapsedSec = (typeof overrideElapsedSec === 'number')
        ? overrideElapsedSec
        : Math.max(-0.2, Math.min(0.35, liveClock - curSlot.effectiveTargetClock));
      // Rotating scene objects are NEVER part of Predictive Targets, so they always extrapolate from delayed objectClock
      var objElapsedSec = (typeof overrideElapsedSec === 'number')
        ? overrideElapsedSec
        : Math.max(-0.2, Math.min(0.35, liveObjectClock - curSlot.objectClock));

      warpMat.uniforms.uBaseColor.value = curSlot.colorTarget.texture;
      warpMat.uniforms.uBaseDepth.value = curSlot.colorTarget.depthTexture;
      warpMat.uniforms.uBaseVelocity.value = curSlot.velTarget.texture;
      warpMat.uniforms.uBaseInvProjection.value.copy(curSlot.invProj);
      warpMat.uniforms.uBaseMatrixWorld.value.copy(curSlot.matrixWorld);
      warpMat.uniforms.uTargetView.value.copy(warpCam.matrixWorldInverse);
      warpMat.uniforms.uTargetViewProjection.value.copy(warpVP);
      warpMat.uniforms.uBaseResolution.value.set(baseW, baseH);
      warpMat.uniforms.uTearThreshold.value = tearThreshold;
      warpMat.uniforms.uUseMotionVectors.value = useMotionVectors ? 1.0 : 0.0;
      warpMat.uniforms.uMotionElapsedSec.value = elapsedSec;
      warpMat.uniforms.uObjectMotionElapsedSec.value = objElapsedSec;

      renderer.setRenderTarget(destWarpedTarget);
      // Alpha = 0.0 unambiguously marks disoccluded void pixels
      renderer.setClearColor(0x000000, 0.0);
      renderer.clear(true, true, false);

      // Pass 0: main continuous surfaces + 1-pixel-exact foreground silhouette edges (dMin)
      warpMat.uniforms.uBridgePass.value = 0;
      renderer.render(warpScene, quadCamera);

      // Pass 1: 1-pixel-exact background silhouette edges (dMax) into the same Z-buffer
      warpMat.uniforms.uBridgePass.value = 1;
      renderer.render(warpScene, quadCamera);
    }

    var refViewPt = new THREE.Vector4(0, 0, -10.0, 1.0);
    var refWorldPt = new THREE.Vector4();
    var refClipPt = new THREE.Vector4();
    var edgeCheckPts = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
      [0, -1], [0, 1], [-1, 0], [1, 0]
    ];
    var edgeRayPt = new THREE.Vector4();

    // Instant 0-frame analytical viewport-edge void estimator (% of screen exposed off-frustum).
    // Handles rotation, translation, backward zoom-out, Overscan, and any combination in <0.005ms.
    function estimateInstantEdgeVoidPct(slot, dispCam) {
      if (!slot || !slot.valid) return 0;
      var maxOverX = 0;
      var maxOverY = 0;
      var refDepth = 8.0; // Mid-room reference plane
      for (var i = 0; i < edgeCheckPts.length; i++) {
        edgeRayPt.set(edgeCheckPts[i][0], edgeCheckPts[i][1], 0.5, 1.0);
        edgeRayPt.applyMatrix4(dispCam.projectionMatrixInverse);
        if (Math.abs(edgeRayPt.w) < 1e-5) continue;
        var vx = edgeRayPt.x / edgeRayPt.w;
        var vy = edgeRayPt.y / edgeRayPt.w;
        var vz = edgeRayPt.z / edgeRayPt.w;
        var scale = refDepth / Math.max(-vz, 0.001);
        refWorldPt.set(vx * scale, vy * scale, -refDepth, 1.0).applyMatrix4(dispCam.matrixWorld);
        refClipPt.copy(refWorldPt).applyMatrix4(slot.viewProj);
        if (refClipPt.w <= 0.01) {
          return 100.0;
        }
        var nx = Math.abs(refClipPt.x / refClipPt.w);
        var ny = Math.abs(refClipPt.y / refClipPt.w);
        if (nx > 1.0) maxOverX = Math.max(maxOverX, (nx - 1.0) * 0.5);
        if (ny > 1.0) maxOverY = Math.max(maxOverY, (ny - 1.0) * 0.5);
      }
      // Combine horizontal + vertical exposed border fraction into percentage (0..100%)
      var fracX = Math.min(1.0, maxOverX);
      var fracY = Math.min(1.0, maxOverY);
      var combined = 1.0 - (1.0 - fracX) * (1.0 - fracY);
      return combined * 100.0;
    }

    function computeRigidWarpShiftUv(curSlot, outVec2, overrideViewProj) {
      if (!curSlot.valid) {
        outVec2.set(0, 0);
        return;
      }
      refWorldPt.copy(refViewPt).applyMatrix4(curSlot.matrixWorld);
      refClipPt.copy(refWorldPt).applyMatrix4(overrideViewProj || targetViewProj);
      if (refClipPt.w > 0.01) {
        outVec2.set((refClipPt.x / refClipPt.w) * 0.5, (refClipPt.y / refClipPt.w) * 0.5);
      } else {
        outVec2.set(0, 0);
      }
    }

    function runInpainting(branch, warpedTarget, resultTarget, sharpness, edgeDither, ditherBandPx, useTemporalHistory, cloneMode, overrideCam, overrideViewProj) {
      var scale = renderH / 720.0;
      var s = Math.max(0, Math.min(1, sharpness));
      var bandPx = Math.max(4.0, (typeof ditherBandPx === 'number' ? ditherBandPx : 28.0) * scale);
      var curSlot = getCurSlot(branch);

      // Simple Last-Frame mode: reuse the un-reprojected last Base Render as a 100%-coverage
      // background layer behind the warped frame, dithering the void edge outward into valid pixels.
      if (cloneMode === 'lastframe' && curSlot.valid) {
        simpleInpaintMat.uniforms.uOriginalWarped.value = warpedTarget.texture;
        simpleInpaintMat.uniforms.uBaseColor.value = curSlot.colorTarget.texture;
        simpleInpaintMat.uniforms.uTexelSize.value.set(1 / renderW, 1 / renderH);
        simpleInpaintMat.uniforms.uResolution.value.set(renderW, renderH);
        simpleInpaintMat.uniforms.uOverscanScale.value = overscanScale;
        simpleInpaintMat.uniforms.uSharpness.value = s;
        simpleInpaintMat.uniforms.uEdgeDither.value = edgeDither ? 1.0 : 0.0;
        simpleInpaintMat.uniforms.uDitherBandPx.value = bandPx;
        simpleInpaintMat.uniforms.uNoisePhase.value = (frameCounter % 16);

        renderer.setRenderTarget(resultTarget);
        renderer.render(simpleInpaintScene, quadCamera);
        return;
      }

      var prevSlot = getPrevSlot(branch);
      var canUseTemporal = !!(useTemporalHistory && prevSlot.valid);

      // Pure 0% smoothness with dithering OFF and temporal history OFF uses classic smooth diffusion
      if (s <= 0.005 && !edgeDither && !canUseTemporal) {
        inpaintMat.uniforms.uOriginalWarped.value = warpedTarget.texture;
        inpaintMat.uniforms.uTexelSize.value.set(1 / renderW, 1 / renderH);

        var readTex = warpedTarget.texture;
        for (var i = 0; i < INPAINT_SCHEDULE.length; i++) {
          var step = INPAINT_SCHEDULE[i];
          var writeTarget = (i % 2 === 0) ? resultTarget : targets.inpaintScratch;

          inpaintMat.uniforms.uPrevPass.value = readTex;
          inpaintMat.uniforms.uRadius.value = Math.max(1.0, step.radius * scale);
          inpaintMat.uniforms.uPassMode.value = step.mode;

          renderer.setRenderTarget(writeTarget);
          renderer.render(inpaintScene, quadCamera);

          readTex = writeTarget.texture;
        }
        return;
      }

      // Unified Half-Res Jump-Flood Seed + Full-Res Temporal History Recovery + Sharpness + Edge Dithering
      jfaSeedMat.uniforms.uOriginalWarped.value = warpedTarget.texture;
      jfaSeedMat.uniforms.uTexelSize.value.set(1 / jfaW, 1 / jfaH);

      var prevTex = warpedTarget.texture;
      for (var j = 0; j < JFA_RADII.length; j++) {
        var dst = (j % 2 === 0) ? targets.jfaPing : targets.jfaPong;
        jfaSeedMat.uniforms.uPrevPass.value = prevTex;
        jfaSeedMat.uniforms.uRadius.value = Math.max(1.0, JFA_RADII[j] * scale);
        jfaSeedMat.uniforms.uIsInit.value = (j === 0) ? 1 : 0;

        renderer.setRenderTarget(dst);
        renderer.render(jfaSeedScene, quadCamera);
        prevTex = dst.texture;
      }

      computeRigidWarpShiftUv(curSlot, jfaResolveMat.uniforms.uWarpShiftUv.value, overrideViewProj);

      jfaResolveMat.uniforms.uOriginalWarped.value = warpedTarget.texture;
      jfaResolveMat.uniforms.uSeedMap.value = targets.jfaPing.texture;
      jfaResolveMat.uniforms.uTexelSize.value.set(1 / renderW, 1 / renderH);
      jfaResolveMat.uniforms.uResolution.value.set(renderW, renderH);
      jfaResolveMat.uniforms.uSharpness.value = s;
      jfaResolveMat.uniforms.uEdgeDither.value = edgeDither ? 1.0 : 0.0;
      jfaResolveMat.uniforms.uDitherBandPx.value = bandPx;
      jfaResolveMat.uniforms.uCloneMode.value = (cloneMode === 'mirror') ? 1.0 : 0.0;
      jfaResolveMat.uniforms.uUseTemporalHistory.value = canUseTemporal ? 1.0 : 0.0;
      if (canUseTemporal) {
        var inpaintCam = overrideCam || displayCamera;
        jfaResolveMat.uniforms.uPrevBaseColor.value = prevSlot.colorTarget.texture;
        jfaResolveMat.uniforms.uPrevBaseDepth.value = prevSlot.colorTarget.depthTexture;
        jfaResolveMat.uniforms.uPrevBaseVelocity.value = prevSlot.velTarget.texture;
        jfaResolveMat.uniforms.uDisplayInvProjection.value.copy(inpaintCam.projectionMatrixInverse);
        jfaResolveMat.uniforms.uDisplayMatrixWorld.value.copy(inpaintCam.matrixWorld);
        jfaResolveMat.uniforms.uPrevBaseViewProj.value.copy(prevSlot.viewProj);
        jfaResolveMat.uniforms.uPrevBaseView.value.copy(prevSlot.viewMatrix);
      }
      jfaResolveMat.uniforms.uNoisePhase.value = (frameCounter % 16);

      renderer.setRenderTarget(resultTarget);
      renderer.render(jfaResolveScene, quadCamera);
    }

    function measureDisocclusion(hasUnpred, hasPred) {
      coverageMat.uniforms.uWarpedUnpred.value = targets.warpedUnpred.texture;
      coverageMat.uniforms.uWarpedPred.value = targets.warpedPred.texture;

      renderer.setRenderTarget(coverageTarget);
      renderer.render(coverageScene, quadCamera);
      renderer.readRenderTargetPixels(coverageTarget, 0, 0, COV_W, COV_H, coverageBuffer);

      var sumU = 0;
      var sumP = 0;
      var edgeSumU = 0;
      var edgeSumP = 0;
      var edgeCount = 0;
      var totalPixels = COV_W * COV_H;
      for (var y = 0; y < COV_H; y++) {
        var isEdgeY = (y < 2 || y >= COV_H - 2);
        for (var x = 0; x < COV_W; x++) {
          var idx = (y * COV_W + x) * 4;
          var uVal = coverageBuffer[idx];
          var pVal = coverageBuffer[idx + 1];
          sumU += uVal;
          sumP += pVal;
          if (isEdgeY || x < 2 || x >= COV_W - 2) {
            edgeSumU += uVal;
            edgeSumP += pVal;
            edgeCount++;
          }
        }
      }

      if (hasUnpred) {
        telemetry.disoccludedUnpredPct = (sumU / (totalPixels * 255)) * 100;
        telemetry.edgeVoidUnpredPct = (edgeSumU / (edgeCount * 255)) * 100;
      }
      if (hasPred) {
        telemetry.disoccludedPredPct = (sumP / (totalPixels * 255)) * 100;
        telemetry.edgeVoidPredPct = (edgeSumP / (edgeCount * 255)) * 100;
      }
    }

    function resolveActiveModes(config) {
      var fullMode;
      if (config.viewMode === 'depth') {
        fullMode = MODES.DEPTH_BUFFER;
      } else if (config.viewMode === 'ground_truth') {
        fullMode = MODES.GROUND_TRUTH;
      } else if (config.frameWarp === false) {
        fullMode = MODES.RAW_NO_WARP;
      } else {
        if (config.predictiveInput) {
          fullMode = config.inpainting ? MODES.PRED_INPAINTED : MODES.PRED_VOIDS;
        } else {
          fullMode = config.inpainting ? MODES.INPAINTED : MODES.RAW_VOIDS;
        }
      }

      if (config.viewMode === 'split') {
        var left = config.splitLeft === 'active' ? fullMode : config.splitLeft;
        var right = config.splitRight === 'active' ? fullMode : config.splitRight;
        return { split: true, left: left, right: right };
      }

      return { split: false, left: fullMode, right: fullMode };
    }

    function modeUses(modes, targetMode) {
      return modes.left === targetMode || (modes.split && modes.right === targetMode);
    }

    function render(nowMs, config) {
      frameCounter++;

      // Track rolling Display FPS (0.6s window) and detect browser VSync Display Hz (or uncapped FPS up to 1000 Hz)
      var frameStepMs = (prevRenderNowMs > 0) ? Math.min(100.0, Math.max(0.1, nowMs - prevRenderNowMs)) : 16.67;
      if (prevRenderNowMs > 0) {
        var rawDelta = nowMs - prevRenderNowMs;
        if (rawDelta >= 0.25 && rawDelta <= 100.0) {
          recentFrameDeltas.push(rawDelta);
          if (recentFrameDeltas.length > 35) recentFrameDeltas.shift();
          if (recentFrameDeltas.length >= 10 && frameCounter % 6 === 0) {
            var sorted = recentFrameDeltas.slice().sort(function (a, b) { return a - b; });
            var medianDt = sorted[Math.floor(sorted.length * 0.5)];
            telemetry.detectedDisplayHz = snapDisplayHz(1000 / medianDt);
          }
        }
      }
      prevRenderNowMs = nowMs;

      displayFrameTimes.push(nowMs);
      while (displayFrameTimes.length > 2 && nowMs - displayFrameTimes[0] > 600) {
        displayFrameTimes.shift();
      }
      if (displayFrameTimes.length >= 2) {
        var spanSec = (displayFrameTimes[displayFrameTimes.length - 1] - displayFrameTimes[0]) * 0.001;
        if (spanSec > 0.05) {
          telemetry.displayFps = (displayFrameTimes.length - 1) / spanSec;
        }
      }

      var activeModes = resolveActiveModes(config);
      var displayHz = telemetry.detectedDisplayHz;
      var runAtDisplayHz = !!config.matchDisplayHz || !config.baseFpsCap || config.baseFpsCap >= displayHz;
      var effectiveTargetFps = runAtDisplayHz
        ? displayHz
        : Math.max(10, Math.min(config.baseFpsCap, displayHz));
      var targetIntervalMs = 1000 / effectiveTargetFps;
      var measuredBaseIntervalMs = telemetry.baseFps > 4 ? (1000 / telemetry.baseFps) : targetIntervalMs;
      // Use actual achieved Base Render frame time whenever VSync/GPU runs slower than the configured cap
      var effectiveFrameTimeMs = (measuredBaseIntervalMs > targetIntervalMs * 1.12)
        ? measuredBaseIntervalMs
        : targetIntervalMs;

      var engineLatencyMs = Math.max(0, config.engineLatencyMs);
      // Total Latency = actual Base Render frame time + Engine Pipeline Latency
      var totalLatencyMs = effectiveFrameTimeMs + engineLatencyMs;
      var rawPredHorizonMs = Math.max(0, config.predictionHorizonMs);
      // With Extrapolation Frame Gen + Predictive Input, predict 1/2 the jump so both the real
      // frame and the 1/2-gap FG frame minimize warp error before being corrected by live sampling.
      var fgEnabled = !!config.frameGen;
      var fgMode = config.frameGenMode || 'extrapolate'; // 'extrapolate' | 'interpolate'
      var fgInterp = fgEnabled && fgMode === 'interpolate';
      var fgMult = fgEnabled ? Math.max(2, Math.min(8, Math.round(config.frameGenMult || 2))) : 1;
      // With Frame Warp ON + Extrapolation FG, predict 1/2 the jump before live Frame Warp corrects it.
      // With Frame Warp OFF or Interpolation FG, use the full prediction horizon so Extrapolation is never penalized.
      var predHorizonMs = (fgEnabled && !fgInterp && config.frameWarp !== false) ? (rawPredHorizonMs * 0.5) : rawPredHorizonMs;
      var useMotionVectors = config.motionVectors !== false;
      var liveClock = sceneBundle.getTargetClock ? sceneBundle.getTargetClock() : 0;
      var liveObjectClock = sceneBundle.getObjectClock ? sceneBundle.getObjectClock() : 0;

      var curUnpred = getCurSlot(unpredBranch);
      var curPred = getCurSlot(predBranch);

      var needsUnpredWarp =
        modeUses(activeModes, MODES.RAW_VOIDS) ||
        modeUses(activeModes, MODES.INPAINTED) ||
        (modeUses(activeModes, MODES.DEPTH_BUFFER) && !config.predictiveInput) ||
        (!config.predictiveInput && config.frameWarp !== false);

      var needsPredWarp =
        modeUses(activeModes, MODES.PRED_VOIDS) ||
        modeUses(activeModes, MODES.PRED_INPAINTED) ||
        (modeUses(activeModes, MODES.DEPTH_BUFFER) && config.predictiveInput) ||
        (config.predictiveInput && config.frameWarp !== false);

      var needsUnpredBase =
        needsUnpredWarp ||
        !curUnpred.valid ||
        (modeUses(activeModes, MODES.RAW_NO_WARP) && (activeModes.split || !config.predictiveInput));

      var needsPredBase =
        needsPredWarp ||
        !curPred.valid ||
        (modeUses(activeModes, MODES.RAW_NO_WARP) && !activeModes.split && config.predictiveInput);

      var needsUnpredInpaint = modeUses(activeModes, MODES.INPAINTED);
      var needsPredInpaint = modeUses(activeModes, MODES.PRED_INPAINTED);
      var needsGroundTruth = modeUses(activeModes, MODES.GROUND_TRUTH);

      // --- 1. Base Render (Heavy Pass) at Independent FPS Cap + Optional Fluctuation/Stutter ---
      var fluctEnabled = !!config.fpsFluctuation;
      var fluctLevel = Math.max(1, Math.min(5, Math.round(config.fpsFluctuationLevel || 1)));
      if (fluctEnabled !== lastFluctEnabled || fluctLevel !== lastFluctLevel) {
        lastFluctEnabled = fluctEnabled;
        lastFluctLevel = fluctLevel;
        baseAccumMs = 0;
        stutterFramesLeft = 0;
        var initProf = FPS_FLUCT_PROFILES[fluctLevel];
        nextStutterAtMs = (fluctEnabled && initProf && initProf.stutterProb > 0)
          ? (nowMs + (0.6 + Math.random() * initProf.minGapSec * 0.65) * 1000)
          : 0;
        scheduledBaseIntervalMs = fluctEnabled
          ? sampleNextFluctuatedIntervalMs(targetIntervalMs, runAtDisplayHz, displayHz, nowMs, fluctLevel)
          : targetIntervalMs;
      }

      var shouldCaptureBase;
      if (!curUnpred.valid || !curPred.valid || lastBaseCaptureMs < 0) {
        shouldCaptureBase = true;
      } else if (fluctEnabled) {
        baseAccumMs += frameStepMs;
        shouldCaptureBase = baseAccumMs >= (scheduledBaseIntervalMs - 0.5);
      } else {
        shouldCaptureBase =
          runAtDisplayHz ||
          (nowMs - lastBaseCaptureMs) >= Math.max(1.0, targetIntervalMs - 2.0);
      }

      if (shouldCaptureBase) {
        // A frame rendered at effectiveTargetFps takes effectiveFrameTimeMs to finish plus engineLatencyMs
        // of extra engine/queue delay, so its input & world state come from (nowMs - totalLatencyMs).
        var delayedPose = cameraController.sampleHistoricalPose(nowMs, totalLatencyMs);
        var baseSimClock = Math.max(0, liveClock - totalLatencyMs * 0.001);
        var baseObjectClock = Math.max(0, liveObjectClock - totalLatencyMs * 0.001);
        var usePredTargets = !!config.predictiveTargets;
        var targetHorizonSec = predHorizonMs * 0.001;
        var predModel = config.predictionModel || 'velocity';
        var targetMeta = {
          predicted: usePredTargets,
          horizonSec: usePredTargets ? targetHorizonSec : 0,
          model: predModel
        };

        if (config.rotatingObjects && sceneBundle.applyRotatingObjectsAtClock) {
          // Rotating sculptures always render at delayed baseObjectClock (never predicted by Predictive Targets)
          sceneBundle.applyRotatingObjectsAtClock(baseObjectClock);
        }
        if (config.movingTargets) {
          if (usePredTargets && sceneBundle.applyTargetsPredicted) {
            sceneBundle.applyTargetsPredicted(baseSimClock, targetHorizonSec, predModel);
          } else if (sceneBundle.applyTargetsAtClock) {
            sceneBundle.applyTargetsAtClock(baseSimClock);
          }
        }

        var showWeapon = config.showWeapon !== false;
        var enableSsr = !!config.ssr;
        var livePoseNow = cameraController.getCurrentPose();
        if (needsUnpredBase) {
          captureBaseBranch(unpredBranch, delayedPose, nowMs, baseSimClock, baseObjectClock, useMotionVectors, effectiveFrameTimeMs, targetMeta, showWeapon, enableSsr, fgInterp, livePoseNow, liveClock, liveObjectClock);
        }
        if (needsPredBase) {
          var predictedPose = cameraController.predictPose(
            delayedPose,
            predHorizonMs,
            predModel
          );
          // Predictive Overshoot Guard (strictly for sudden stops & direction reversals):
          // Only discard a predicted capture when prediction is pushing significantly (predShift > 0.08),
          // the live camera has stopped or reversed relative to that push (motionAlign <= 0), AND the
          // already-rendered predicted slot is genuinely closer to the live camera. During initial
          // startup or continuous motion, motionAlign > 0 (or predShift ~ 0) so we NEVER skip captures.
          var maxPredHoldMs = Math.max(180, totalLatencyMs + 120);
          var curPredSlot = getCurSlot(predBranch);
          var skipPredOvershoot = false;
          if (config.predictiveOvershootGuard && !forcePredRefresh && curPredSlot.valid && (nowMs - curPredSlot.capturedAtMs) < maxPredHoldMs) {
            var predDx = predictedPose.pos.x - delayedPose.pos.x;
            var predDy = predictedPose.pos.y - delayedPose.pos.y;
            var predDz = predictedPose.pos.z - delayedPose.pos.z;
            var predDYaw = predictedPose.yaw - delayedPose.yaw;
            while (predDYaw > Math.PI) predDYaw -= Math.PI * 2;
            while (predDYaw < -Math.PI) predDYaw += Math.PI * 2;
            var predDPitch = predictedPose.pitch - delayedPose.pitch;

            var predShift =
              Math.sqrt(predDx * predDx + predDy * predDy + predDz * predDz) +
              Math.sqrt(predDYaw * predDYaw + predDPitch * predDPitch) * 2.2;

            var liveV = livePoseNow.instLinVel || livePoseNow.linVel;
            var liveYawV = (typeof livePoseNow.instAngVelYaw === 'number') ? livePoseNow.instAngVelYaw : livePoseNow.angVelYaw;
            var livePitchV = (typeof livePoseNow.instAngVelPitch === 'number') ? livePoseNow.instAngVelPitch : livePoseNow.angVelPitch;

            var motionAlign =
              predDx * liveV.x +
              predDy * liveV.y +
              predDz * liveV.z +
              (predDYaw * liveYawV + predDPitch * livePitchV) * 4.84;

            if (predShift > 0.04 && motionAlign <= 0.001) {
              var curPredErr = computePoseDistance(
                curPredSlot.posePos, curPredSlot.poseYaw, curPredSlot.posePitch,
                livePoseNow.pos, livePoseNow.yaw, livePoseNow.pitch
              );
              var newPredErr = computePoseDistance(
                predictedPose.pos, predictedPose.yaw, predictedPose.pitch,
                livePoseNow.pos, livePoseNow.yaw, livePoseNow.pitch
              );
              if (newPredErr > curPredErr + 0.002) {
                skipPredOvershoot = true;
              }
            }
          }
          if (!skipPredOvershoot) {
            captureBaseBranch(predBranch, predictedPose, nowMs, baseSimClock, baseObjectClock, useMotionVectors, effectiveFrameTimeMs, targetMeta, showWeapon, enableSsr, fgInterp, livePoseNow, liveClock, liveObjectClock);
            forcePredRefresh = false;
          }
        }

        // Restore live target & rotating object poses immediately for Ground Truth and display-rate raycasts
        if (sceneBundle.applyTargetsAtClock && config.movingTargets) {
          sceneBundle.applyTargetsAtClock(liveClock);
        }
        if (sceneBundle.applyRotatingObjectsAtClock && config.rotatingObjects) {
          sceneBundle.applyRotatingObjectsAtClock(liveObjectClock);
        }

        if (lastBaseCaptureMs > 0) {
          var measuredGap = nowMs - lastBaseCaptureMs;
          if (measuredGap >= 8.0 && measuredGap <= 500.0) {
            prevBaseGapMs = prevBaseGapMs * 0.65 + measuredGap * 0.35;
          }
        } else {
          prevBaseGapMs = targetIntervalMs;
        }
        lastBaseCaptureMs = nowMs;
        if (fluctEnabled) {
          // Consume scheduled interval (clamped so a long stutter never triggers a catch-up burst)
          baseAccumMs = Math.max(0, Math.min(targetIntervalMs * 0.45, baseAccumMs - scheduledBaseIntervalMs));
          scheduledBaseIntervalMs = sampleNextFluctuatedIntervalMs(targetIntervalMs, runAtDisplayHz, displayHz, nowMs, fluctLevel);
        } else {
          baseAccumMs = 0;
          scheduledBaseIntervalMs = targetIntervalMs;
        }
        fgGenCountThisCycle = 0;
        telemetry.baseCapturePulse = 1.0;

        baseCaptureTimes.push(nowMs);
        var baseWinMs = fluctEnabled ? 900 : 1200;
        while (baseCaptureTimes.length > 2 && nowMs - baseCaptureTimes[0] > baseWinMs) {
          baseCaptureTimes.shift();
        }
      } else {
        telemetry.baseCapturePulse = Math.max(0, telemetry.baseCapturePulse - 0.08);
      }

      // Presentation cadence:
      // - FG OFF: present once per real Base Render tick (1x Base FPS — pure latency reduction)
      // - FG ON:  present on Real Base tick AND at k/N of the previous real frame gap (k = 1..fgMult-1)
      var fgGapMs = Math.max(8.0, prevBaseGapMs || targetIntervalMs);
      var fgStepMs = fgGapMs / fgMult;
      var sinceBaseMs = nowMs - lastBaseCaptureMs;
      var nextFgSlot = fgGenCountThisCycle + 1;
      var isFgSubTick =
        fgEnabled &&
        !shouldCaptureBase &&
        nextFgSlot < fgMult &&
        (sinceBaseMs >= Math.max(1.0, nextFgSlot * fgStepMs - 2.5));
      var isFgOutputTick = shouldCaptureBase || isFgSubTick;
      if (fgEnabled) {
        if (shouldCaptureBase) {
          fgLastFrameWasGenerated = false;
          fgCurrentSubStepMs = 0;
          fgOutputTimes.push(nowMs);
        } else if (isFgSubTick) {
          // Advance slot count (handles display Hz caps cleanly if multiple sub-slots elapsed)
          var targetSlot = Math.min(fgMult - 1, Math.max(nextFgSlot, Math.round(sinceBaseMs / fgStepMs)));
          fgGenCountThisCycle = targetSlot;
          fgLastFrameWasGenerated = true;
          fgCurrentSubStepMs = targetSlot * fgStepMs;
          fgOutputTimes.push(nowMs);
        }
        while (fgOutputTimes.length > 2 && nowMs - fgOutputTimes[0] > 1200) {
          fgOutputTimes.shift();
        }
      } else {
        fgLastFrameWasGenerated = false;
        fgCurrentSubStepMs = 0;
        fgOutputTimes.length = 0;
      }

      // Compute Base Render FPS and Extrapolation FG FPS readouts cleanly
      if (runAtDisplayHz && !fluctEnabled) {
        telemetry.baseFps = telemetry.displayFps;
      } else if (baseCaptureTimes.length >= 2) {
        var baseSpan = (baseCaptureTimes[baseCaptureTimes.length - 1] - baseCaptureTimes[0]) * 0.001;
        if (baseSpan > 0.15) {
          telemetry.baseFps = (baseCaptureTimes.length - 1) / baseSpan;
        } else {
          telemetry.baseFps = effectiveTargetFps;
        }
      } else {
        telemetry.baseFps = effectiveTargetFps;
      }

      telemetry.fgActive = fgEnabled;
      if (fgEnabled) {
        if (fgOutputTimes.length >= 2) {
          var fgSpan = (fgOutputTimes[fgOutputTimes.length - 1] - fgOutputTimes[0]) * 0.001;
          telemetry.fgFps = (fgSpan > 0.15)
            ? ((fgOutputTimes.length - 1) / fgSpan)
            : Math.min(telemetry.displayFps, telemetry.baseFps * fgMult);
        } else {
          telemetry.fgFps = Math.min(telemetry.displayFps, telemetry.baseFps * fgMult);
        }
      } else {
        telemetry.fgFps = telemetry.displayFps;
      }

      // --- 2. Update Current Display Camera Pose (60+ FPS) & Time the Full Frame Warp + Inpaint Stage ---
      var wantDisocclusionRead =
        (nowMs - lastDisocclusionReadMs >= 200) &&
        !(config.viewMode === 'full' && config.frameWarp === false);

      pollGpuTimerQueries(nowMs);
      var activeWarpQuery = null;
      var warpCpuStart = performance.now();
      if (isFgOutputTick && !wantDisocclusionRead && timerExt && pendingGpuQueries.length < 4) {
        activeWarpQuery = glCtx.createQuery();
        glCtx.beginQuery(timerExt.TIME_ELAPSED_EXT, activeWarpQuery);
      }

      var currentPose = cameraController.getCurrentPose();
      cameraController.applyPoseToCamera(displayCamera, currentPose);
      displayCamera.updateMatrixWorld(true);
      targetViewProj.multiplyMatrices(displayCamera.projectionMatrix, displayCamera.matrixWorldInverse);

      // Instant 0-frame Auto-Disengage check (re-evaluates activeModes BEFORE running Frame Warp/Inpaint!)
      if (config.viewMode === 'full' && config.frameWarp !== false && config.autoDisengageWarp) {
        var checkSlot = config.predictiveInput ? getCurSlot(predBranch) : getCurSlot(unpredBranch);
        var instantEdgePct = estimateInstantEdgeVoidPct(checkSlot, displayCamera);
        var gpuEdgePct = config.predictiveInput ? telemetry.edgeVoidPredPct : telemetry.edgeVoidUnpredPct;
        var effEdgePct = Math.max(instantEdgePct, telemetry.warpAutoDisengaged ? instantEdgePct : gpuEdgePct * 0.5);
        telemetry.activeEdgeVoidPct = effEdgePct;

        var tolPct = (typeof config.edgeVoidTolerancePct === 'number') ? config.edgeVoidTolerancePct : 25;
        // Small 1.5% hysteresis prevents flicker right on the threshold
        var disengageNow = telemetry.warpAutoDisengaged
          ? (effEdgePct > Math.max(1.0, tolPct - 1.5))
          : (effEdgePct > tolPct);
        telemetry.warpAutoDisengaged = disengageNow;
        if (disengageNow) {
          activeModes = { split: false, left: MODES.RAW_NO_WARP, right: MODES.RAW_NO_WARP };
          needsUnpredWarp = false;
          needsPredWarp = false;
          needsUnpredInpaint = false;
          needsPredInpaint = false;
        }
      } else {
        telemetry.warpAutoDisengaged = false;
      }

      // --- 3. Frame Warp Pass (Depth Reprojection + Per-Pixel 3D Motion Vector Extrapolation / Bidirectional Interpolation) ---
      var activeFgBranch = config.predictiveInput ? predBranch : unpredBranch;
      var fgPrevSlot = getPrevSlot(activeFgBranch);
      var fgCurSlot = getCurSlot(activeFgBranch);
      var canBidirInterp = fgInterp && config.viewMode === 'full' && fgPrevSlot.valid && fgCurSlot.valid;

      // Pure Extrapolation FG (Frame Warp OFF + Extrapolate mode on generated sub-ticks)
      var pureExtrapFgFrame = fgEnabled && !fgInterp && config.viewMode === 'full' && config.frameWarp === false && fgLastFrameWasGenerated;
      var fgExtrapViewProj = null;
      var fgExtrapSec = fgCurrentSubStepMs * 0.001;
      if (pureExtrapFgFrame) {
        if (fgCurSlot.valid) {
          fgExtrapPos.copy(fgCurSlot.posePos).addScaledVector(fgCurSlot.poseLinVel, fgExtrapSec);
          cameraController.applyPoseToCamera(fgExtrapCamera, {
            pos: fgExtrapPos,
            yaw: fgCurSlot.poseYaw + fgCurSlot.poseAngVelYaw * fgExtrapSec,
            pitch: Math.max(-1.35, Math.min(1.35, fgCurSlot.posePitch + fgCurSlot.poseAngVelPitch * fgExtrapSec))
          });
          fgExtrapCamera.updateMatrixWorld(true);
          fgExtrapViewProj = fgInterpViewProj.multiplyMatrices(fgExtrapCamera.projectionMatrix, fgExtrapCamera.matrixWorldInverse);
          var fgOutMode = config.predictiveInput
            ? (config.inpainting ? MODES.PRED_INPAINTED : MODES.PRED_VOIDS)
            : (config.inpainting ? MODES.INPAINTED : MODES.RAW_VOIDS);
          activeModes = { split: false, left: fgOutMode, right: fgOutMode };
          if (config.predictiveInput) {
            needsPredWarp = true;
            needsPredInpaint = !!config.inpainting;
          } else {
            needsUnpredWarp = true;
            needsUnpredInpaint = !!config.inpainting;
          }
        }
      }

      // Bidirectional Interpolation FG (Optimal minimum-latency schedule: holdback = (N-1)/N * T_base):
      //   Slot k = 0..N-2 -> alpha = (k+1)/N (interpolated between A and B immediately when B arrives)
      //   Slot k = N-1    -> alpha = 1.0     (held Frame B presented right before Frame C arrives)
      // Three modes:
      //   1) Frame Warp OFF                  : Classic FSR3/DLSS FG (base + engine + (N-1)/N * T_base holdback)
      //   2) Frame Warp ON  + Predictive OFF : Held Frame-Warped Interpolation ((N-1)/N * T_base holdback, 0 engine lag!)
      //   3) Frame Warp ON  + Predictive ON  : Zero-Holdback Predictive Bidirectional Interpolation (0 holdback!)
      var interpStep = fgGenCountThisCycle + 1; // 1 .. fgMult
      var interpAlphaRaw = Math.min(1.0, interpStep / fgMult);
      var interpIsHeldRealTick = (interpStep >= fgMult);
      var interpClassicHold = canBidirInterp && config.frameWarp === false;
      var interpPostWarpHold = canBidirInterp && config.frameWarp !== false && !telemetry.warpAutoDisengaged && !config.predictiveInput && fgPrevSlot.hasWarpedPose && fgCurSlot.hasWarpedPose;
      var interpPredictiveLive = canBidirInterp && config.frameWarp !== false && !telemetry.warpAutoDisengaged && !!config.predictiveInput;

      var useBidirInterpNow =
        interpPredictiveLive ||
        (interpClassicHold && !interpIsHeldRealTick) ||
        (interpPostWarpHold && !interpIsHeldRealTick);
      var usePostWarpHeldEndpoint = interpPostWarpHold && interpIsHeldRealTick;

      if (interpClassicHold && interpIsHeldRealTick) {
        // Classic FSR3 final sub-tick: present held real Frame B cleanly
        activeModes = { split: false, left: MODES.RAW_NO_WARP, right: MODES.RAW_NO_WARP };
        needsUnpredWarp = false;
        needsPredWarp = false;
        needsUnpredInpaint = false;
        needsPredInpaint = false;
      } else if (useBidirInterpNow || usePostWarpHeldEndpoint) {
        var interpMode = config.predictiveInput
          ? (config.inpainting ? MODES.PRED_INPAINTED : MODES.PRED_VOIDS)
          : (config.inpainting ? MODES.INPAINTED : MODES.RAW_VOIDS);
        activeModes = { split: false, left: interpMode, right: interpMode };
        if (config.predictiveInput) {
          needsPredWarp = true;
          needsPredInpaint = !!config.inpainting;
        } else {
          needsUnpredWarp = true;
          needsUnpredInpaint = !!config.inpainting;
        }
      }

      var tearThreshold = activeTearThreshold;
      var activeInpaintCam = undefined;
      var activeInpaintVp = undefined;
      if (isFgOutputTick) {
        fgHeldActive = false;
        if (useBidirInterpNow) {
          var interpAlpha = Math.max(0.05, Math.min(0.95, interpAlphaRaw));
          var destTarget = config.predictiveInput ? targets.warpedPred : targets.warpedUnpred;
          var warpCamUse = displayCamera;
          var warpVpUse = targetViewProj;
          var warpClockUse = liveClock;
          var warpObjClockUse = liveObjectClock;
          var elapsedA = undefined;
          var elapsedB = undefined;

          if (interpClassicHold) {
            // Classic FSR3 Interpolation between delayed prevSlot (A) and curSlot (B) at alpha = (k+1)/N
            fgExtrapPos.lerpVectors(fgPrevSlot.posePos, fgCurSlot.posePos, interpAlpha);
            var dYawI = fgCurSlot.poseYaw - fgPrevSlot.poseYaw;
            while (dYawI > Math.PI) dYawI -= Math.PI * 2;
            while (dYawI < -Math.PI) dYawI += Math.PI * 2;
            cameraController.applyPoseToCamera(fgExtrapCamera, {
              pos: fgExtrapPos,
              yaw: fgPrevSlot.poseYaw + dYawI * interpAlpha,
              pitch: fgPrevSlot.posePitch + (fgCurSlot.posePitch - fgPrevSlot.posePitch) * interpAlpha
            });
            fgExtrapCamera.updateMatrixWorld(true);
            fgInterpViewProj.multiplyMatrices(fgExtrapCamera.projectionMatrix, fgExtrapCamera.matrixWorldInverse);
            warpCamUse = fgExtrapCamera;
            warpVpUse = fgInterpViewProj;
            activeInpaintCam = fgExtrapCamera;
            activeInpaintVp = fgInterpViewProj;
            var slotDtSec = Math.max(0.004, Math.min(0.25, (fgCurSlot.capturedAtMs - fgPrevSlot.capturedAtMs) * 0.001));
            elapsedA = interpAlpha * slotDtSec;
            elapsedB = -(1.0 - interpAlpha) * slotDtSec;
            fgHeldActive = true;
            fgHeldTargetClock = fgPrevSlot.effectiveTargetClock + (fgCurSlot.effectiveTargetClock - fgPrevSlot.effectiveTargetClock) * interpAlpha;
          } else if (interpPostWarpHold) {
            // Held Frame-Warped Interpolation between prevSlot's live warped pose (A) and curSlot's live warped pose (B)
            fgExtrapPos.lerpVectors(fgPrevSlot.warpedPos, fgCurSlot.warpedPos, interpAlpha);
            var dYawW = fgCurSlot.warpedYaw - fgPrevSlot.warpedYaw;
            while (dYawW > Math.PI) dYawW -= Math.PI * 2;
            while (dYawW < -Math.PI) dYawW += Math.PI * 2;
            cameraController.applyPoseToCamera(fgExtrapCamera, {
              pos: fgExtrapPos,
              yaw: fgPrevSlot.warpedYaw + dYawW * interpAlpha,
              pitch: fgPrevSlot.warpedPitch + (fgCurSlot.warpedPitch - fgPrevSlot.warpedPitch) * interpAlpha
            });
            fgExtrapCamera.updateMatrixWorld(true);
            fgInterpViewProj.multiplyMatrices(fgExtrapCamera.projectionMatrix, fgExtrapCamera.matrixWorldInverse);
            warpCamUse = fgExtrapCamera;
            warpVpUse = fgInterpViewProj;
            activeInpaintCam = fgExtrapCamera;
            activeInpaintVp = fgInterpViewProj;
            warpClockUse = fgPrevSlot.warpedClock + (fgCurSlot.warpedClock - fgPrevSlot.warpedClock) * interpAlpha;
            warpObjClockUse = fgPrevSlot.warpedObjectClock + (fgCurSlot.warpedObjectClock - fgPrevSlot.warpedObjectClock) * interpAlpha;
            fgHeldActive = true;
            fgHeldTargetClock = warpClockUse;
          }

          // Forward-warp prevSlot (A) and backward/forward-warp curSlot (B) into the exact same pose
          runFrameWarp(activeFgBranch, targets.warpedInterpA, tearThreshold, useMotionVectors, warpClockUse, warpObjClockUse, elapsedA, warpCamUse, warpVpUse, fgPrevSlot);
          runFrameWarp(activeFgBranch, targets.warpedInterpB, tearThreshold, useMotionVectors, warpClockUse, warpObjClockUse, elapsedB, warpCamUse, warpVpUse, fgCurSlot);

          // Bidirectional depth-aware merge into destTarget (fills disocclusions with real pixels!)
          bidirInterpMat.uniforms.uWarpedA.value = targets.warpedInterpA.texture;
          bidirInterpMat.uniforms.uWarpedB.value = targets.warpedInterpB.texture;
          bidirInterpMat.uniforms.uAlpha.value = interpAlpha;
          renderer.setRenderTarget(destTarget);
          renderer.render(bidirInterpScene, quadCamera);
        } else if (usePostWarpHeldEndpoint) {
          // Final sub-tick of Held Frame-Warped Interpolation: present held Frame-Warped B cleanly (exact (N-1)/N * T_base holdback)
          cameraController.applyPoseToCamera(fgExtrapCamera, {
            pos: fgCurSlot.warpedPos,
            yaw: fgCurSlot.warpedYaw,
            pitch: fgCurSlot.warpedPitch
          });
          fgExtrapCamera.updateMatrixWorld(true);
          fgInterpViewProj.multiplyMatrices(fgExtrapCamera.projectionMatrix, fgExtrapCamera.matrixWorldInverse);
          activeInpaintCam = fgExtrapCamera;
          activeInpaintVp = fgInterpViewProj;
          fgHeldActive = true;
          fgHeldTargetClock = fgCurSlot.warpedClock;
          runFrameWarp(unpredBranch, targets.warpedUnpred, tearThreshold, useMotionVectors, fgCurSlot.warpedClock, fgCurSlot.warpedObjectClock, undefined, fgExtrapCamera, fgInterpViewProj, fgCurSlot);
        } else {
          if (pureExtrapFgFrame) {
            activeInpaintCam = fgExtrapCamera;
            activeInpaintVp = fgExtrapViewProj;
            fgHeldActive = true;
            fgHeldTargetClock = fgCurSlot.effectiveTargetClock + fgExtrapSec;
          }
          if (needsUnpredWarp) {
            runFrameWarp(
              unpredBranch, targets.warpedUnpred, tearThreshold, useMotionVectors, liveClock, liveObjectClock,
              pureExtrapFgFrame ? fgExtrapSec : undefined,
              pureExtrapFgFrame ? fgExtrapCamera : undefined,
              pureExtrapFgFrame ? fgExtrapViewProj : undefined
            );
          }
          if (needsPredWarp) {
            runFrameWarp(
              predBranch, targets.warpedPred, tearThreshold, useMotionVectors, liveClock, liveObjectClock,
              pureExtrapFgFrame ? fgExtrapSec : undefined,
              pureExtrapFgFrame ? fgExtrapCamera : undefined,
              pureExtrapFgFrame ? fgExtrapViewProj : undefined
            );
          }
        }

        // --- 4. Multi-Step Depth-Aware + Temporal History Inpainting Pass ---
        var sharpness = (typeof config.inpaintSharpness === 'number') ? config.inpaintSharpness : 0.85;
        var edgeDither = !!config.inpaintEdgeDither;
        var ditherBandPx = (typeof config.inpaintDitherBandPx === 'number') ? config.inpaintDitherBandPx : 28;
        var cloneMode = config.inpaintCloneMode || 'translate';
        if (needsUnpredInpaint) {
          runInpainting(unpredBranch, targets.warpedUnpred, targets.inpaintUnpred, sharpness, edgeDither, ditherBandPx, useMotionVectors, cloneMode, activeInpaintCam, activeInpaintVp);
        }
        if (needsPredInpaint) {
          runInpainting(predBranch, targets.warpedPred, targets.inpaintPred, sharpness, edgeDither, ditherBandPx, useMotionVectors, cloneMode, activeInpaintCam, activeInpaintVp);
        }
      }

      // --- 5. Optional Ground-Truth Zero-Latency Reference Pass ---
      if (needsGroundTruth) {
        renderer.setRenderTarget(targets.groundTruth);
        renderer.setClearColor(0x0c1320, 1.0);
        renderer.clear(true, true, false);
        renderer.render(worldScene, displayCamera);
        if (config.ssr && targets.ssrGtScratch) {
          applySsrPass(targets.groundTruth, targets.ssrGtScratch, displayCamera, renderW, renderH);
        }
      }

      // --- 5B. View-Space FPS Weapon Overlay Pass ---
      var showWeaponNow = !!(config.showWeapon !== false && sceneBundle.weaponScene);
      if (sceneBundle.setWeaponVisible) {
        sceneBundle.setWeaponVisible(showWeaponNow);
      }
      if (showWeaponNow) {
        var updateWeaponNow = isFgOutputTick || config.viewMode !== 'full';
        if (updateWeaponNow) {
          renderer.setRenderTarget(targets.weaponOverlay);
          renderer.setClearColor(0x000000, 0.0);
          renderer.clear(true, true, false);
          renderer.render(sceneBundle.weaponScene, weaponCamera);
        }
      }

      // --- 7. Final Composite & Split-Screen Wipe Pass to Canvas ---
      var usePredRaw = !activeModes.split && config.predictiveInput;
      var activeRawBranch = usePredRaw ? predBranch : unpredBranch;
      // Optimal minimum-latency Interpolation presents held Frame B (curSlot) on the final sub-tick
      var activeRawSlot = getCurSlot(activeRawBranch);
      compositeMat.uniforms.uWarpedUnpred.value = targets.warpedUnpred.texture;
      compositeMat.uniforms.uInpaintUnpred.value = targets.inpaintUnpred.texture;
      compositeMat.uniforms.uWarpedPred.value = targets.warpedPred.texture;
      compositeMat.uniforms.uInpaintPred.value = targets.inpaintPred.texture;
      compositeMat.uniforms.uGroundTruth.value = targets.groundTruth.texture;
      compositeMat.uniforms.uBaseRaw.value = activeRawSlot.colorTarget.texture;
      compositeMat.uniforms.uWeaponOverlay.value = targets.weaponOverlay.texture;
      compositeMat.uniforms.uShowWeapon.value = showWeaponNow ? 1.0 : 0.0;
      compositeMat.uniforms.uOverscanScale.value = overscanScale;
      compositeMat.uniforms.uSplitEnabled.value = activeModes.split ? 1.0 : 0.0;
      compositeMat.uniforms.uSplitPos.value = config.splitPos;
      compositeMat.uniforms.uLeftMode.value = activeModes.left;
      compositeMat.uniforms.uRightMode.value = activeModes.right;
      compositeMat.uniforms.uDepthUsePred.value = config.predictiveInput ? 1 : 0;
      if (config.latencyDot) {
        getLiveLatencyOffsetNdc(config, latDotNdcTmp);
        compositeMat.uniforms.uShowLatencyDot.value = 1.0;
        compositeMat.uniforms.uLatencyDotPos.value.set(
          (0.5 + latDotNdcTmp.x * 0.5) * renderW,
          (0.5 + latDotNdcTmp.y * 0.5) * renderH
        );
        compositeMat.uniforms.uDpr.value = currentDpr;
      } else {
        compositeMat.uniforms.uShowLatencyDot.value = 0.0;
      }

      if (config.antialias !== false) {
        renderer.setRenderTarget(targets.aaComposite);
        renderer.render(compositeScene, quadCamera);

        fxaaMat.uniforms.uInputTex.value = targets.aaComposite.texture;
        fxaaMat.uniforms.uTexelSize.value.set(1 / renderW, 1 / renderH);
        fxaaMat.uniforms.uSplitEnabled.value = activeModes.split ? 1.0 : 0.0;
        fxaaMat.uniforms.uSplitPos.value = config.splitPos;

        renderer.setRenderTarget(null);
        renderer.render(fxaaScene, quadCamera);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(compositeScene, quadCamera);
      }

      // Finish timing the full input-to-Frame-Warp+Inpaint+Composite stage (before GPU readback)
      if (activeWarpQuery) {
        glCtx.endQuery(timerExt.TIME_ELAPSED_EXT);
        pendingGpuQueries.push({ query: activeWarpQuery, createdAt: nowMs });
      }
      if (isFgOutputTick) {
        var warpCpuElapsed = performance.now() - warpCpuStart;
        cpuWarpMsEma = (frameCounter <= 2) ? warpCpuElapsed : (cpuWarpMsEma * 0.82 + warpCpuElapsed * 0.18);
      }
      telemetry.warpProcessMs = hasValidGpuTimer ? gpuWarpMsEma : cpuWarpMsEma;
      telemetry.warpTimerSource = hasValidGpuTimer ? 'GPU' : 'CPU';

      // --- 6. Time-Throttled GPU Disoccluded Pixel % Readback (~5 Hz, never colliding with GPU timer queries) ---
      if (wantDisocclusionRead && (needsUnpredWarp || needsPredWarp)) {
        lastDisocclusionReadMs = nowMs;
        measureDisocclusion(needsUnpredWarp, needsPredWarp);
      }

      // Active telemetry summary: Simulated Latency = Effective Base Frame Time + Engine Pipeline Latency
      // Plus exact minimum-latency Interpolation holdback = ((N - 1) / N) * Effective Base Frame Time
      var interpHoldbackMs = ((fgMult - 1) / fgMult) * effectiveFrameTimeMs;
      telemetry.engineLatencyMs = engineLatencyMs;
      telemetry.frameIntervalMs = effectiveFrameTimeMs;
      telemetry.simulatedLatencyMs = totalLatencyMs;
      if (fgInterp && config.viewMode === 'full') {
        if (config.frameWarp === false || telemetry.warpAutoDisengaged) {
          telemetry.interpHoldMode = 'classic';
          telemetry.interpHoldbackMs = interpHoldbackMs;
        } else if (!config.predictiveInput) {
          telemetry.interpHoldMode = 'postwarp';
          telemetry.interpHoldbackMs = interpHoldbackMs;
        } else {
          telemetry.interpHoldMode = 'predictive';
          telemetry.interpHoldbackMs = 0;
        }
      } else {
        telemetry.interpHoldMode = 'none';
        telemetry.interpHoldbackMs = 0;
      }
      telemetry.predictionOffsetMs = config.predictiveInput ? predHorizonMs : 0;
      if (config.viewMode === 'full' && (config.frameWarp === false || telemetry.warpAutoDisengaged)) {
        telemetry.activeDisoccludedPct = 0.0;
      } else {
        telemetry.activeDisoccludedPct = config.predictiveInput
          ? telemetry.disoccludedPredPct
          : telemetry.disoccludedUnpredPct;
      }
    }

    function forceBaseCapture() {
      lastBaseCaptureMs = -99999;
      baseAccumMs = 0;
      stutterFramesLeft = 0;
      baseCaptureTimes.length = 0;
      fgOutputTimes.length = 0;
      fgGenCountThisCycle = 0;
      fgCurrentSubStepMs = 0;
      forcePredRefresh = true;
    }

    function getAimCamera(config) {
      if (config.viewMode === 'full' && fgHeldActive) {
        return fgExtrapCamera;
      }
      if (config.viewMode === 'full' && (config.frameWarp === false || telemetry.warpAutoDisengaged)) {
        var slot = config.predictiveInput ? getCurSlot(predBranch) : getCurSlot(unpredBranch);
        if (slot.valid) {
          rawAimCamera.matrixAutoUpdate = false;
          rawAimCamera.matrixWorld.copy(slot.matrixWorld);
          rawAimCamera.matrixWorldInverse.copy(slot.matrixWorld).invert();
          return rawAimCamera;
        }
      }
      return displayCamera;
    }

    function applyDisplayedTargetsForAim(config) {
      var liveClock = sceneBundle.getTargetClock ? sceneBundle.getTargetClock() : 0;
      if (!config.movingTargets) return liveClock;

      if (config.viewMode === 'full' && fgHeldActive && sceneBundle.applyTargetsAtClock) {
        sceneBundle.applyTargetsAtClock(fgHeldTargetClock);
        return liveClock;
      }

      var slot = config.predictiveInput ? getCurSlot(predBranch) : getCurSlot(unpredBranch);
      if (!slot.valid) return liveClock;

      if (config.viewMode === 'full' && config.frameWarp !== false && !telemetry.warpAutoDisengaged && config.motionVectors !== false) {
        // Motion-vector extrapolated targets closely match live position (or predicted + intra-frame delta)
        if (slot.targetsPredicted && sceneBundle.applyTargetsPredicted) {
          var totalH = slot.predHorizonSec + Math.max(-0.2, Math.min(0.35, liveClock - slot.effectiveTargetClock));
          sceneBundle.applyTargetsPredicted(slot.simClock, totalH, slot.predModel);
        } else if (sceneBundle.applyTargetsAtClock) {
          sceneBundle.applyTargetsAtClock(liveClock);
        }
      } else if (slot.targetsPredicted && sceneBundle.applyTargetsPredicted) {
        sceneBundle.applyTargetsPredicted(slot.simClock, slot.predHorizonSec, slot.predModel);
      } else if (sceneBundle.applyTargetsAtClock) {
        sceneBundle.applyTargetsAtClock(slot.simClock);
      }
      return liveClock;
    }

    var latLiveForward = new THREE.Vector3();
    var latLiveTarget = new THREE.Vector3();

    function getLiveLatencyOffsetNdc(config, out) {
      var aimCam = getAimCamera(config);
      if (aimCam === displayCamera) {
        out.x = 0;
        out.y = 0;
        return out;
      }
      latLiveForward.set(0, 0, -1).applyQuaternion(displayCamera.quaternion);
      latLiveTarget.copy(displayCamera.position).addScaledVector(latLiveForward, 25.0);
      latLiveTarget.project(aimCam);
      if (latLiveTarget.z > 1.0) {
        latLiveTarget.x = -latLiveTarget.x;
        latLiveTarget.y = -latLiveTarget.y;
      }
      out.x = Math.max(-0.95, Math.min(0.95, latLiveTarget.x));
      out.y = Math.max(-0.95, Math.min(0.95, latLiveTarget.y));
      return out;
    }

    return {
      resize: resize,
      render: render,
      telemetry: telemetry,
      forceBaseCapture: forceBaseCapture,
      setWarpQuality: setWarpQuality,
      setOverscan: setOverscan,
      setFov: setFov,
      getAimCamera: getAimCamera,
      applyDisplayedTargetsForAim: applyDisplayedTargetsForAim,
      getLiveLatencyOffsetNdc: getLiveLatencyOffsetNdc,
      capabilities: {
        isWebGL2: isWebGL2,
        canHalfFloat: canHalfFloat
      }
    };
  }

  window.FrameWarp.createReprojectionPipeline = createReprojectionPipeline;
})();
