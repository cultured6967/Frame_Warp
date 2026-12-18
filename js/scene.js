(function () {
  'use strict';

  window.FrameWarp = window.FrameWarp || {};

  function createFloorTexture(maxAnisotropy) {
    var size = 512;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    // Alternating deep architectural slate tiles
    var tiles = 4;
    var step = size / tiles;
    for (var y = 0; y < tiles; y++) {
      for (var x = 0; x < tiles; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#182436' : '#22334a';
        ctx.fillRect(x * step, y * step, step, step);

        // Subtle inner inset bevel
        ctx.strokeStyle = 'rgba(130, 190, 255, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * step + 6, y * step + 6, step - 12, step - 12);

        // Small amber registration dot in alternating tile centers
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = 'rgba(255, 190, 59, 0.45)';
          ctx.beginPath();
          ctx.arc(x * step + step * 0.5, y * step + step * 0.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fine sub-grid lines
    ctx.strokeStyle = 'rgba(0, 217, 255, 0.18)';
    ctx.lineWidth = 1.5;
    for (var i = 0; i <= 8; i++) {
      var p = (i * size) / 8;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Major bright cyan border grid
    ctx.strokeStyle = '#00d9ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    // Center crosshair
    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 - 24, size * 0.5);
    ctx.lineTo(size * 0.5 + 24, size * 0.5);
    ctx.moveTo(size * 0.5, size * 0.5 - 24);
    ctx.lineTo(size * 0.5, size * 0.5 + 24);
    ctx.stroke();

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.anisotropy = maxAnisotropy;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createWallTexture(maxAnisotropy, accentHex, secondaryHex) {
    var w = 1024;
    var h = 512;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    // High-contrast studio calibration wall background
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(0, 0, w, h);

    // Alternating light/dark vertical bay panels
    var bays = 8;
    var bayW = w / bays;
    for (var b = 0; b < bays; b++) {
      ctx.fillStyle = b % 2 === 0 ? '#24344d' : '#1b283d';
      ctx.fillRect(b * bayW, 0, bayW, h);

      // Vertical technical column divider
      ctx.fillStyle = 'rgba(220, 240, 255, 0.14)';
      ctx.fillRect(b * bayW, 0, 3, h);
    }

    // Crisp calibration grid overlay
    ctx.strokeStyle = 'rgba(120, 195, 255, 0.22)';
    ctx.lineWidth = 2;
    for (var gx = 0; gx <= 16; gx++) {
      var x = (gx * w) / 16;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (var gy = 0; gy <= 8; gy++) {
      var y = (gy * h) / 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // High-contrast checkerboard optical calibration frieze (mid-wall)
    var bandY = h * 0.42;
    var bandH = 64;
    var sq = 32;
    for (var cx = 0; cx < w; cx += sq) {
      for (var cy = 0; cy < bandH; cy += sq) {
        var isLight = ((cx / sq) + (cy / sq)) % 2 === 0;
        ctx.fillStyle = isLight ? '#eef6ff' : '#101824';
        ctx.fillRect(cx, bandY + cy, sq, sq);
      }
    }

    // Bold horizontal accent stripes above and below the checkerboard band
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, bandY - 14, w, 10);
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(0, bandY + bandH + 4, w, 10);

    // Diagonal hazard/calibration chevrons near lower dado rail
    var dadoY = h * 0.78;
    var dadoH = 38;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, dadoY, w, dadoH);
    ctx.clip();
    ctx.fillStyle = '#131d2b';
    ctx.fillRect(0, dadoY, w, dadoH);
    ctx.fillStyle = accentHex;
    for (var s = -dadoH; s < w + dadoH; s += 48) {
      ctx.beginPath();
      ctx.moveTo(s, dadoY + dadoH);
      ctx.lineTo(s + 22, dadoY + dadoH);
      ctx.lineTo(s + 46, dadoY);
      ctx.lineTo(s + 24, dadoY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Upper technical ruler ticks + color blocks
    for (var t = 0; t < 32; t++) {
      var tx = (t * w) / 32;
      var tickH = t % 4 === 0 ? 34 : 18;
      ctx.fillStyle = t % 4 === 0 ? '#eef6ff' : 'rgba(200, 230, 255, 0.45)';
      ctx.fillRect(tx, 58, 3, tickH);
    }

    // Distinct bright geometric target markers
    var colors = ['#00d9ff', '#ffbe3b', '#18e0a4', '#ff5e4d'];
    for (var m = 0; m < 4; m++) {
      var mx = (m + 0.5) * (w / 4);
      var my = h * 0.23;
      ctx.strokeStyle = colors[m % colors.length];
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(mx, my, 26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#eef6ff';
      ctx.beginPath();
      ctx.arc(mx, my, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(2, 1);
    tex.anisotropy = maxAnisotropy;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createCeilingTexture(maxAnisotropy) {
    var size = 512;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#101826';
    ctx.fillRect(0, 0, size, size);

    // Coffered ceiling ribs
    ctx.strokeStyle = '#2a3d5a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);

    // Recessed bright skylight strip
    ctx.fillStyle = '#dff6ff';
    ctx.fillRect(56, 210, size - 112, 92);
    ctx.strokeStyle = '#00d9ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(56, 210, size - 112, 92);

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.anisotropy = maxAnisotropy;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createPillarTexture(maxAnisotropy, primaryColor, darkColor, stripeColor) {
    var w = 256;
    var h = 512;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = primaryColor;
    ctx.fillRect(0, 0, w, h);

    // Horizontal architectural bands so parallax vertical & horizontal motion reads crisply
    var bands = 16;
    var bandH = h / bands;
    for (var i = 0; i < bands; i++) {
      if (i % 2 === 1) {
        ctx.fillStyle = darkColor;
        ctx.fillRect(0, i * bandH, w, bandH * 0.42);
      }
      if (i % 4 === 0) {
        ctx.fillStyle = stripeColor;
        ctx.fillRect(0, i * bandH + bandH * 0.55, w, 6);
      }
    }

    // Vertical sharp flute accent lines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (var x = 0; x < w; x += 32) {
      ctx.fillRect(x, 0, 3, h);
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    tex.anisotropy = maxAnisotropy;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createCheckerTexture(maxAnisotropy, colorA, colorB, repeatX, repeatY) {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');

    var cells = 8;
    var cell = size / cells;
    for (var y = 0; y < cells; y++) {
      for (var x = 0; x < cells; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.anisotropy = maxAnisotropy;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createParallaxScene(renderer) {
    var scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1320');

    var maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // --- Lighting ---
    var hemi = new THREE.HemisphereLight('#d6eeff', '#2c3d58', 0.85);
    hemi.position.set(0, 11, 0);
    scene.add(hemi);

    var keyLight = new THREE.DirectionalLight('#fff5e6', 1.15);
    keyLight.position.set(8, 12, 9);
    scene.add(keyLight);

    var fillLight = new THREE.DirectionalLight('#7ad4ff', 0.55);
    fillLight.position.set(-10, 7, -6);
    scene.add(fillLight);

    var heroLight = new THREE.PointLight('#ffcf66', 1.2, 22, 1.4);
    heroLight.position.set(0, 5.2, -1.5);
    scene.add(heroLight);

    var rimLight = new THREE.PointLight('#00d9ff', 1.0, 26, 1.3);
    rimLight.position.set(0, 4.5, -11.0);
    scene.add(rimLight);

    // --- 1. High-Contrast Patterned Room Enclosure (26m W x 11m H x 26m D) ---
    // Centered at X=0, Y=5.5, Z=-2 (X: -13..+13, Y: 0..11, Z: -15..+11)
    var roomW = 26;
    var roomH = 11;
    var roomD = 26;
    var roomCenterZ = -2;

    var floorMat = new THREE.MeshStandardMaterial({
      map: createFloorTexture(maxAnisotropy),
      roughness: 0.55,
      metalness: 0.12
    });
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(0, 0, roomCenterZ);
    scene.add(floor);

    var ceilingMat = new THREE.MeshStandardMaterial({
      map: createCeilingTexture(maxAnisotropy),
      roughness: 0.7,
      metalness: 0.1
    });
    var ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
    ceiling.rotation.x = Math.PI * 0.5;
    ceiling.position.set(0, roomH, roomCenterZ);
    scene.add(ceiling);

    var backWallMat = new THREE.MeshStandardMaterial({
      map: createWallTexture(maxAnisotropy, '#00d9ff', '#ffbe3b'),
      roughness: 0.65,
      metalness: 0.08
    });
    var backWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomH), backWallMat);
    backWall.position.set(0, roomH * 0.5, roomCenterZ - roomD * 0.5);
    scene.add(backWall);

    var frontWallMat = new THREE.MeshStandardMaterial({
      map: createWallTexture(maxAnisotropy, '#18e0a4', '#00d9ff'),
      roughness: 0.65,
      metalness: 0.08
    });
    var frontWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomH), frontWallMat);
    frontWall.rotation.y = Math.PI;
    frontWall.position.set(0, roomH * 0.5, roomCenterZ + roomD * 0.5);
    scene.add(frontWall);

    var sideWallMat = new THREE.MeshStandardMaterial({
      map: createWallTexture(maxAnisotropy, '#ff7340', '#00d9ff'),
      roughness: 0.65,
      metalness: 0.08
    });
    var leftWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, roomH), sideWallMat);
    leftWall.rotation.y = Math.PI * 0.5;
    leftWall.position.set(-roomW * 0.5, roomH * 0.5, roomCenterZ);
    scene.add(leftWall);

    var rightWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, roomH), sideWallMat);
    rightWall.rotation.y = -Math.PI * 0.5;
    rightWall.position.set(roomW * 0.5, roomH * 0.5, roomCenterZ);
    scene.add(rightWall);

    // Architectural wall pilasters & horizontal light rails for extra background relief
    var ribMat = new THREE.MeshStandardMaterial({ color: '#141e2e', roughness: 0.5, metalness: 0.35 });
    var glowCyanMat = new THREE.MeshBasicMaterial({ color: '#00e5ff' });
    var glowAmberMat = new THREE.MeshBasicMaterial({ color: '#ffbe3b' });

    for (var rx = -10; rx <= 10; rx += 5) {
      var rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, roomH, 0.45), ribMat);
      rib.position.set(rx, roomH * 0.5, -14.75);
      scene.add(rib);
    }
    var backLightBar = new THREE.Mesh(new THREE.BoxGeometry(24, 0.14, 0.16), glowCyanMat);
    backLightBar.position.set(0, 8.6, -14.85);
    scene.add(backLightBar);

    var backLowerBar = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 0.16), glowAmberMat);
    backLowerBar.position.set(0, 1.35, -14.85);
    scene.add(backLowerBar);

    // --- 2. Near Foreground Pillars & Parallax Gates ---
    // Carefully positioned at Z = 5.0 down to Z = 1.0 (camera sweeps around Z = 7.4, X in [-2.6, 2.6])
    var pillarSpecs = [
      // Very close foreground left & right flanking columns
      { x: -3.7, z: 5.1, r: 0.36, primary: '#ff7a29', dark: '#1a2232', stripe: '#fff2cc', ring: '#ffbe3b' },
      { x: 3.7, z: 5.1, r: 0.36, primary: '#00c8ff', dark: '#112638', stripe: '#e0fbff', ring: '#00e5ff' },
      // Primary central parallax pillars (sweep directly across hero & back wall)
      { x: -1.85, z: 3.85, r: 0.30, primary: '#ff5247', dark: '#241824', stripe: '#ffe5d9', ring: '#ffbe3b' },
      { x: 1.95, z: 3.55, r: 0.30, primary: '#14d498', dark: '#102926', stripe: '#d9fff3', ring: '#00e5ff' },
      // Mid-near outer frame columns
      { x: -5.4, z: 1.6, r: 0.44, primary: '#ffbe3b', dark: '#262118', stripe: '#ffffff', ring: '#ff7a29' },
      { x: 5.4, z: 1.6, r: 0.44, primary: '#3888ff', dark: '#13213a', stripe: '#dbeeff', ring: '#00e5ff' },
      // Deeper aisle pillars
      { x: -6.2, z: -4.8, r: 0.48, primary: '#18d99c', dark: '#14262b', stripe: '#e5fff8', ring: '#ffbe3b' },
      { x: 6.2, z: -4.8, r: 0.48, primary: '#ff6e40', dark: '#261a1b', stripe: '#fff0e5', ring: '#00e5ff' }
    ];

    var capMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.35, metalness: 0.65 });

    pillarSpecs.forEach(function (spec) {
      var group = new THREE.Group();
      group.position.set(spec.x, 0, spec.z);

      var tex = createPillarTexture(maxAnisotropy, spec.primary, spec.dark, spec.stripe);
      var mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.38,
        metalness: 0.18
      });

      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(spec.r, spec.r, roomH, 12), mat);
      shaft.position.y = roomH * 0.5;
      group.add(shaft);

      // Base plinth & top capital
      var base = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 1.42, spec.r * 1.5, 0.42, 12), capMat);
      base.position.y = 0.21;
      group.add(base);

      var topCap = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 1.5, spec.r * 1.42, 0.42, 12), capMat);
      topCap.position.y = roomH - 0.21;
      group.add(topCap);

      // Luminous accent collars at eye-level & upper level
      var ringMat = new THREE.MeshBasicMaterial({ color: spec.ring });
      var ringLow = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 1.12, spec.r * 1.12, 0.14, 16), ringMat);
      ringLow.position.y = 2.05;
      group.add(ringLow);

      var ringHigh = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 1.12, spec.r * 1.12, 0.12, 16), ringMat);
      ringHigh.position.y = 4.55;
      group.add(ringHigh);

      scene.add(group);
    });

    // Overhead Foreground Cross-Beam connecting the primary parallax pillars (creates strong vertical parallax too)
    var beamTex = createCheckerTexture(maxAnisotropy, '#ffbe3b', '#1b2638', 6, 1);
    var beamMat = new THREE.MeshStandardMaterial({ map: beamTex, roughness: 0.4, metalness: 0.25 });
    var topBeam = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.36, 0.42), beamMat);
    topBeam.position.set(0, 4.95, 3.7);
    scene.add(topBeam);

    // Low foreground bollard right near center-left (creates vivid floor disocclusion gap!)
    var bollardGroup = new THREE.Group();
    bollardGroup.position.set(-0.35, 0, 4.55);
    var bollardBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.35, 0.42),
      new THREE.MeshStandardMaterial({
        map: createCheckerTexture(maxAnisotropy, '#00e0ff', '#162436', 2, 4),
        roughness: 0.35,
        metalness: 0.2
      })
    );
    bollardBody.position.y = 0.675;
    bollardGroup.add(bollardBody);
    var bollardCap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.48), glowAmberMat);
    bollardCap.position.y = 1.4;
    bollardGroup.add(bollardCap);
    scene.add(bollardGroup);

    // --- 3. Mid-Ground Floating Geometric Sculptures (Depth Strata 2 & 3) ---
    var dynamicMeshes = [];

    // Hero Centerpiece: Sculptural Gold Torus Knot + Cyan Precision Gyro Ring at (0, 2.55, -2.0)
    var heroGroup = new THREE.Group();
    heroGroup.position.set(0, 2.55, -2.0);

    var knotMat = new THREE.MeshStandardMaterial({
      color: '#ffbe3b',
      roughness: 0.22,
      metalness: 0.68
    });
    var torusKnot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.88, 0.26, 128, 24), knotMat);
    heroGroup.add(torusKnot);

    var gyroMat = new THREE.MeshStandardMaterial({
      color: '#00d9ff',
      roughness: 0.25,
      metalness: 0.55
    });
    var gyroRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.085, 20, 64), gyroMat);
    gyroRing.rotation.x = 0.55;
    gyroRing.rotation.y = 0.35;
    heroGroup.add(gyroRing);

    scene.add(heroGroup);
    dynamicMeshes.push({ mesh: torusKnot, rx: 0.18, ry: 0.35 });
    dynamicMeshes.push({ mesh: gyroRing, rx: -0.12, ry: 0.22 });

    // Hero Floor Pedestal directly beneath centerpiece
    var heroPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.35, 0.55, 24),
      new THREE.MeshStandardMaterial({
        map: createCheckerTexture(maxAnisotropy, '#e8f4ff', '#1b2638', 4, 1),
        roughness: 0.45,
        metalness: 0.3
      })
    );
    heroPedestal.position.set(0, 0.275, -2.0);
    scene.add(heroPedestal);

    // Left Mid-Ground: Faceted Emerald Icosahedron + Floating Cubes
    var icoMat = new THREE.MeshStandardMaterial({
      color: '#16de9e',
      roughness: 0.28,
      metalness: 0.25,
      flatShading: true
    });
    var ico = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 0), icoMat);
    ico.position.set(-3.3, 2.35, -3.5);
    scene.add(ico);
    dynamicMeshes.push({ mesh: ico, rx: 0.2, ry: -0.28 });

    var icoFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.06, 12, 4),
      new THREE.MeshStandardMaterial({ color: '#ffbe3b', roughness: 0.3, metalness: 0.6 })
    );
    icoFrame.position.set(-3.3, 2.35, -3.5);
    icoFrame.rotation.z = Math.PI * 0.25;
    scene.add(icoFrame);

    // Right Mid-Ground: Coral-Red Faceted Octahedron + Checkered Cube Stack
    var octaMat = new THREE.MeshStandardMaterial({
      color: '#ff574a',
      roughness: 0.3,
      metalness: 0.25,
      flatShading: true
    });
    var octa = new THREE.Mesh(new THREE.OctahedronGeometry(0.98, 0), octaMat);
    octa.position.set(3.35, 2.45, -3.2);
    scene.add(octa);
    dynamicMeshes.push({ mesh: octa, rx: -0.15, ry: 0.32 });

    var stackedCube = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 1.15),
      new THREE.MeshStandardMaterial({
        map: createCheckerTexture(maxAnisotropy, '#ff9f2e', '#1c2638', 1, 1),
        roughness: 0.4,
        metalness: 0.15
      })
    );
    stackedCube.position.set(3.35, 0.58, -3.2);
    stackedCube.rotation.y = 0.45;
    scene.add(stackedCube);

    // Upper Floating Geometric Rings & Prisms (creates strong parallax in upper viewport!)
    var upperRingLeft = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.18, 18, 40),
      new THREE.MeshStandardMaterial({ color: '#3b8dff', roughness: 0.3, metalness: 0.4 })
    );
    upperRingLeft.position.set(-2.6, 5.2, -1.2);
    upperRingLeft.rotation.y = 0.45;
    scene.add(upperRingLeft);

    var upperRingRight = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.18, 18, 40),
      new THREE.MeshStandardMaterial({ color: '#ff8a29', roughness: 0.3, metalness: 0.4 })
    );
    upperRingRight.position.set(2.6, 5.1, -1.4);
    upperRingRight.rotation.y = -0.45;
    scene.add(upperRingRight);

    // --- 4. Far Mid-Ground Depth Layer (Z = -7.5 to -10.0) ---
    // Large checkered spheres and architectural window frames that bridge mid-ground to back wall
    var sphereTexA = createCheckerTexture(maxAnisotropy, '#2e88ff', '#eef6ff', 3, 2);
    var sphereA = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 24),
      new THREE.MeshStandardMaterial({ map: sphereTexA, roughness: 0.32, metalness: 0.18 })
    );
    sphereA.position.set(-4.5, 3.1, -8.4);
    scene.add(sphereA);

    var sphereTexB = createCheckerTexture(maxAnisotropy, '#14d498', '#152236', 3, 2);
    var sphereB = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 32, 24),
      new THREE.MeshStandardMaterial({ map: sphereTexB, roughness: 0.32, metalness: 0.18 })
    );
    sphereB.position.set(4.5, 3.1, -8.4);
    scene.add(sphereB);

    // Collect floating sculptures for optional rotation + per-pixel rotational motion vectors
    var rotatingSculptures = [];
    function registerRotatingSculpture(mesh, ax, ay, az, omegaRad) {
      var axis = new THREE.Vector3(ax, ay, az).normalize();
      var worldCenter = new THREE.Vector3();
      var omegaVec = axis.clone().multiplyScalar(omegaRad);
      var rotVelMat = new THREE.ShaderMaterial({
        vertexShader: [
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWorldPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 uCenter;',
          'uniform vec3 uOmega;',
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vec3 v = cross(uOmega, vWorldPos - uCenter);',
          '  gl_FragColor = vec4(v, 0.5);',
          '}'
        ].join('\n'),
        uniforms: {
          uCenter: { value: worldCenter },
          uOmega: { value: omegaVec }
        },
        depthTest: true,
        depthWrite: true
      });
      rotatingSculptures.push({
        mesh: mesh,
        origMat: mesh.material,
        velMat: rotVelMat,
        baseQuat: mesh.quaternion.clone(),
        axis: axis,
        omegaRad: omegaRad,
        worldCenter: worldCenter
      });
    }
    registerRotatingSculpture(torusKnot,      0.38,  0.88,  0.28,  0.95);
    registerRotatingSculpture(gyroRing,      -0.42,  0.78,  0.46,  0.85);
    registerRotatingSculpture(ico,            0.48, -0.82,  0.31,  1.10);
    registerRotatingSculpture(icoFrame,       0.00,  0.00,  1.00, -0.65);
    registerRotatingSculpture(octa,          -0.35,  0.90,  0.26,  1.15);
    registerRotatingSculpture(upperRingLeft,  0.25,  0.92, -0.29,  1.05);
    registerRotatingSculpture(upperRingRight,-0.25, -0.92,  0.29,  1.05);
    registerRotatingSculpture(sphereA,        0.20,  0.96,  0.18,  0.90);
    registerRotatingSculpture(sphereB,       -0.20, -0.96,  0.18,  0.90);

    // Far Central Portal Frame (hollow square frame at Z = -8.0: shows dramatic interior window disocclusion!)
    var portalMat = new THREE.MeshStandardMaterial({
      map: createCheckerTexture(maxAnisotropy, '#eef6ff', '#273b59', 4, 1),
      roughness: 0.4,
      metalness: 0.25
    });
    var portalGroup = new THREE.Group();
    portalGroup.position.set(0, 3.4, -8.2);
    var pThick = 0.45;
    var pSpan = 4.6;
    var pTop = new THREE.Mesh(new THREE.BoxGeometry(pSpan, pThick, 0.5), portalMat);
    pTop.position.y = pSpan * 0.5 - pThick * 0.5;
    var pBot = new THREE.Mesh(new THREE.BoxGeometry(pSpan, pThick, 0.5), portalMat);
    pBot.position.y = -pSpan * 0.5 + pThick * 0.5;
    var pLeft = new THREE.Mesh(new THREE.BoxGeometry(pThick, pSpan - pThick * 2, 0.5), portalMat);
    pLeft.position.x = -pSpan * 0.5 + pThick * 0.5;
    var pRight = new THREE.Mesh(new THREE.BoxGeometry(pThick, pSpan - pThick * 2, 0.5), portalMat);
    pRight.position.x = pSpan * 0.5 - pThick * 0.5;
    portalGroup.add(pTop, pBot, pLeft, pRight);
    scene.add(portalGroup);

    // Floating angled calibration monoliths on left and right sides (good when turning 90 degrees!)
    var monoMatA = new THREE.MeshStandardMaterial({ color: '#ffbe3b', roughness: 0.35, metalness: 0.3 });
    var monoMatB = new THREE.MeshStandardMaterial({ color: '#00d9ff', roughness: 0.35, metalness: 0.3 });
    for (var side = -1; side <= 1; side += 2) {
      var mono = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 1.4), side < 0 ? monoMatA : monoMatB);
      mono.position.set(side * 8.2, 2.2, 1.0);
      mono.rotation.y = side * 0.25;
      scene.add(mono);
    }

    // --- 5. Moving Aim-Tracking Bullseye Targets ---
    function createBullseyeTexture(ringHex, coreHex) {
      var size = 256;
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var ctx = canvas.getContext('2d');
      var cx = size * 0.5;
      var cy = size * 0.5;

      var rings = [
        { r: 126, color: '#111a28' },
        { r: 116, color: '#eef6ff' },
        { r: 94,  color: ringHex },
        { r: 70,  color: '#eef6ff' },
        { r: 46,  color: ringHex },
        { r: 24,  color: '#111a28' },
        { r: 14,  color: coreHex }
      ];

      ctx.fillStyle = '#111a28';
      ctx.fillRect(0, 0, size, size);

      for (var rIdx = 0; rIdx < rings.length; rIdx++) {
        ctx.fillStyle = rings[rIdx].color;
        ctx.beginPath();
        ctx.arc(cx, cy, rings[rIdx].r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp precision crosshair tick marks on the target face
      ctx.strokeStyle = 'rgba(17, 26, 40, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 112, cy); ctx.lineTo(cx - 26, cy);
      ctx.moveTo(cx + 26, cy);  ctx.lineTo(cx + 112, cy);
      ctx.moveTo(cx, cy - 112); ctx.lineTo(cx, cy - 26);
      ctx.moveTo(cx, cy + 26);  ctx.lineTo(cx, cy + 112);
      ctx.stroke();

      var tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = maxAnisotropy;
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    var targetsGroup = new THREE.Group();
    scene.add(targetsGroup);

    var targetHitMeshes = [];
    var targetSpecs = [
      // Near-mid fast lateral strafer in clear Z=[2.10..2.40] lane (glides cleanly behind front pillars)
      { radius: 0.44, ring: '#ff4d3d', core: '#00f0ff', baseX: 0.0,  baseY: 2.30, baseZ: 2.25,   ampX: 3.2, ampY: 0.40, ampZ: 0.15, freqX: 1.35, freqY: 2.70, phase: 0.2 },
      // Mid-ground figure-8 Lissajous drone in clear Z=[0.65..0.95] lane (well clear of hero gyro & upper rings)
      { radius: 0.50, ring: '#ff9f1c', core: '#18e0a4', baseX: 0.0,  baseY: 3.15, baseZ: 0.80,   ampX: 3.6, ampY: 0.85, ampZ: 0.15, freqX: 0.95, freqY: 1.90, phase: 1.6 },
      // Lower-mid high-speed horizontal tracker in clear Z=[-6.15..-5.75] lane (between aisle pillars & far spheres)
      { radius: 0.56, ring: '#14d498', core: '#ffbe3b', baseX: 0.0,  baseY: 2.05, baseZ: -5.95,  ampX: 4.4, ampY: 0.50, ampZ: 0.20, freqX: 1.15, freqY: 2.30, phase: 3.1 },
      // Upper sweeping arc target in clear Z=[-6.80..-6.50] lane (well above & clear of spheres & portal)
      { radius: 0.54, ring: '#2e88ff', core: '#ffbe3b', baseX: 0.0,  baseY: 5.10, baseZ: -6.65,  ampX: 4.6, ampY: 0.55, ampZ: 0.15, freqX: 0.82, freqY: 1.64, phase: 4.4 },
      // Deep corridor long-range tracking target in clear Z=[-11.55..-10.85] lane (well behind portal & spheres)
      { radius: 0.70, ring: '#ff5e4d', core: '#00e5ff', baseX: 0.0,  baseY: 3.35, baseZ: -11.20, ampX: 6.2, ampY: 1.10, ampZ: 0.35, freqX: 0.72, freqY: 1.44, phase: 0.9 }
    ];

    var targetRimMat = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.3, metalness: 0.7 });
    var targetInstances = [];

    targetSpecs.forEach(function (spec) {
      var group = new THREE.Group();
      var faceTex = createBullseyeTexture(spec.ring, spec.core);
      var faceMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.35,
        metalness: 0.12
      });

      // Cylinder rotated along Z so the bullseye faces the viewer cleanly from front & back
      var discMats = [targetRimMat, faceMat, faceMat];
      var disc = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.radius, spec.radius, 0.14, 32),
        discMats
      );
      disc.rotation.x = Math.PI * 0.5;
      group.add(disc);

      // Sleek luminous outer halo ring for crisp silhouette contrast
      var haloMat = new THREE.MeshBasicMaterial({ color: spec.core });
      var halo = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius * 1.12, 0.038, 12, 36),
        haloMat
      );
      group.add(halo);

      // Per-target world-space velocity shader material (linear + Z-axis spin tangential velocity)
      var velVec = new THREE.Vector3();
      var centerVec = new THREE.Vector3();
      var spinUniform = { value: 0.0 };
      var velMat = new THREE.ShaderMaterial({
        vertexShader: [
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWorldPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'precision highp float;',
          'uniform vec3 uWorldVelocity;',
          'uniform vec3 uTargetCenter;',
          'uniform float uSpinOmega;',
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vec3 rel = vWorldPos - uTargetCenter;',
          '  // Y-axis coin-spin tangential velocity: (0, omega, 0) x rel = (omega * rel.z, 0, -omega * rel.x)',
          '  vec3 spinVel = vec3(uSpinOmega * rel.z, 0.0, -uSpinOmega * rel.x);',
          '  gl_FragColor = vec4(uWorldVelocity + spinVel, 1.0);',
          '}'
        ].join('\n'),
        uniforms: {
          uWorldVelocity: { value: velVec },
          uTargetCenter: { value: centerVec },
          uSpinOmega: spinUniform
        },
        depthTest: true,
        depthWrite: true
      });

      group.position.set(spec.baseX, spec.baseY, spec.baseZ);
      targetsGroup.add(group);
      targetHitMeshes.push(disc);

      var inst = {
        group: group,
        disc: disc,
        discMats: discMats,
        faceMat: faceMat,
        halo: halo,
        haloMat: haloMat,
        velMat: velMat,
        velocity: velVec,
        centerUniform: centerVec,
        spinUniform: spinUniform,
        baseHaloColor: new THREE.Color(spec.core),
        spec: spec,
        hitFlash: 0,
        simPos: new THREE.Vector3(spec.baseX, spec.baseY, spec.baseZ),
        simVel: new THREE.Vector3(0, 0, 0),
        spinAngle: 0,
        spinOmega: 0,
        spinDir: (targetInstances.length % 2 === 0 ? 1 : -1) * (2.5 + targetInstances.length * 0.22),
        randGoal: new THREE.Vector3(spec.baseX, spec.baseY, spec.baseZ),
        randTimer: 0.25 + targetInstances.length * 0.18
      };
      disc.userData.targetInstance = inst;
      targetInstances.push(inst);
    });

    // Depth-only pre-pass material so static pillars/walls properly occlude dynamic target motion vectors
    var depthOnlyMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthTest: true,
      depthWrite: true
    });

    // Dedicated FX group for 3D laser tracers & impact shockwave rings (excluded from raycasts)
    var fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // --- 6. First-Person Tactical Weapon Viewmodel (dedicated view-space scene) ---
    // Kept in its own view-space scene so world-space Frame Warp never drags or jerks the
    // camera-locked gun, and the world behind it stays free of fake gun-shaped disocclusion voids.
    var weaponScene = new THREE.Scene();
    var wHemi = new THREE.HemisphereLight('#d6ecff', '#1c2840', 0.9);
    weaponScene.add(wHemi);
    var wKey = new THREE.DirectionalLight('#ffffff', 1.1);
    wKey.position.set(4, 8, 6);
    weaponScene.add(wKey);
    var wRim = new THREE.DirectionalLight('#6bc8ff', 0.45);
    wRim.position.set(-6, 4, -4);
    weaponScene.add(wRim);

    var weaponPivot = new THREE.Group();
    var WEAPON_BASE_POS = new THREE.Vector3(0.145, -0.21, -0.46);
    var WEAPON_BASE_ROT = new THREE.Euler(0.015, 0.085, -0.02);
    weaponPivot.position.copy(WEAPON_BASE_POS);
    weaponPivot.rotation.copy(WEAPON_BASE_ROT);
    weaponScene.add(weaponPivot);

    var gunBodyMat = new THREE.MeshStandardMaterial({ color: '#1c2533', roughness: 0.38, metalness: 0.58 });
    var gunUpperMat = new THREE.MeshStandardMaterial({ color: '#314159', roughness: 0.34, metalness: 0.48 });
    var gunSteelMat = new THREE.MeshStandardMaterial({ color: '#111722', roughness: 0.28, metalness: 0.78 });
    var gunAccentMat = new THREE.MeshStandardMaterial({ color: '#ff8a29', roughness: 0.35, metalness: 0.30 });
    var gunGripMat = new THREE.MeshStandardMaterial({ color: '#131a24', roughness: 0.72, metalness: 0.15 });
    var gunLedMat = new THREE.MeshBasicMaterial({ color: '#00e5ff' });
    var gunLedBaseColor = new THREE.Color('#00e5ff');
    var gunLedFlashColor = new THREE.Color('#fff1b8');

    // Main lower receiver
    var lowerRec = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.088, 0.40), gunBodyMat);
    lowerRec.position.set(0, 0, -0.02);
    weaponPivot.add(lowerRec);

    // Upper shroud / slide
    var upperRec = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.056, 0.46), gunUpperMat);
    upperRec.position.set(0, 0.056, -0.06);
    weaponPivot.add(upperRec);

    // High-contrast orange/amber tactical side plates (makes viewmodel parallax unmistakable)
    var accentLeft = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.028, 0.28), gunAccentMat);
    accentLeft.position.set(-0.049, 0.056, -0.08);
    weaponPivot.add(accentLeft);

    var accentRight = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.028, 0.28), gunAccentMat);
    accentRight.position.set(0.049, 0.056, -0.08);
    weaponPivot.add(accentRight);

    // Glowing side energy/ammo rail facing the viewer
    var sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.17), gunLedMat);
    sideLed.position.set(-0.046, 0.018, -0.02);
    weaponPivot.add(sideLed);

    // Barrel + muzzle compensator
    var barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 14), gunSteelMat);
    barrelMesh.rotation.x = Math.PI * 0.5;
    barrelMesh.position.set(0, 0.046, -0.34);
    weaponPivot.add(barrelMesh);

    var muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.082, 10), gunSteelMat);
    muzzleBrake.rotation.x = Math.PI * 0.5;
    muzzleBrake.position.set(0, 0.046, -0.50);
    weaponPivot.add(muzzleBrake);

    // Underbarrel tactical rail module
    var underRail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.22), gunSteelMat);
    underRail.position.set(0, -0.004, -0.26);
    weaponPivot.add(underRail);

    // Top Picatinny rail + open holographic reflex sight
    var topRail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.014, 0.28), gunSteelMat);
    topRail.position.set(0, 0.090, -0.04);
    weaponPivot.add(topRail);

    var sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.014, 0.095), gunSteelMat);
    sightBase.position.set(0, 0.102, 0.01);
    weaponPivot.add(sightBase);

    var sightLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.050, 0.082), gunSteelMat);
    sightLeftWall.position.set(-0.027, 0.132, 0.01);
    weaponPivot.add(sightLeftWall);

    var sightRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.050, 0.082), gunSteelMat);
    sightRightWall.position.set(0.027, 0.132, 0.01);
    weaponPivot.add(sightRightWall);

    var sightTopArch = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.009, 0.072), gunSteelMat);
    sightTopArch.position.set(0, 0.156, 0.01);
    weaponPivot.add(sightTopArch);

    var opticGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.046, 0.040),
      new THREE.MeshBasicMaterial({ color: '#00d9ff', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    opticGlass.position.set(0, 0.132, 0.01);
    weaponPivot.add(opticGlass);

    var holoDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.0042, 12),
      new THREE.MeshBasicMaterial({ color: '#00f5ff', side: THREE.DoubleSide })
    );
    holoDot.position.set(0, 0.132, 0.012);
    weaponPivot.add(holoDot);

    // Pistol grip & angled forward magazine
    var gripMesh = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.16, 0.072), gunGripMat);
    gripMesh.position.set(0, -0.095, 0.085);
    gripMesh.rotation.x = 0.28;
    weaponPivot.add(gripMesh);

    var magMesh = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.17, 0.068), gunGripMat);
    magMesh.position.set(0, -0.10, -0.105);
    magMesh.rotation.x = -0.16;
    weaponPivot.add(magMesh);

    // Muzzle tip anchor + 3D firing flash
    var muzzleTipNode = new THREE.Object3D();
    muzzleTipNode.position.set(0, 0.046, -0.555);
    weaponPivot.add(muzzleTipNode);

    var muzzleFlashGroup = new THREE.Group();
    muzzleFlashGroup.position.copy(muzzleTipNode.position);
    muzzleFlashGroup.visible = false;
    var flashMatCore = new THREE.MeshBasicMaterial({ color: '#fff4cc', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
    var flashMatOuter = new THREE.MeshBasicMaterial({ color: '#00e5ff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    var flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), flashMatCore);
    muzzleFlashGroup.add(flashCore);
    for (var mf = 0; mf < 3; mf++) {
      var fin = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.055), flashMatOuter);
      fin.rotation.z = (mf * Math.PI) / 3.0;
      fin.position.z = -0.03;
      muzzleFlashGroup.add(fin);
    }
    weaponPivot.add(muzzleFlashGroup);

    var weaponClock = 0;
    var weaponRecoil = 0;
    var weaponFlash = 0;
    var weaponVisible = true;

    function setWeaponVisible(visible) {
      weaponVisible = !!visible;
      weaponPivot.visible = weaponVisible;
    }

    var activeFx = [];
    var ringGeom = new THREE.RingGeometry(0.14, 0.24, 28);
    var tracerGeom = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 8, 1, true);
    var upVec = new THREE.Vector3(0, 1, 0);
    var muzzleLocal = new THREE.Vector3(0.16, -0.14, -0.45);
    var muzzleWorld = new THREE.Vector3();
    var shotDir = new THREE.Vector3();
    var hitVec = new THREE.Vector3();
    var midVec = new THREE.Vector3();
    var normalQuat = new THREE.Quaternion();
    var zAxis = new THREE.Vector3(0, 0, 1);

    function spawnShotFx(startPos, endPos, hitNormal, colorHex, isHit, isBullseye) {
      // 3D laser tracer beam
      var beamVec = hitVec.subVectors(endPos, startPos);
      var beamLen = Math.max(0.1, beamVec.length());
      var tracerMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      var tracerMesh = new THREE.Mesh(tracerGeom, tracerMat);
      midVec.addVectors(startPos, endPos).multiplyScalar(0.5);
      tracerMesh.position.copy(midVec);
      tracerMesh.scale.set(isBullseye ? 1.5 : 1.0, beamLen, isBullseye ? 1.5 : 1.0);
      tracerMesh.quaternion.setFromUnitVectors(upVec, beamVec.clone().normalize());
      fxGroup.add(tracerMesh);
      activeFx.push({ mesh: tracerMesh, mat: tracerMat, age: 0, maxAge: 0.22, type: 'tracer' });

      // Impact shockwave ring (lasts 0.42s so it remains visible even at 150-200ms Base Latency)
      var ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      });
      var ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.position.copy(endPos);
      if (hitNormal) {
        ringMesh.position.addScaledVector(hitNormal, 0.04);
        normalQuat.setFromUnitVectors(zAxis, hitNormal);
        ringMesh.quaternion.copy(normalQuat);
      } else {
        ringMesh.lookAt(startPos);
      }
      fxGroup.add(ringMesh);
      activeFx.push({
        mesh: ringMesh,
        mat: ringMat,
        age: 0,
        maxAge: isHit ? 0.44 : 0.28,
        maxScale: isBullseye ? 4.8 : (isHit ? 3.6 : 1.8),
        type: 'ring'
      });
    }

    var targetClock = 0;
    var targetPatternClock = 0;
    var objectClock = 0;
    var rotatingObjectsEnabled = true;
    var targetOptions = {
      scale: 1.0,
      speed: 1.0,
      spinZ: true,
      move3D: false,
      randomMove: true
    };

    var raycaster = new THREE.Raycaster();
    var centerNdc = new THREE.Vector2(0, 0);
    var flashColor = new THREE.Color('#fff4cc');
    var rotTempQuat = new THREE.Quaternion();

    function applyRotatingObjectsAtClock(clockSec) {
      for (var i = 0; i < rotatingSculptures.length; i++) {
        var entry = rotatingSculptures[i];
        rotTempQuat.setFromAxisAngle(entry.axis, clockSec * entry.omegaRad);
        entry.mesh.quaternion.copy(rotTempQuat).multiply(entry.baseQuat);
        entry.mesh.updateMatrixWorld(true);
        entry.mesh.getWorldPosition(entry.worldCenter);
      }
    }

    // Exact static obstacle geometry for guaranteed collision-free 3D / Random target navigation
    var MAX_TARGET_FORWARD_Z = 2.40; // Never moves closer forward than the default Red target
    var TARGET_SAFETY_MARGIN = 0.14;
    var STATIC_PILLARS = pillarSpecs.map(function (p) {
      return { x: p.x, z: p.z, r: p.r * 1.48 };
    });
    var STATIC_SPHERES = [
      { x:  0.0,  y: 2.55, z: -2.0, r: 1.78 }, // Hero Torus Knot + Gyro Ring
      { x: -3.3,  y: 2.35, z: -3.5, r: 1.48 }, // Left Icosahedron + Frame
      { x:  3.35, y: 2.45, z: -3.2, r: 1.15 }, // Right Octahedron
      { x: -2.6,  y: 5.20, z: -1.2, r: 1.08 }, // Upper Left Ring
      { x:  2.6,  y: 5.10, z: -1.4, r: 1.08 }, // Upper Right Ring
      { x: -4.5,  y: 3.10, z: -8.4, r: 1.24 }, // Far Sphere A
      { x:  4.5,  y: 3.10, z: -8.4, r: 1.24 }  // Far Sphere B
    ];
    var STATIC_BOXES = [
      { x:  0.0,   y: 4.95,  z:  3.70, hx: 3.95, hy: 0.24, hz: 0.28 }, // Overhead Cross-Beam
      { x: -0.35,  y: 0.75,  z:  4.55, hx: 0.30, hy: 0.80, hz: 0.30 }, // Foreground Bollard
      { x:  0.0,   y: 0.30,  z: -2.00, hx: 1.40, hy: 0.34, hz: 1.40 }, // Hero Pedestal
      { x:  3.35,  y: 0.60,  z: -3.20, hx: 0.86, hy: 0.66, hz: 0.86 }, // Right Stacked Cube
      { x:  0.0,   y: 5.475, z: -8.20, hx: 2.35, hy: 0.27, hz: 0.30 }, // Portal Top Bar
      { x:  0.0,   y: 1.325, z: -8.20, hx: 2.35, hy: 0.27, hz: 0.30 }, // Portal Bottom Bar
      { x: -2.075, y: 3.40,  z: -8.20, hx: 0.27, hy: 2.00, hz: 0.30 }, // Portal Left Bar
      { x:  2.075, y: 3.40,  z: -8.20, hx: 0.27, hy: 2.00, hz: 0.30 }, // Portal Right Bar
      { x: -8.2,   y: 2.20,  z:  1.00, hx: 0.62, hy: 1.68, hz: 0.86 }, // Left Monolith
      { x:  8.2,   y: 2.20,  z:  1.00, hx: 0.62, hy: 1.68, hz: 0.86 }  // Right Monolith
    ];

    function getTargetCollisionRadius(spec) {
      return spec.radius * 1.18 * targetOptions.scale + TARGET_SAFETY_MARGIN;
    }

    function clampTargetBounds(pos, vel, r, zMin, zMax) {
      var minX = -10.2 + r, maxX = 10.2 - r;
      var minY = 0.85 + r, maxY = 7.6 - r;
      var minZ = zMin, maxZ = Math.min(zMax, MAX_TARGET_FORWARD_Z);
      if (pos.x < minX) { pos.x = minX; if (vel && vel.x < 0) vel.x = -vel.x * 0.6; }
      if (pos.x > maxX) { pos.x = maxX; if (vel && vel.x > 0) vel.x = -vel.x * 0.6; }
      if (pos.y < minY) { pos.y = minY; if (vel && vel.y < 0) vel.y = -vel.y * 0.6; }
      if (pos.y > maxY) { pos.y = maxY; if (vel && vel.y > 0) vel.y = -vel.y * 0.6; }
      if (pos.z < minZ) { pos.z = minZ; if (vel && vel.z < 0) vel.z = -vel.z * 0.6; }
      if (pos.z > maxZ) { pos.z = maxZ; if (vel && vel.z > 0) vel.z = -vel.z * 0.6; }
    }

    function projectOutOfStaticObstacles(pos, vel, r, lockZMin, lockZMax) {
      // 1. Vertical Pillars (XZ cylinders)
      for (var p = 0; p < STATIC_PILLARS.length; p++) {
        var pil = STATIC_PILLARS[p];
        var dx = pos.x - pil.x;
        var dz = pos.z - pil.z;
        var distSq = dx * dx + dz * dz;
        var minD = pil.r + r;
        if (distSq < minD * minD) {
          var dist = Math.sqrt(distSq);
          var nx = dist > 0.0001 ? dx / dist : 1.0;
          var nz = dist > 0.0001 ? dz / dist : 0.0;
          var push = minD - dist;
          pos.x += nx * push;
          pos.z += nz * push;
          if (vel) {
            var vn = vel.x * nx + vel.z * nz;
            if (vn < 0) {
              vel.x -= 1.45 * vn * nx;
              vel.z -= 1.45 * vn * nz;
            }
          }
        }
      }

      // 2. Spheres (Hero Gyro/Knot, Ico, Octa, Upper Rings, Far Spheres)
      for (var s = 0; s < STATIC_SPHERES.length; s++) {
        var sph = STATIC_SPHERES[s];
        var sx = pos.x - sph.x;
        var sy = pos.y - sph.y;
        var sz = pos.z - sph.z;
        var sDistSq = sx * sx + sy * sy + sz * sz;
        var sMinD = sph.r + r;
        if (sDistSq < sMinD * sMinD) {
          var sDist = Math.sqrt(sDistSq);
          var snx = sDist > 0.0001 ? sx / sDist : 0.0;
          var sny = sDist > 0.0001 ? sy / sDist : 1.0;
          var snz = sDist > 0.0001 ? sz / sDist : 0.0;
          var sPush = sMinD - sDist;
          pos.x += snx * sPush;
          pos.y += sny * sPush;
          pos.z += snz * sPush;
          if (vel) {
            var svn = vel.x * snx + vel.y * sny + vel.z * snz;
            if (svn < 0) {
              vel.x -= 1.45 * svn * snx;
              vel.y -= 1.45 * svn * sny;
              vel.z -= 1.45 * svn * snz;
            }
          }
        }
      }

      // 3. Axis-Aligned Boxes (Beam, Bollard, Pedestal, Cube, Portal Bars, Monoliths)
      for (var b = 0; b < STATIC_BOXES.length; b++) {
        var box = STATIC_BOXES[b];
        var cx = Math.max(box.x - box.hx, Math.min(pos.x, box.x + box.hx));
        var cy = Math.max(box.y - box.hy, Math.min(pos.y, box.y + box.hy));
        var cz = Math.max(box.z - box.hz, Math.min(pos.z, box.z + box.hz));
        var bx = pos.x - cx;
        var by = pos.y - cy;
        var bz = pos.z - cz;
        var bDistSq = bx * bx + by * by + bz * bz;
        if (bDistSq < r * r) {
          var bnx, bny, bnz, bPush;
          if (bDistSq > 1e-6) {
            var bDist = Math.sqrt(bDistSq);
            bnx = bx / bDist; bny = by / bDist; bnz = bz / bDist;
            bPush = r - bDist;
          } else {
            // Inside box center fallback: push out along nearest face
            var ox = box.hx - Math.abs(pos.x - box.x);
            var oy = box.hy - Math.abs(pos.y - box.y);
            var oz = box.hz - Math.abs(pos.z - box.z);
            if (oy <= ox && oy <= oz) {
              bnx = 0; bny = pos.y >= box.y ? 1 : -1; bnz = 0; bPush = oy + r;
            } else if (ox <= oz) {
              bnx = pos.x >= box.x ? 1 : -1; bny = 0; bnz = 0; bPush = ox + r;
            } else {
              bnx = 0; bny = 0; bnz = pos.z >= box.z ? 1 : -1; bPush = oz + r;
            }
          }
          pos.x += bnx * bPush;
          pos.y += bny * bPush;
          pos.z += bnz * bPush;
          if (vel) {
            var bvn = vel.x * bnx + vel.y * bny + vel.z * bnz;
            if (bvn < 0) {
              vel.x -= 1.45 * bvn * bnx;
              vel.y -= 1.45 * bvn * bny;
              vel.z -= 1.45 * bvn * bnz;
            }
          }
        }
      }

      clampTargetBounds(pos, vel, r, lockZMin, lockZMax);
    }

    function applySoftRepulsion(pos, acc, r, selfIdx, positions, radii) {
      var sense = 0.72;
      // Pillars
      for (var p = 0; p < STATIC_PILLARS.length; p++) {
        var pil = STATIC_PILLARS[p];
        var dx = pos.x - pil.x;
        var dz = pos.z - pil.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var thresh = pil.r + r + sense;
        if (dist < thresh && dist > 0.001) {
          var f = ((thresh - dist) / sense);
          f = f * f * 18.0;
          acc.x += (dx / dist) * f;
          acc.z += (dz / dist) * f;
        }
      }
      // Spheres
      for (var s = 0; s < STATIC_SPHERES.length; s++) {
        var sph = STATIC_SPHERES[s];
        var sx = pos.x - sph.x, sy = pos.y - sph.y, sz = pos.z - sph.z;
        var sDist = Math.sqrt(sx * sx + sy * sy + sz * sz);
        var sThresh = sph.r + r + sense;
        if (sDist < sThresh && sDist > 0.001) {
          var sf = ((sThresh - sDist) / sense);
          sf = sf * sf * 18.0;
          acc.x += (sx / sDist) * sf;
          acc.y += (sy / sDist) * sf;
          acc.z += (sz / sDist) * sf;
        }
      }
      // Boxes
      for (var b = 0; b < STATIC_BOXES.length; b++) {
        var box = STATIC_BOXES[b];
        var cx = Math.max(box.x - box.hx, Math.min(pos.x, box.x + box.hx));
        var cy = Math.max(box.y - box.hy, Math.min(pos.y, box.y + box.hy));
        var cz = Math.max(box.z - box.hz, Math.min(pos.z, box.z + box.hz));
        var bx = pos.x - cx, by = pos.y - cy, bz = pos.z - cz;
        var bDist = Math.sqrt(bx * bx + by * by + bz * bz);
        var bThresh = r + sense;
        if (bDist < bThresh && bDist > 0.001) {
          var bf = ((bThresh - bDist) / sense);
          bf = bf * bf * 18.0;
          acc.x += (bx / bDist) * bf;
          acc.y += (by / bDist) * bf;
          acc.z += (bz / bDist) * bf;
        }
      }
      // Other targets
      for (var j = 0; j < positions.length; j++) {
        if (j === selfIdx) continue;
        var other = positions[j];
        var tx = pos.x - other.x, ty = pos.y - other.y, tz = pos.z - other.z;
        var tDist = Math.sqrt(tx * tx + ty * ty + tz * tz);
        var tThresh = r + radii[j] + sense;
        if (tDist < tThresh && tDist > 0.001) {
          var tf = ((tThresh - tDist) / sense);
          tf = tf * tf * 20.0;
          acc.x += (tx / tDist) * tf;
          acc.y += (ty / tDist) * tf;
          acc.z += (tz / tDist) * tf;
        }
      }
    }

    function resolveAllTargetCollisions(positions, velocities, radii, zMins, zMaxs, iterations) {
      var iters = iterations || 5;
      var n = positions.length;
      for (var it = 0; it < iters; it++) {
        // Pairwise target-target separation
        for (var i = 0; i < n; i++) {
          for (var j = i + 1; j < n; j++) {
            var pi = positions[i];
            var pj = positions[j];
            var dx = pi.x - pj.x;
            var dy = pi.y - pj.y;
            var dz = pi.z - pj.z;
            var distSq = dx * dx + dy * dy + dz * dz;
            var minD = radii[i] + radii[j];
            if (distSq < minD * minD) {
              var dist = Math.sqrt(distSq);
              var nx = dist > 0.0001 ? dx / dist : 1.0;
              var ny = dist > 0.0001 ? dy / dist : 0.0;
              var nz = dist > 0.0001 ? dz / dist : 0.0;
              var halfPush = (minD - dist) * 0.505;
              pi.x += nx * halfPush; pi.y += ny * halfPush; pi.z += nz * halfPush;
              pj.x -= nx * halfPush; pj.y -= ny * halfPush; pj.z -= nz * halfPush;
              if (velocities) {
                var rvx = velocities[i].x - velocities[j].x;
                var rvy = velocities[i].y - velocities[j].y;
                var rvz = velocities[i].z - velocities[j].z;
                var vn = rvx * nx + rvy * ny + rvz * nz;
                if (vn < 0) {
                  var imp = 0.75 * vn;
                  velocities[i].x -= imp * nx; velocities[i].y -= imp * ny; velocities[i].z -= imp * nz;
                  velocities[j].x += imp * nx; velocities[j].y += imp * ny; velocities[j].z += imp * nz;
                }
              }
            }
          }
        }
        // Static obstacles + room/lane bounds
        for (var k = 0; k < n; k++) {
          projectOutOfStaticObstacles(positions[k], velocities ? velocities[k] : null, radii[k], zMins[k], zMaxs[k]);
        }
      }
    }

    function pickSafeRandomGoal(inst, idx) {
      var r = getTargetCollisionRadius(inst.spec);
      var zMin = targetOptions.move3D ? -12.2 : (inst.spec.baseZ - inst.spec.ampZ);
      var zMax = targetOptions.move3D ? MAX_TARGET_FORWARD_Z : Math.min(MAX_TARGET_FORWARD_Z, inst.spec.baseZ + inst.spec.ampZ);
      var xSpan = targetOptions.move3D ? 6.8 : Math.min(6.0, inst.spec.ampX + 0.8);
      var yMin = 1.15 + r;
      var yMax = targetOptions.move3D ? 5.9 : Math.min(5.9, inst.spec.baseY + inst.spec.ampY + 0.9);
      if (!targetOptions.move3D) {
        yMin = Math.max(1.15 + r, inst.spec.baseY - inst.spec.ampY - 0.7);
      }
      var candidate = new THREE.Vector3();
      for (var tries = 0; tries < 14; tries++) {
        candidate.set(
          (Math.random() * 2 - 1) * xSpan,
          yMin + Math.random() * Math.max(0.4, yMax - yMin),
          zMin + Math.random() * Math.max(0.05, zMax - zMin)
        );
        projectOutOfStaticObstacles(candidate, null, r + 0.15, zMin, zMax);
        // Ensure reasonable travel distance from current position
        if (candidate.distanceTo(inst.simPos) > 1.8) {
          inst.randGoal.copy(candidate);
          return;
        }
      }
      inst.randGoal.copy(candidate);
    }

    function evalStructuredTargetAt(inst, idx, clockSec, outVec) {
      var s = inst.spec;
      var t = clockSec + s.phase;
      if (!targetOptions.move3D) {
        outVec.set(
          s.baseX + Math.sin(t * s.freqX) * s.ampX,
          s.baseY + Math.sin(t * s.freqY) * s.ampY,
          s.baseZ + Math.cos(t * s.freqX) * s.ampZ
        );
      } else {
        // Rich 3D corridor weave sweeping forward/backward up to MAX_TARGET_FORWARD_Z (2.40m)
        var zCenter = -4.6 - idx * 0.45;
        var zAmp = 6.2 - idx * 0.25;
        var zFreq = 0.52 + idx * 0.11;
        var zVal = zCenter + Math.sin(t * zFreq + idx * 1.25) * zAmp;
        zVal = Math.max(-12.2, Math.min(MAX_TARGET_FORWARD_Z, zVal));
        outVec.set(
          Math.sin(t * (s.freqX * 0.85)) * Math.min(5.8, s.ampX + 1.1),
          Math.max(1.3, Math.min(5.6, s.baseY + Math.sin(t * (s.freqY * 0.85)) * (s.ampY + 0.55))),
          zVal
        );
      }
      return outVec;
    }

    // Timestamped target history ring buffer (supports delayed Base Render & black-box prediction for ALL modes)
    var targetHistory = [];
    var MAX_TARGET_HISTORY_SEC = 1.6;
    var steerAcc = new THREE.Vector3();
    var desiredPos = new THREE.Vector3();
    var prevSimPositions = targetInstances.map(function (inst) { return inst.simPos.clone(); });

    function pushTargetHistorySnapshot(clockSec) {
      var items = [];
      for (var i = 0; i < targetInstances.length; i++) {
        var inst = targetInstances[i];
        items.push({
          pos: inst.simPos.clone(),
          vel: inst.simVel.clone(),
          rotY: targetOptions.spinZ
            ? inst.spinAngle
            : Math.max(-0.28, Math.min(0.28, inst.simVel.x * 0.055)),
          rotZ: 0.0,
          spinOmega: inst.spinOmega,
          haloZ: (clockSec + inst.spec.phase) * 1.4
        });
      }
      targetHistory.push({ clock: clockSec, items: items });
      var cutoff = clockSec - MAX_TARGET_HISTORY_SEC;
      while (targetHistory.length > 2 && targetHistory[1].clock < cutoff) {
        targetHistory.shift();
      }
    }

    function stepTargetsSimulation(dt) {
      var n = targetInstances.length;
      var positions = [];
      var velocities = [];
      var radii = [];
      var zMins = [];
      var zMaxs = [];

      for (var i = 0; i < n; i++) {
        var inst = targetInstances[i];
        var r = getTargetCollisionRadius(inst.spec);
        radii.push(r);
        zMins.push(targetOptions.move3D ? -12.2 : (inst.spec.baseZ - inst.spec.ampZ));
        zMaxs.push(targetOptions.move3D ? MAX_TARGET_FORWARD_Z : Math.min(MAX_TARGET_FORWARD_Z, inst.spec.baseZ + inst.spec.ampZ));
        prevSimPositions[i].copy(inst.simPos);
        positions.push(inst.simPos);
        velocities.push(inst.simVel);
      }

      if (dt > 0.0001) {
        var safeDt = Math.min(dt, 0.05);
        var spdMul = targetOptions.speed;
        targetPatternClock += safeDt * spdMul;
        for (var j = 0; j < n; j++) {
          var tInst = targetInstances[j];
          var tr = radii[j];

          if (!targetOptions.move3D && !targetOptions.randomMove) {
            // Exact clean analytical lane motion + smooth transition from any prior 3D/Random position
            evalStructuredTargetAt(tInst, j, targetPatternClock, desiredPos);
            if (tInst.simPos.distanceTo(desiredPos) < 0.08) {
              tInst.simPos.copy(desiredPos);
            } else {
              var snapBlend = 1.0 - Math.exp(-safeDt * Math.max(4.0, 6.5 * spdMul));
              tInst.simPos.lerp(desiredPos, snapBlend);
            }
          } else if (targetOptions.randomMove) {
            // Unpredictable bot-like steering with random direction/waypoint changes
            tInst.randTimer -= safeDt * Math.max(0.35, spdMul);
            if (tInst.randTimer <= 0 || tInst.simPos.distanceTo(tInst.randGoal) < 0.75) {
              pickSafeRandomGoal(tInst, j);
              tInst.randTimer = 0.45 + Math.random() * 0.95;
            }
            var toGoalX = tInst.randGoal.x - tInst.simPos.x;
            var toGoalY = tInst.randGoal.y - tInst.simPos.y;
            var toGoalZ = tInst.randGoal.z - tInst.simPos.z;
            var toLen = Math.sqrt(toGoalX * toGoalX + toGoalY * toGoalY + toGoalZ * toGoalZ);
            var cruiseSpeed = (targetOptions.move3D ? 4.6 : 4.2) * spdMul;
            var desVx = toLen > 0.01 ? (toGoalX / toLen) * cruiseSpeed : 0;
            var desVy = toLen > 0.01 ? (toGoalY / toLen) * cruiseSpeed : 0;
            var desVz = toLen > 0.01 ? (toGoalZ / toLen) * cruiseSpeed : 0;
            var gainR = 5.2 * Math.max(0.6, spdMul);
            steerAcc.set(
              (desVx - tInst.simVel.x) * gainR,
              (desVy - tInst.simVel.y) * gainR,
              (desVz - tInst.simVel.z) * gainR
            );
            applySoftRepulsion(tInst.simPos, steerAcc, tr, j, positions, radii);
            tInst.simVel.addScaledVector(steerAcc, safeDt);
            var maxSpdR = 6.4 * Math.max(0.5, spdMul);
            var spd = tInst.simVel.length();
            if (spd > maxSpdR) tInst.simVel.multiplyScalar(maxSpdR / spd);
            tInst.simPos.addScaledVector(tInst.simVel, safeDt);
          } else {
            // 3D structured weave (move3D ON, randomMove OFF) with smooth obstacle steering
            evalStructuredTargetAt(tInst, j, targetPatternClock, desiredPos);
            var springK = 10.0 * Math.max(0.6, spdMul * spdMul);
            var dampK = 3.8 * Math.max(0.6, spdMul);
            steerAcc.set(
              (desiredPos.x - tInst.simPos.x) * springK - tInst.simVel.x * dampK,
              (desiredPos.y - tInst.simPos.y) * springK - tInst.simVel.y * dampK,
              (desiredPos.z - tInst.simPos.z) * springK - tInst.simVel.z * dampK
            );
            applySoftRepulsion(tInst.simPos, steerAcc, tr, j, positions, radii);
            tInst.simVel.addScaledVector(steerAcc, safeDt);
            var maxSpd3 = 7.2 * Math.max(0.5, spdMul);
            var spd3 = tInst.simVel.length();
            if (spd3 > maxSpd3) tInst.simVel.multiplyScalar(maxSpd3 / spd3);
            tInst.simPos.addScaledVector(tInst.simVel, safeDt);
          }

          // Y-axis coin-spin toggle (scaled by Target Speed)
          if (targetOptions.spinZ) {
            tInst.spinOmega = tInst.spinDir * spdMul;
            tInst.spinAngle += tInst.spinOmega * safeDt;
          } else {
            tInst.spinOmega = 0.0;
            // Smoothly return coin angle modulo 2*PI back toward 0 when disabled
            var wrapped = ((tInst.spinAngle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            tInst.spinAngle = wrapped * Math.exp(-safeDt * 10.0);
          }
        }

        // Hard iterative 3D collision projection (guarantees 0 clipping with objects & other targets!)
        resolveAllTargetCollisions(positions, velocities, radii, zMins, zMaxs, 6);

        // Compute exact achieved world-space velocity for Motion Vectors
        var maxCapVel = Math.max(11.0, 11.0 * spdMul);
        for (var m = 0; m < n; m++) {
          var mInst = targetInstances[m];
          mInst.simVel.subVectors(mInst.simPos, prevSimPositions[m]).divideScalar(safeDt);
          if (mInst.simVel.length() > maxCapVel) mInst.simVel.setLength(maxCapVel);
        }
      } else {
        // Initial placement at clock = 0
        for (var initIdx = 0; initIdx < n; initIdx++) {
          evalStructuredTargetAt(targetInstances[initIdx], initIdx, 0, targetInstances[initIdx].simPos);
          targetInstances[initIdx].simVel.set(0, 0, 0);
        }
        resolveAllTargetCollisions(positions, null, radii, zMins, zMaxs, 6);
      }

      pushTargetHistorySnapshot(targetClock);
    }

    function sampleTargetHistoryAt(clockSec, idx, outPos, outVel, outMeta) {
      var hist = targetHistory;
      if (hist.length === 0) {
        var inst0 = targetInstances[idx];
        outPos.copy(inst0.simPos);
        outVel.copy(inst0.simVel);
        if (outMeta) { outMeta.rotY = 0; outMeta.rotZ = inst0.spinAngle; outMeta.spinOmega = inst0.spinOmega; outMeta.haloZ = 0; }
        return;
      }
      if (clockSec <= hist[0].clock) {
        var f = hist[0].items[idx];
        outPos.copy(f.pos);
        outVel.copy(f.vel);
        if (outMeta) { outMeta.rotY = f.rotY; outMeta.rotZ = f.rotZ; outMeta.spinOmega = f.spinOmega; outMeta.haloZ = f.haloZ; }
        return;
      }
      var last = hist.length - 1;
      if (clockSec >= hist[last].clock) {
        var l = hist[last].items[idx];
        outPos.copy(l.pos);
        outVel.copy(l.vel);
        if (outMeta) { outMeta.rotY = l.rotY; outMeta.rotZ = l.rotZ; outMeta.spinOmega = l.spinOmega; outMeta.haloZ = l.haloZ; }
        return;
      }
      for (var i = last - 1; i >= 0; i--) {
        var a = hist[i];
        var b = hist[i + 1];
        if (clockSec >= a.clock && clockSec <= b.clock) {
          var span = Math.max(0.0001, b.clock - a.clock);
          var t = Math.max(0, Math.min(1, (clockSec - a.clock) / span));
          var ia = a.items[idx];
          var ib = b.items[idx];
          outPos.lerpVectors(ia.pos, ib.pos, t);
          outVel.lerpVectors(ia.vel, ib.vel, t);
          if (outMeta) {
            outMeta.rotY = ia.rotY + (ib.rotY - ia.rotY) * t;
            outMeta.rotZ = ia.rotZ + (ib.rotZ - ia.rotZ) * t;
            outMeta.spinOmega = ia.spinOmega + (ib.spinOmega - ia.spinOmega) * t;
            outMeta.haloZ = ia.haloZ + (ib.haloZ - ia.haloZ) * t;
          }
          return;
        }
      }
    }

    var obsP0 = new THREE.Vector3();
    var obsP1 = new THREE.Vector3();
    var obsP2 = new THREE.Vector3();
    var obsV0 = new THREE.Vector3();
    var obsV1 = new THREE.Vector3();
    var obsAccel = new THREE.Vector3();
    var sampleMeta = { rotY: 0, rotZ: 0, spinOmega: 0, haloZ: 0 };

    function applyTargetsAtClock(clockSec) {
      for (var i = 0; i < targetInstances.length; i++) {
        var inst = targetInstances[i];
        sampleTargetHistoryAt(clockSec, i, inst.group.position, inst.velocity, sampleMeta);
        inst.group.rotation.y = sampleMeta.rotY;
        inst.group.rotation.z = sampleMeta.rotZ;
        inst.halo.rotation.z = sampleMeta.haloZ;
        inst.centerUniform.copy(inst.group.position);
        inst.spinUniform.value = sampleMeta.spinOmega;
        inst.group.updateMatrixWorld(true);
      }
    }

    // In-Engine Entity Dead-Reckoning Prediction (black-box past-state monitoring):
    // Estimates each target's velocity & acceleration strictly from past observations in targetHistory
    // (no future peeking — works identically across deterministic, 3D, and Random bot movement!).
    function applyTargetsPredicted(obsClockSec, horizonSec, model) {
      var h = Math.max(0, horizonSec || 0);
      var dtObs = 0.032;
      var predPositions = [];
      var predRadii = [];
      var predZMins = [];
      var predZMaxs = [];

      for (var i = 0; i < targetInstances.length; i++) {
        var inst = targetInstances[i];
        sampleTargetHistoryAt(obsClockSec, i, obsP0, obsV0, sampleMeta);
        sampleTargetHistoryAt(Math.max(0, obsClockSec - dtObs), i, obsP1, obsV1, null);
        sampleTargetHistoryAt(Math.max(0, obsClockSec - 2.0 * dtObs), i, obsP2, obsAccel, null);

        if (obsClockSec >= 2.0 * dtObs) {
          obsV0.subVectors(obsP0, obsP1).divideScalar(dtObs);
          obsV1.subVectors(obsP1, obsP2).divideScalar(dtObs);
          obsAccel.subVectors(obsV0, obsV1).divideScalar(dtObs);
          if (obsAccel.length() > 28.0) obsAccel.setLength(28.0);
        } else {
          obsAccel.set(0, 0, 0);
        }

        inst.group.position.copy(obsP0).addScaledVector(obsV0, h);
        inst.velocity.copy(obsV0);

        if (model === 'acceleration') {
          inst.group.position.addScaledVector(obsAccel, 0.5 * h * h);
          inst.velocity.addScaledVector(obsAccel, h);
        } else if (model === 'damped') {
          var hDamp = (h > 0.0001) ? ((1.0 - Math.exp(-2.6 * h)) / 2.6) : 0;
          var dotVA = obsV0.dot(obsAccel);
          var decelPull = (dotVA < 0) ? 0.72 : 1.0;
          var hEff = hDamp * decelPull;
          inst.group.position.copy(obsP0).addScaledVector(obsV0, hEff).addScaledVector(obsAccel, 0.35 * hEff * hEff);
          inst.velocity.copy(obsV0).addScaledVector(obsAccel, 0.5 * hEff);
        }

        if (Math.abs(sampleMeta.spinOmega) > 0.01) {
          inst.group.rotation.y = sampleMeta.rotY + sampleMeta.spinOmega * h;
        } else {
          inst.group.rotation.y = Math.max(-0.28, Math.min(0.28, inst.velocity.x * 0.055));
        }
        inst.group.rotation.z = 0.0;
        inst.halo.rotation.z = sampleMeta.haloZ + 1.4 * h;
        inst.spinUniform.value = sampleMeta.spinOmega;

        predPositions.push(inst.group.position);
        predRadii.push(getTargetCollisionRadius(inst.spec));
        predZMins.push(targetOptions.move3D ? -12.2 : (inst.spec.baseZ - inst.spec.ampZ));
        predZMaxs.push(targetOptions.move3D ? MAX_TARGET_FORWARD_Z : Math.min(MAX_TARGET_FORWARD_Z, inst.spec.baseZ + inst.spec.ampZ));
      }

      // Ensure predicted target positions never clip static objects or each other either
      resolveAllTargetCollisions(predPositions, null, predRadii, predZMins, predZMaxs, 4);

      for (var k = 0; k < targetInstances.length; k++) {
        var instK = targetInstances[k];
        instK.centerUniform.copy(instK.group.position);
        instK.group.updateMatrixWorld(true);
      }
    }

    function updateScene(dt, movingTargetsEnabled, opts) {
      if (opts) {
        if (typeof opts.targetScale === 'number') {
          targetOptions.scale = Math.max(0.3, Math.min(1.0, opts.targetScale));
        }
        if (typeof opts.targetSpeed === 'number') {
          targetOptions.speed = Math.max(0.2, Math.min(2.5, opts.targetSpeed));
        }
        targetOptions.spinZ = !!opts.targetSpinZ;
        var prev3D = targetOptions.move3D;
        var prevRand = targetOptions.randomMove;
        targetOptions.move3D = !!opts.targetMove3D;
        targetOptions.randomMove = !!opts.targetRandom;
        if (targetOptions.randomMove && (!prevRand || prev3D !== targetOptions.move3D)) {
          for (var rg = 0; rg < targetInstances.length; rg++) {
            pickSafeRandomGoal(targetInstances[rg], rg);
            targetInstances[rg].randTimer = 0.35 + rg * 0.16;
          }
        }
        rotatingObjectsEnabled = !!opts.rotatingObjects;
      }

      if (rotatingObjectsEnabled) {
        objectClock += dt;
        applyRotatingObjectsAtClock(objectClock);
      }

      targetsGroup.visible = !!movingTargetsEnabled;
      if (movingTargetsEnabled) {
        targetClock += dt;
        stepTargetsSimulation(dt);
        applyTargetsAtClock(targetClock);
        var baseScale = targetOptions.scale;
        for (var i = 0; i < targetInstances.length; i++) {
          var inst = targetInstances[i];
          // Decay hit-flash & recoil scale bounce (scaled cleanly by Target Scale)
          if (inst.hitFlash > 0) {
            inst.hitFlash = Math.max(0, inst.hitFlash - dt * 2.8);
            var bump = baseScale * (1.0 + Math.sin(inst.hitFlash * Math.PI) * 0.26);
            inst.group.scale.set(bump, bump, bump);
            inst.faceMat.emissive.copy(flashColor).multiplyScalar(inst.hitFlash * 0.85);
            inst.haloMat.color.copy(inst.baseHaloColor).lerp(flashColor, inst.hitFlash);
          } else {
            if (inst.group.scale.x !== baseScale) {
              inst.group.scale.set(baseScale, baseScale, baseScale);
            }
            inst.faceMat.emissive.setHex(0x000000);
            inst.haloMat.color.copy(inst.baseHaloColor);
          }
        }
      }

      // Animate FPS weapon breathing sway, recoil recovery, and muzzle flash
      weaponClock += dt;
      if (weaponRecoil > 0) {
        weaponRecoil = Math.max(0, weaponRecoil - dt * 8.5);
      }
      if (weaponFlash > 0) {
        weaponFlash = Math.max(0, weaponFlash - dt * 16.0);
        muzzleFlashGroup.visible = weaponFlash > 0.05;
        var fScale = 0.55 + weaponFlash * 0.85;
        muzzleFlashGroup.scale.set(fScale, fScale, fScale * 1.25);
        muzzleFlashGroup.rotation.z += dt * 28.0;
        flashMatCore.opacity = weaponFlash;
        flashMatOuter.opacity = weaponFlash * 0.85;
      } else if (muzzleFlashGroup.visible) {
        muzzleFlashGroup.visible = false;
      }

      var swayX = Math.sin(weaponClock * 1.65) * 0.0025;
      var swayY = Math.sin(weaponClock * 3.30) * 0.0022;
      var kickCurve = weaponRecoil * weaponRecoil;
      weaponPivot.position.set(
        WEAPON_BASE_POS.x + swayX,
        WEAPON_BASE_POS.y + swayY + kickCurve * 0.012,
        WEAPON_BASE_POS.z + kickCurve * 0.058
      );
      weaponPivot.rotation.set(
        WEAPON_BASE_ROT.x + kickCurve * 0.105,
        WEAPON_BASE_ROT.y,
        WEAPON_BASE_ROT.z - kickCurve * 0.03
      );
      gunLedMat.color.copy(gunLedBaseColor).lerp(gunLedFlashColor, weaponFlash);

      // Update active tracer & shockwave FX
      for (var f = activeFx.length - 1; f >= 0; f--) {
        var fx = activeFx[f];
        fx.age += dt;
        if (fx.age >= fx.maxAge) {
          fxGroup.remove(fx.mesh);
          fx.mat.dispose();
          activeFx.splice(f, 1);
          continue;
        }
        var u = fx.age / fx.maxAge;
        fx.mat.opacity = (1.0 - u) * (1.0 - u);
        if (fx.type === 'ring') {
          var sc = 0.55 + u * fx.maxScale;
          fx.mesh.scale.set(sc, sc, sc);
        }
      }
    }

    // Initialize target starting positions & initial random goals cleanly
    updateScene(0, true);
    for (var ig = 0; ig < targetInstances.length; ig++) {
      pickSafeRandomGoal(targetInstances[ig], ig);
    }

    function raycastCenterOcclusionAware(camera) {
      raycaster.setFromCamera(centerNdc, camera);
      var prevFxVis = fxGroup.visible;
      fxGroup.visible = false;
      var hits = raycaster.intersectObjects(scene.children, true);
      fxGroup.visible = prevFxVis;
      return hits.length > 0 ? hits[0] : null;
    }

    function checkCrosshairOnTarget(camera) {
      if (!targetsGroup.visible) return false;
      var firstHit = raycastCenterOcclusionAware(camera);
      return !!(firstHit && firstHit.object && firstHit.object.userData.targetInstance);
    }

    function fireShot(camera) {
      var firstHit = raycastCenterOcclusionAware(camera);
      if (weaponVisible) {
        weaponPivot.updateMatrixWorld(true);
        muzzleTipNode.getWorldPosition(muzzleWorld);
        muzzleWorld.applyMatrix4(camera.matrixWorld);
        weaponRecoil = 1.0;
        weaponFlash = 1.0;
      } else {
        muzzleWorld.copy(muzzleLocal).applyMatrix4(camera.matrixWorld);
      }

      if (!firstHit) {
        raycaster.setFromCamera(centerNdc, camera);
        shotDir.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 30);
        spawnShotFx(muzzleWorld, shotDir, null, '#00d9ff', false, false);
        return { hit: false, bullseye: false };
      }

      var inst = firstHit.object && firstHit.object.userData.targetInstance;
      var worldNormal = null;
      if (firstHit.face) {
        worldNormal = firstHit.face.normal.clone().transformDirection(firstHit.object.matrixWorld).normalize();
      }

      if (inst && targetsGroup.visible) {
        // Measure radial distance from bullseye center (scaled by Target Scale)
        var distFromCenter = firstHit.point.distanceTo(inst.group.position);
        var isBullseye = distFromCenter <= inst.spec.radius * targetOptions.scale * 0.42;
        inst.hitFlash = 1.0;

        spawnShotFx(
          muzzleWorld,
          firstHit.point,
          worldNormal,
          isBullseye ? '#ffbe3b' : '#18e0a4',
          true,
          isBullseye
        );
        return {
          hit: true,
          bullseye: isBullseye,
          distance: firstHit.distance
        };
      }

      // Impact on wall, floor, pillar, or sculpture
      spawnShotFx(muzzleWorld, firstHit.point, worldNormal, '#00d9ff', false, false);
      return { hit: false, bullseye: false };
    }

    function renderVelocityPass(renderer, camera, target) {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0.0);
      renderer.clear(true, true, false);

      var hasTargets = !!targetsGroup.visible;
      var hasRot = !!rotatingObjectsEnabled;
      if (!hasTargets && !hasRot) return;

      var prevTargetsVis = targetsGroup.visible;
      var prevFxVis = fxGroup.visible;
      var prevBg = scene.background;
      var savedVis = [];
      for (var c0 = 0; c0 < scene.children.length; c0++) {
        savedVis.push(scene.children[c0].visible);
      }

      // Step 1: Depth-only pre-pass of purely static geometry (walls, pillars, floor, etc.)
      // Hide dynamic moving targets AND active rotating sculptures so mutual Z-occlusion is exact in Step 2.
      scene.background = null;
      targetsGroup.visible = false;
      fxGroup.visible = false;
      if (hasRot) {
        for (var r0 = 0; r0 < rotatingSculptures.length; r0++) {
          rotatingSculptures[r0].mesh.visible = false;
        }
      }
      scene.overrideMaterial = depthOnlyMat;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;

      // Step 2: Render dynamic objects (rotating sculptures with alpha=0.5, moving targets with alpha=1.0)
      for (var c = 0; c < scene.children.length; c++) {
        scene.children[c].visible = false;
      }

      if (hasRot) {
        // Ensure heroGroup (parent of torusKnot & gyroRing) is visible while its children render velocity
        heroGroup.visible = true;
        for (var r1 = 0; r1 < rotatingSculptures.length; r1++) {
          var rs = rotatingSculptures[r1];
          rs.mesh.visible = true;
          rs.mesh.material = rs.velMat;
        }
      }
      if (hasTargets) {
        targetsGroup.visible = true;
        for (var i = 0; i < targetInstances.length; i++) {
          var inst = targetInstances[i];
          inst.disc.material = inst.velMat;
          inst.halo.material = inst.velMat;
        }
      }

      renderer.render(scene, camera);

      // Restore original materials and visibility cleanly
      if (hasTargets) {
        for (var j = 0; j < targetInstances.length; j++) {
          var instR = targetInstances[j];
          instR.disc.material = instR.discMats;
          instR.halo.material = instR.haloMat;
        }
      }
      for (var k = 0; k < scene.children.length; k++) {
        scene.children[k].visible = savedVis[k];
      }
      if (hasRot) {
        for (var r2 = 0; r2 < rotatingSculptures.length; r2++) {
          var rsR = rotatingSculptures[r2];
          rsR.mesh.material = rsR.origMat;
          rsR.mesh.visible = true;
        }
      }
      targetsGroup.visible = prevTargetsVis;
      fxGroup.visible = prevFxVis;
      scene.background = prevBg;
    }

    return {
      scene: scene,
      weaponScene: weaponScene,
      updateScene: updateScene,
      setWeaponVisible: setWeaponVisible,
      applyTargetsAtClock: applyTargetsAtClock,
      applyTargetsPredicted: applyTargetsPredicted,
      applyRotatingObjectsAtClock: applyRotatingObjectsAtClock,
      getTargetClock: function () { return targetClock; },
      getObjectClock: function () { return objectClock; },
      renderVelocityPass: renderVelocityPass,
      checkCrosshairOnTarget: checkCrosshairOnTarget,
      fireShot: fireShot,
      bounds: {
        minX: -11.5,
        maxX: 11.5,
        minY: 0.7,
        maxY: 9.8,
        minZ: -13.5,
        maxZ: 9.8
      }
    };
  }

  window.FrameWarp.createParallaxScene = createParallaxScene;
})();
