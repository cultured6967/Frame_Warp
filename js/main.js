(function () {
  'use strict';

  var FW = window.FrameWarp;
  var MODES = FW.MODES;

  var MODE_BADGE_LABELS = {
    0: 'RAW VOIDS (NO PRED)',
    1: 'INPAINTED (NO PRED)',
    2: 'PREDICTIVE (RAW VOIDS)',
    3: 'PREDICTIVE + INPAINTED',
    4: 'GROUND TRUTH (0ms)',
    5: 'DEPTH BUFFER (LINEAR)',
    6: 'RAW DELAYED (NO WARP)'
  };

  function init() {
    var canvas = document.getElementById('gl-canvas');
    var desyncRequested = true;
    try {
      if (window.localStorage) {
        desyncRequested = (window.localStorage.getItem('frameWarp_desyncCanvas') !== '0');
      }
    } catch (e) {}
    var desyncActive = false;
    var renderer;
    try {
      var ctxAttrs = {
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: 'high-performance',
        desynchronized: desyncRequested
      };
      var glContext = canvas.getContext('webgl2', ctxAttrs) || canvas.getContext('webgl', ctxAttrs);
      if (glContext && glContext.getContextAttributes) {
        var actualAttrs = glContext.getContextAttributes();
        desyncActive = !!(actualAttrs && actualAttrs.desynchronized);
      }
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        context: glContext || undefined,
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false
      });
    } catch (err) {
      document.body.innerHTML =
        '<div style="padding:32px;color:#fff;font-family:sans-serif">' +
        '<h2>WebGL Initialization Failed</h2><p>' + String(err) + '</p></div>';
      return;
    }

    renderer.autoClear = false;
    renderer.setClearColor(0x0c1320, 1.0);

    var contextLost = false;
    var contextLostBanner = null;
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      contextLost = true;
      if (!contextLostBanner) {
        contextLostBanner = document.createElement('div');
        contextLostBanner.style.cssText =
          'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;' +
          'background:rgba(8,13,24,0.88);color:#e6f0ff;font-family:system-ui,sans-serif;text-align:center;padding:24px;';
        contextLostBanner.innerHTML =
          '<div style="max-width:420px;background:#10192b;border:1px solid rgba(56,189,248,0.35);border-radius:12px;padding:22px 26px;">' +
          '<h3 style="margin:0 0 8px;color:#38bdf8;">WebGL Context Lost</h3>' +
          '<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#b8c7de;">The browser GPU process reset the WebGL2 context. Waiting for automatic restore, or click reload.</p>' +
          '<button type="button" onclick="location.reload()" style="padding:8px 16px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,0.18);color:#e6f0ff;cursor:pointer;font-weight:600;">Reload Demo</button>' +
          '</div>';
        document.body.appendChild(contextLostBanner);
      }
      contextLostBanner.style.display = 'flex';
    }, false);

    canvas.addEventListener('webglcontextrestored', function () {
      contextLost = false;
      if (contextLostBanner) {
        contextLostBanner.style.display = 'none';
      }
      pipeline.resize(window.innerWidth, window.innerHeight);
      pipeline.forceBaseCapture();
    }, false);

    // Build 3D scene, camera controller, and dual-rate reprojection pipeline
    var sceneBundle = FW.createParallaxScene(renderer);
    var config = {
      frameWarp: true,
      frameGen: false,
      frameGenMode: 'interpolate', // 'extrapolate' | 'interpolate'
      frameGenMult: 2,
      autoDisengageWarp: false,
      edgeVoidTolerancePct: 25,
      motionVectors: false,
      matchDisplayHz: true,
      baseFpsCap: 60,
      fpsFluctuation: false,
      fpsFluctuationLevel: 1, // 1..5 (Normal .. Stutter Struggle)
      engineLatencyMs: 67,
      predictiveInput: false,
      predictiveOvershootGuard: true,
      predictiveTargets: false,
      predictionHorizonMs: 83.7,
      predictionModel: 'velocity', // 'velocity' | 'acceleration'
      predictionFiltering: true,
      inputSampleMode: '1', // '1' | '2' | '4' | 'raw'
      matchLatency: true,
      inpainting: false,
      inpaintSharpness: 1.0, // 0.0 (Smooth) .. 1.0 (Sharp Clone)
      inpaintEdgeDither: true,
      inpaintDitherBandPx: 28,
      inpaintCloneMode: 'lastframe', // 'translate' | 'mirror' | 'lastframe'
      overscanPct: 0, // 0..50% Base Render FOV overscan margin
      fovDeg: 68, // 50..110 vertical FOV degrees
      warpQuality: 'high', // 'fast' | 'high' | 'ultra'
      antialias: true,
      ssr: false,
      sweepMode: 'sweep', // 'sweep' | 'circle'
      sweepSpeed: 1.0,
      movingTargets: true,
      targetScale: 1.0,
      targetSpeed: 1.0,
      targetSpinZ: true,
      targetMove3D: false,
      targetRandom: true,
      rotatingObjects: true,
      crosshair: true,
      latencyDot: false,
      showWeapon: false,
      viewMode: 'full', // 'full' | 'split' | 'depth'
      advancedOptions: false,
      splitPos: 0.5,
      splitLeft: MODES.RAW_VOIDS,
      splitRight: MODES.RAW_NO_WARP,
      tearThreshold: 0.15
    };

    // DOM references
    var elSplitOverlay = document.getElementById('split-overlay');
    var elSplitLine = document.getElementById('split-line');
    var elBadgeLeft = document.getElementById('split-badge-left');
    var elBadgeRight = document.getElementById('split-badge-right');
    var elSplitConfig = document.getElementById('section-split-config');
    var elSelectLeft = document.getElementById('select-split-left');
    var elSelectRight = document.getElementById('select-split-right');

    var elRowFrameWarp = document.getElementById('row-framewarp');
    var elRowPredictive = document.getElementById('row-predictive');
    var elRowInpainting = document.getElementById('row-inpainting');
    var elSectionInpaint = document.getElementById('section-inpaint');
    var elCheckAdvanced = document.getElementById('check-advanced');
    var elToggleFrameWarp = document.getElementById('toggle-framewarp');
    var elDescFrameWarp = document.getElementById('desc-framewarp');
    var elBtnResetWarp = document.getElementById('btn-reset-warp');
    var elToggleFrameGen = document.getElementById('toggle-framegen');
    var elDescFrameGen = document.getElementById('desc-framegen');
    var elBtnResetFg = document.getElementById('btn-reset-fg');
    var elSliderFgMult = document.getElementById('slider-fg-mult');
    var elLabelFgMult = document.getElementById('label-fg-mult');
    var elToggleAutoDisengage = document.getElementById('toggle-auto-disengage');
    var elDescAutoDisengage = document.getElementById('desc-auto-disengage');
    var elSliderEdgeTolerance = document.getElementById('slider-edge-tolerance');
    var elLabelEdgeTolerance = document.getElementById('label-edge-tolerance');
    var elToggleMotionVec = document.getElementById('toggle-motionvec');
    var elDescMotionVec = document.getElementById('desc-motionvec');
    var elSliderFpsCap = document.getElementById('slider-fps-cap');
    var elLabelFpsCap = document.getElementById('label-fps-cap');
    var elCheckMatchHz = document.getElementById('check-match-hz');
    var elTickFpsMid = document.getElementById('tick-fps-mid');
    var elTickFpsMax = document.getElementById('tick-fps-max');
    var elSliderLatency = document.getElementById('slider-latency');
    var elLabelLatency = document.getElementById('label-latency');
    var elToggleFpsFluct = document.getElementById('toggle-fps-fluct');
    var elDescFpsFluct = document.getElementById('desc-fps-fluct');
    var elSliderFpsFluct = document.getElementById('slider-fps-fluct');
    var elLabelFpsFluct = document.getElementById('label-fps-fluct');
    var elTogglePredictive = document.getElementById('toggle-predictive');
    var elDescPredictive = document.getElementById('desc-predictive');
    var elToggleOvershoot = document.getElementById('toggle-overshoot');
    var elDescOvershoot = document.getElementById('desc-overshoot');
    var elTogglePredTargets = document.getElementById('toggle-pred-targets');
    var elDescPredTargets = document.getElementById('desc-pred-targets');
    var elSliderHorizon = document.getElementById('slider-horizon');
    var elLabelHorizon = document.getElementById('label-horizon');
    var elCheckMatch = document.getElementById('check-match-latency');
    var elTogglePredFilter = document.getElementById('toggle-pred-filter');
    var elDescPredFilter = document.getElementById('desc-pred-filter');
    var inputRateButtons = document.querySelectorAll('[data-input-rate]');
    var elDescInputRate = document.getElementById('desc-input-rate');

    var elToggleInpainting = document.getElementById('toggle-inpainting');
    var elDescInpainting = document.getElementById('desc-inpainting');
    var elSliderSharpness = document.getElementById('slider-sharpness');
    var elLabelSharpness = document.getElementById('label-sharpness');
    var elToggleDither = document.getElementById('toggle-dither');
    var elDescDither = document.getElementById('desc-dither');
    var elSliderDitherBand = document.getElementById('slider-dither-band');
    var elLabelDitherBand = document.getElementById('label-dither-band');
    var elSliderOverscan = document.getElementById('slider-overscan');
    var elLabelOverscan = document.getElementById('label-overscan');
    var elSliderFov = document.getElementById('slider-fov');
    var elLabelFov = document.getElementById('label-fov');
    var elToggleAntialias = document.getElementById('toggle-antialias');
    var elDescAntialias = document.getElementById('desc-antialias');
    var elToggleSsr = document.getElementById('toggle-ssr');
    var elDescSsr = document.getElementById('desc-ssr');
    var elToggleDesync = document.getElementById('toggle-desync');
    var elDescDesync = document.getElementById('desc-desync');
    var elToggleAutoSweep = document.getElementById('toggle-autosweep');
    var elDescAutoSweep = document.getElementById('desc-autosweep');
    var elSliderSweepSpeed = document.getElementById('slider-sweep-speed');
    var elLabelSweepSpeed = document.getElementById('label-sweep-speed');
    var sweepModeButtons = document.querySelectorAll('[data-sweep-mode]');
    var elToggleTargets = document.getElementById('toggle-targets');
    var elSliderTargetScale = document.getElementById('slider-target-scale');
    var elLabelTargetScale = document.getElementById('label-target-scale');
    var elSliderTargetSpeed = document.getElementById('slider-target-speed');
    var elLabelTargetSpeed = document.getElementById('label-target-speed');
    var elCheckTargetSpin = document.getElementById('check-target-spin');
    var elCheckTarget3D = document.getElementById('check-target-3d');
    var elCheckTargetRandom = document.getElementById('check-target-random');
    var elToggleRotatingObj = document.getElementById('toggle-rotating-obj');
    var elDescRotatingObj = document.getElementById('desc-rotating-obj');
    var elToggleCrosshair = document.getElementById('toggle-crosshair');
    var elToggleLatencyDot = document.getElementById('toggle-latency-dot');
    var elToggleWeapon = document.getElementById('toggle-weapon');
    var elBtnPointerLock = document.getElementById('btn-pointer-lock');
    var elBtnResetCam = document.getElementById('btn-reset-cam');
    var elBtnCollapse = document.getElementById('btn-collapse');
    var elControlPanel = document.getElementById('control-panel');
    var elBtnHudCollapse = document.getElementById('btn-hud-collapse');
    var elTelemetryHud = document.getElementById('telemetry-hud');
    var elCrosshair = document.getElementById('crosshair');
    var elHitCallout = document.getElementById('hit-callout');
    var elFpsBanner = document.getElementById('fps-banner');
    var elValHits = document.getElementById('val-hits');
    var elValAccuracy = document.getElementById('val-accuracy');
    var elBtnResetScore = document.getElementById('btn-reset-score');

    var elValFps = document.getElementById('val-fps');
    var elValFpsSub = document.getElementById('val-fps-sub');
    var elValWarpTime = document.getElementById('val-warp-time');
    var elValLatency = document.getElementById('val-latency');
    var elValLatencySub = document.getElementById('val-latency-sub');
    var elValInpaintStatus = document.getElementById('val-inpaint-status');
    var elValDisoccluded = document.getElementById('val-disoccluded');
    var elDisocclusionBar = document.getElementById('disocclusion-bar');
    var elDisocclusionCompare = document.getElementById('disocclusion-compare');
    var elValDisoccludedUnpred = document.getElementById('val-disoccluded-unpred');
    var elValDisoccludedPred = document.getElementById('val-disoccluded-pred');
    var elBaseDot = document.getElementById('base-capture-dot');
    var elPillCamera = document.getElementById('pill-camera-mode');
    var elPillRenderer = document.getElementById('pill-renderer');

    var viewButtons = document.querySelectorAll('.seg-btn[data-view]');
    var fgModeButtons = document.querySelectorAll('.seg-btn[data-fg-mode]');
    var predModelButtons = document.querySelectorAll('.seg-btn[data-pred-model]');
    var cloneModeButtons = document.querySelectorAll('.seg-btn[data-clone-mode]');
    var qualityButtons = document.querySelectorAll('.seg-btn[data-warp-quality]');
    var presetButtons = document.querySelectorAll('.preset-btn');

    // Lightweight procedural Web Audio synth for crisp shot & hitmarker feedback
    var audioCtx = null;
    function playShotAudio(hit, bullseye) {
      try {
        var AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        if (!audioCtx) audioCtx = new AudioCtor();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        var now = audioCtx.currentTime;
        // Crisp short laser pulse
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.075);

        if (hit) {
          // Satisfying hitmarker chime (higher bright double-ding for bullseye)
          var hitOsc = audioCtx.createOscillator();
          var hitGain = audioCtx.createGain();
          hitOsc.type = 'sine';
          var baseFreq = bullseye ? 1320 : 940;
          hitOsc.frequency.setValueAtTime(baseFreq, now + 0.01);
          if (bullseye) {
            hitOsc.frequency.setValueAtTime(1760, now + 0.055);
          }
          hitGain.gain.setValueAtTime(0.11, now + 0.01);
          hitGain.gain.exponentialRampToValueAtTime(0.001, now + (bullseye ? 0.16 : 0.11));
          hitOsc.connect(hitGain);
          hitGain.connect(audioCtx.destination);
          hitOsc.start(now + 0.01);
          hitOsc.stop(now + (bullseye ? 0.17 : 0.12));
        }
      } catch (err) {
        // Ignore audio errors in headless/muted environments
      }
    }

    var score = { shots: 0, hits: 0, bullseyes: 0 };
    var fireTimer = null;
    var hitmarkerTimer = null;

    function syncScoreUI() {
      elValHits.textContent = score.hits + ' / ' + score.shots;
      if (score.shots === 0) {
        elValAccuracy.textContent = '\u2014';
      } else {
        elValAccuracy.textContent = Math.round((score.hits / score.shots) * 100) + '%';
      }
    }

    function handleShoot() {
      var aimCam = pipeline.getAimCamera(config);
      var liveClock = pipeline.applyDisplayedTargetsForAim(config);
      var result = sceneBundle.fireShot(aimCam);
      if (config.movingTargets) sceneBundle.applyTargetsAtClock(liveClock);
      score.shots++;
      if (result.hit) {
        score.hits++;
        if (result.bullseye) score.bullseyes++;
      }
      syncScoreUI();
      playShotAudio(result.hit, result.bullseye);

      // Crosshair recoil pulse
      elCrosshair.classList.add('firing');
      if (fireTimer) clearTimeout(fireTimer);
      fireTimer = setTimeout(function () {
        elCrosshair.classList.remove('firing');
      }, 75);

      // Hitmarker flash + brief callout
      if (result.hit) {
        elCrosshair.classList.remove('hit-normal', 'hit-bullseye');
        elCrosshair.classList.add(result.bullseye ? 'hit-bullseye' : 'hit-normal');
        elHitCallout.textContent = result.bullseye ? 'BULLSEYE!' : 'HIT';
        elHitCallout.classList.toggle('bullseye', result.bullseye);
        elHitCallout.classList.remove('hidden');

        if (hitmarkerTimer) clearTimeout(hitmarkerTimer);
        hitmarkerTimer = setTimeout(function () {
          elCrosshair.classList.remove('hit-normal', 'hit-bullseye');
          elHitCallout.classList.add('hidden');
        }, 220);
      }
    }

    function updateCameraStatusPill(isAuto, isFps) {
      elPillCamera.classList.remove('manual', 'locked');
      elFpsBanner.classList.toggle('hidden', !isFps);
      if (isFps) {
        elPillCamera.textContent = 'FPS Mode Active';
        elPillCamera.classList.add('locked');
        elBtnPointerLock.textContent = 'Exit FPS (MMB)';
      } else if (isAuto) {
        elPillCamera.textContent = 'Auto-Sweep Active';
        elBtnPointerLock.textContent = 'FPS Mode (MMB)';
      } else {
        elPillCamera.textContent = 'Manual Camera';
        elPillCamera.classList.add('manual');
        elBtnPointerLock.textContent = 'FPS Mode (MMB)';
      }
    }

    var cameraController = FW.createCameraController(canvas, sceneBundle.bounds, {
      onAutoSweepChange: function (enabled) {
        elToggleAutoSweep.checked = enabled;
        updateCameraStatusPill(enabled, cameraController.state.fpsMode);
      },
      onFpsModeChange: function (active) {
        updateCameraStatusPill(cameraController.state.autoSweep, active);
      },
      onShoot: handleShoot,
      onToggleWarp: function () {
        config.frameWarp = !config.frameWarp;
        syncFrameWarpUI();
        syncPredictiveUI();
      },
      onToggleInpainting: function () {
        config.inpainting = !config.inpainting;
        syncInpaintingUI();
      },
      onToggleFrameGen: function () {
        config.frameGen = !config.frameGen;
        syncFrameWarpUI();
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      }
    });

    var pipeline = FW.createReprojectionPipeline(renderer, sceneBundle, cameraController);
    elPillRenderer.textContent = pipeline.capabilities.isWebGL2
      ? (pipeline.capabilities.canHalfFloat ? 'WebGL2 · FP16' : 'WebGL2 · RGBA8')
      : 'WebGL1';

    function handleResize() {
      pipeline.resize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener('resize', handleResize);
    handleResize();

    // --- UI Synchronization Helpers ---
    function syncViewModeUI() {
      for (var i = 0; i < viewButtons.length; i++) {
        var btn = viewButtons[i];
        btn.classList.toggle('active', btn.getAttribute('data-view') === config.viewMode);
      }
      var isSplit = config.viewMode === 'split';
      var isDepth = config.viewMode === 'depth';
      elSplitOverlay.classList.toggle('hidden', !isSplit);
      elSplitOverlay.setAttribute('aria-hidden', String(!isSplit));
      elSplitConfig.classList.toggle('hidden', !isSplit);

      // Hide toggles that are overridden by Split Wipe dropdowns or unused in Depth View
      elRowFrameWarp.classList.toggle('hidden', isSplit || isDepth);
      elRowPredictive.classList.toggle('hidden', isSplit);
      elRowInpainting.classList.toggle('hidden', isSplit || isDepth);
      // Avoid an empty divider section when in Basic mode + Split Wipe / Depth View
      elSectionInpaint.classList.toggle('hidden', !config.advancedOptions && (isSplit || isDepth));

      syncSplitBadges();
    }

    function syncAdvancedUI() {
      elCheckAdvanced.checked = config.advancedOptions;
      elControlPanel.classList.toggle('show-advanced', config.advancedOptions);
      var isSplit = config.viewMode === 'split';
      var isDepth = config.viewMode === 'depth';
      elSectionInpaint.classList.toggle('hidden', !config.advancedOptions && (isSplit || isDepth));
    }

    function syncSplitBadges() {
      elBadgeLeft.textContent = 'LEFT: ' + (MODE_BADGE_LABELS[config.splitLeft] || '');
      elBadgeRight.textContent = 'RIGHT: ' + (MODE_BADGE_LABELS[config.splitRight] || '');
      elSelectLeft.value = String(config.splitLeft);
      elSelectRight.value = String(config.splitRight);
      updateSplitLinePosition(config.splitPos);
    }

    function updateSplitLinePosition(normX) {
      config.splitPos = Math.max(0.02, Math.min(0.98, normX));
      var pct = (config.splitPos * 100).toFixed(2);
      elSplitLine.style.left = pct + '%';
      elSplitLine.setAttribute('aria-valuenow', String(Math.round(config.splitPos * 100)));
    }

    function formatMs(val) {
      var rounded = Math.round(val * 10) / 10;
      return (Math.abs(rounded - Math.round(rounded)) < 0.05)
        ? String(Math.round(rounded))
        : rounded.toFixed(1);
    }

    function syncPredictiveUI() {
      elTogglePredictive.checked = config.predictiveInput;
      elToggleOvershoot.checked = config.predictiveOvershootGuard;
      elTogglePredTargets.checked = config.predictiveTargets;
      var hRounded = Math.round(config.predictionHorizonMs * 10) / 10;
      elSliderHorizon.value = String(hRounded);
      elLabelHorizon.textContent = formatMs(hRounded) + ' ms';
      var modelTag = config.predictionModel === 'damped'
        ? '3-Pt Damped'
        : (config.predictionModel === 'acceleration' ? '2nd-Order' : '1st-Order');
      var isHalfJump = config.frameWarp && config.frameGen && config.frameGenMode !== 'interpolate';
      var effH = isHalfJump ? (hRounded * 0.5) : hRounded;
      elDescPredictive.textContent = config.predictiveInput
        ? 'ON · +' + formatMs(effH) + ' ms (' + modelTag + (isHalfJump ? ', ½-jump' : '') + ')'
        : 'OFF · Delayed base pose';
      elDescOvershoot.textContent = config.predictiveOvershootGuard
        ? 'ON · Discard overshot stop/reversal frames'
        : 'OFF · Always capture predicted frame';
      elDescPredTargets.textContent = config.predictiveTargets
        ? 'ON · Dead-reckon +' + formatMs(hRounded) + ' ms (' + modelTag + ')'
        : 'OFF · Delayed bot state in Base Render';
      for (var i = 0; i < predModelButtons.length; i++) {
        var btn = predModelButtons[i];
        btn.classList.toggle('active', btn.getAttribute('data-pred-model') === config.predictionModel);
      }
      elTogglePredFilter.checked = config.predictionFiltering;
      elDescPredFilter.textContent = config.predictionFiltering
        ? 'ON · EMA smoothing for prediction'
        : 'OFF · Raw unfiltered velocity/accel';
      for (var ir = 0; ir < inputRateButtons.length; ir++) {
        var rBtn = inputRateButtons[ir];
        rBtn.classList.toggle('active', rBtn.getAttribute('data-input-rate') === config.inputSampleMode);
      }
      var hzNow = Math.round(pipeline.telemetry.detectedDisplayHz || 60);
      if (elDescInputRate) {
        if (config.inputSampleMode === 'raw') {
          var rawPollHz = Math.min(250, hzNow * 4);
          elDescInputRate.textContent = cameraController.supportsRawPointer
            ? 'Raw mouse packets (pointerrawupdate) + ' + rawPollHz + ' Hz poll'
            : 'Coalesced mouse packets + ' + rawPollHz + ' Hz poll';
        } else if (config.inputSampleMode === '4') {
          elDescInputRate.textContent = Math.min(250, hzNow * 4) + ' Hz (4× poll, 250 Hz browser timer max)';
        } else if (config.inputSampleMode === '2') {
          elDescInputRate.textContent = Math.min(250, hzNow * 2) + ' Hz (2× Display Hz) sampling';
        } else {
          elDescInputRate.textContent = hzNow + ' Hz (1× Display Hz) sampling';
        }
      }
    }

    var highRateSampleTimer = null;
    var highRateIntervalMs = 0;

    function syncInputSamplingTimer() {
      var mode = config.inputSampleMode || '1';
      if (cameraController.setRawMouseInput) {
        cameraController.setRawMouseInput(mode === 'raw');
      }
      if (mode === '1') {
        if (highRateSampleTimer !== null) {
          clearInterval(highRateSampleTimer);
          highRateSampleTimer = null;
          highRateIntervalMs = 0;
        }
        return;
      }
      var hzNow = Math.max(20, Math.round(pipeline.telemetry.detectedDisplayHz || 60));
      var mult = (mode === '2') ? 2 : 4;
      var targetMs = Math.max(4, Math.round(1000 / (hzNow * mult)));
      if (highRateSampleTimer !== null && highRateIntervalMs === targetMs) return;
      if (highRateSampleTimer !== null) clearInterval(highRateSampleTimer);
      highRateIntervalMs = targetMs;
      highRateSampleTimer = setInterval(function () {
        if (!document.hidden) {
          cameraController.sampleHighRate(performance.now());
        }
      }, targetMs);
    }

    function syncFrameWarpUI() {
      elToggleFrameWarp.checked = config.frameWarp;
      if (!config.frameWarp) {
        elDescFrameWarp.textContent = 'OFF · Raw delayed Base Render (feel lag)';
        elDescFrameWarp.classList.add('warn');
      } else if (pipeline.telemetry.warpAutoDisengaged) {
        elDescFrameWarp.textContent = 'AUTO-OFF · Edge void > ' + config.edgeVoidTolerancePct + '%';
        elDescFrameWarp.classList.add('warn');
      } else {
        elDescFrameWarp.textContent = 'ON · Low-latency depth reprojection';
        elDescFrameWarp.classList.remove('warn');
      }
      elToggleAutoDisengage.checked = config.autoDisengageWarp;
      elDescAutoDisengage.textContent = config.autoDisengageWarp
        ? 'ON · Disengage if edge void > ' + config.edgeVoidTolerancePct + '%'
        : 'OFF · Ignore edge void tolerance';
      elSliderEdgeTolerance.value = String(config.edgeVoidTolerancePct);
      elLabelEdgeTolerance.textContent = config.edgeVoidTolerancePct + '%';

      elToggleFrameGen.checked = config.frameGen;
      elSliderFgMult.value = String(config.frameGenMult);
      elLabelFgMult.textContent = config.frameGenMult + '\u00d7';
      for (var fm = 0; fm < fgModeButtons.length; fm++) {
        var fmBtn = fgModeButtons[fm];
        fmBtn.classList.toggle('active', fmBtn.getAttribute('data-fg-mode') === config.frameGenMode);
      }
      if (!config.frameGen) {
        elDescFrameGen.textContent = 'OFF · 1× native frame cadence';
      } else {
        var hz = Math.round(pipeline.telemetry.detectedDisplayHz || 60);
        var realCap = config.matchDisplayHz ? hz : Math.min(config.baseFpsCap, hz);
        var fgTarget = Math.min(hz, realCap * config.frameGenMult);
        var modeTag = config.frameGenMode === 'interpolate' ? 'interp' : 'extrap';
        elDescFrameGen.textContent = (realCap * config.frameGenMult > hz)
          ? 'ON · ' + realCap + ' → ' + fgTarget + ' FG (' + config.frameGenMult + '× ' + modeTag + ', ' + hz + ' Hz cap)'
          : 'ON · ' + realCap + ' real → ' + fgTarget + ' FG (' + config.frameGenMult + '× ' + modeTag + ')';
      }
    }

    function syncMotionVecUI() {
      elToggleMotionVec.checked = config.motionVectors;
      elDescMotionVec.textContent = config.motionVectors
        ? 'ON · Target warp + temporal history'
        : 'OFF · Camera-only depth reprojection';
    }

    function syncTargetsUI() {
      elToggleTargets.checked = config.movingTargets;
      var pct = Math.round(config.targetScale * 100);
      elSliderTargetScale.value = String(pct);
      elLabelTargetScale.textContent = pct + '%';
      elSliderTargetSpeed.value = config.targetSpeed.toFixed(1);
      elLabelTargetSpeed.textContent = config.targetSpeed.toFixed(1) + '\u00d7';
      elCheckTargetSpin.checked = config.targetSpinZ;
      elCheckTarget3D.checked = config.targetMove3D;
      elCheckTargetRandom.checked = config.targetRandom;
      elToggleRotatingObj.checked = config.rotatingObjects;
      elDescRotatingObj.textContent = config.rotatingObjects
        ? 'ON · Sculptures rotate (motion vectors active)'
        : 'OFF · Static sculptures';
    }

    function syncCrosshairUI() {
      elToggleCrosshair.checked = config.crosshair;
      elCrosshair.classList.toggle('hidden', !config.crosshair);
      if (!config.crosshair) {
        elCrosshair.classList.remove('on-target');
      }
      if (elToggleLatencyDot) {
        elToggleLatencyDot.checked = config.latencyDot;
      }
    }

    function syncWeaponUI() {
      elToggleWeapon.checked = config.showWeapon;
    }

    function syncWarpQualityUI() {
      for (var i = 0; i < qualityButtons.length; i++) {
        var btn = qualityButtons[i];
        btn.classList.toggle('active', btn.getAttribute('data-warp-quality') === config.warpQuality);
      }
      elSliderOverscan.value = String(config.overscanPct);
      elLabelOverscan.textContent = config.overscanPct > 0
        ? '+' + config.overscanPct + '%'
        : '0% (Off)';
      if (elSliderFov && elLabelFov) {
        elSliderFov.value = String(config.fovDeg);
        elLabelFov.textContent = config.fovDeg + '\u00b0';
      }
    }

    function syncAntialiasUI() {
      elToggleAntialias.checked = config.antialias;
      elDescAntialias.textContent = config.antialias
        ? 'ON · FXAA 3.11 edge smoothing'
        : 'OFF · Raw aliased edges';
      elToggleSsr.checked = config.ssr;
      elDescSsr.textContent = config.ssr
        ? 'ON · Glossy floor raymarch (Base pass)'
        : 'OFF · Matte floor';
      if (elToggleDesync && elDescDesync) {
        elToggleDesync.checked = desyncRequested;
        if (desyncRequested) {
          elDescDesync.textContent = desyncActive
            ? 'ON · desynchronized active (reloads)'
            : 'ON · Requested (browser ignored hint)';
        } else {
          elDescDesync.textContent = 'OFF · Standard compositor (reloads)';
        }
      }
    }

    function syncInpaintingUI() {
      elToggleInpainting.checked = config.inpainting;
      var sharpPct = Math.round(config.inpaintSharpness * 100);
      elSliderSharpness.value = String(sharpPct);
      elLabelSharpness.textContent = sharpPct + '%';
      elToggleDither.checked = config.inpaintEdgeDither;
      elSliderDitherBand.value = String(config.inpaintDitherBandPx);
      elLabelDitherBand.textContent = config.inpaintDitherBandPx + ' px';
      if (config.inpaintCloneMode === 'lastframe') {
        elDescDither.textContent = config.inpaintEdgeDither
          ? 'ON · Outward void-edge stipple blend'
          : 'OFF · Hard last-frame void edge';
      } else {
        elDescDither.textContent = config.inpaintEdgeDither
          ? 'ON · Stippled seam blend (Reflex 2 style)'
          : 'OFF · Hard clone / diffusion boundary';
      }

      var modeDesc;
      if (config.inpaintCloneMode === 'lastframe') {
        modeDesc = sharpPct >= 80 ? 'Last Frame bg' : 'Last Frame ' + sharpPct + '% sharp';
      } else {
        var cloneTag = config.inpaintCloneMode === 'mirror' ? 'Mirror' : 'Translate';
        modeDesc = sharpPct >= 80
          ? cloneTag + ' clone'
          : (sharpPct <= 15 ? 'Smooth diffusion' : cloneTag + ' ' + sharpPct + '% sharp');
      }
      if (config.inpaintEdgeDither) modeDesc += ' + dither';
      elDescInpainting.textContent = config.inpainting
        ? 'ON · ' + modeDesc
        : 'OFF · Magenta checkerboard voids';

      for (var cm = 0; cm < cloneModeButtons.length; cm++) {
        var cBtn = cloneModeButtons[cm];
        cBtn.classList.toggle('active', cBtn.getAttribute('data-clone-mode') === config.inpaintCloneMode);
      }
    }

    var lastKnownDisplayHz = 60;

    function getTotalLatencyMs() {
      var hz = pipeline.telemetry.detectedDisplayHz || 60;
      var effFps = config.matchDisplayHz
        ? hz
        : Math.max(10, Math.min(config.baseFpsCap, hz));
      var targetFrameMs = 1000 / effFps;
      var actualFrameMs = pipeline.telemetry.frameIntervalMs || targetFrameMs;
      var effFrameMs = Math.max(targetFrameMs, actualFrameMs);
      return Math.min(300, Math.round((effFrameMs + config.engineLatencyMs) * 10) / 10);
    }

    function syncFpsSliderBounds(hz) {
      var maxHz = Math.max(20, Math.round(hz));
      elSliderFpsCap.max = String(maxHz);
      elTickFpsMid.textContent = Math.round((10 + maxHz) * 0.5) + ' FPS';
      elTickFpsMax.textContent = maxHz + ' Hz (Max)';
      if (config.matchDisplayHz || config.baseFpsCap > maxHz) {
        config.baseFpsCap = maxHz;
      }
      elSliderFpsCap.value = String(config.baseFpsCap);
      elCheckMatchHz.checked = config.matchDisplayHz;
      elLabelFpsCap.textContent = config.matchDisplayHz
        ? maxHz + ' Hz (Max)'
        : config.baseFpsCap + ' FPS';
    }

    var FPS_FLUCT_META = [
      null,
      { label: 'Normal',           desc: 'ON · Gentle ±10% organic fluctuation' },
      { label: 'Mild',             desc: 'ON · ±14% drift + rare micro-hitches' },
      { label: 'Uneven',           desc: 'ON · ±16% drift + occasional 50% dips' },
      { label: 'Rough',            desc: 'ON · ±18% drift + frequent 65-70% stutters' },
      { label: 'Stutter Struggle', desc: 'ON · ±20% drift + severe ~80% stutter dips' }
    ];

    function syncFpsFluctUI() {
      var lvl = Math.max(1, Math.min(5, Math.round(config.fpsFluctuationLevel || 1)));
      var meta = FPS_FLUCT_META[lvl];
      elToggleFpsFluct.checked = config.fpsFluctuation;
      elSliderFpsFluct.value = String(lvl);
      elLabelFpsFluct.textContent = meta.label;
      elDescFpsFluct.textContent = config.fpsFluctuation
        ? meta.desc
        : 'OFF · Flat locked base frame pacing';
    }

    function syncLatencyUI() {
      elSliderLatency.value = String(config.engineLatencyMs);
      elLabelLatency.textContent = config.engineLatencyMs + ' ms';
      syncFpsSliderBounds(pipeline.telemetry.detectedDisplayHz || 60);
      syncFpsFluctUI();
      syncFrameWarpUI();
      if (config.matchLatency) {
        config.predictionHorizonMs = getTotalLatencyMs();
        syncPredictiveUI();
      }
    }

    elCheckAdvanced.addEventListener('change', function () {
      config.advancedOptions = this.checked;
      syncAdvancedUI();
    });

    // --- Event Listeners ---
    for (var v = 0; v < viewButtons.length; v++) {
      viewButtons[v].addEventListener('click', function () {
        config.viewMode = this.getAttribute('data-view');
        syncViewModeUI();
      });
    }

    elSelectLeft.addEventListener('change', function () {
      config.splitLeft = parseInt(this.value, 10);
      syncSplitBadges();
    });

    elSelectRight.addEventListener('change', function () {
      config.splitRight = parseInt(this.value, 10);
      syncSplitBadges();
    });

    for (var p = 0; p < presetButtons.length; p++) {
      presetButtons[p].addEventListener('click', function () {
        config.splitLeft = parseInt(this.getAttribute('data-left'), 10);
        config.splitRight = parseInt(this.getAttribute('data-right'), 10);
        config.viewMode = 'split';
        syncViewModeUI();
      });
    }

    function applyResetPreset(preset) {
      // Never touches Frame Warp / Frame Gen toggles, FG Multiplier, Base Render FPS,
      // Engine Pipeline Latency, or anything from Base Overscan downwards
      config.motionVectors = preset.motionVectors;
      config.autoDisengageWarp = preset.autoDisengageWarp;
      config.edgeVoidTolerancePct = preset.edgeVoidTolerancePct;
      config.predictiveInput = preset.predictiveInput;
      config.predictiveOvershootGuard = preset.predictiveOvershootGuard;
      config.predictiveTargets = preset.predictiveTargets;
      config.matchLatency = preset.matchLatency;
      config.predictionModel = preset.predictionModel;
      config.predictionFiltering = preset.predictionFiltering;
      config.inputSampleMode = preset.inputSampleMode || '1';
      config.inpainting = preset.inpainting;
      config.inpaintSharpness = preset.inpaintSharpness;
      config.inpaintEdgeDither = preset.inpaintEdgeDither;
      config.inpaintDitherBandPx = preset.inpaintDitherBandPx;
      config.inpaintCloneMode = preset.inpaintCloneMode;

      cameraController.setPredictionFiltering(config.predictionFiltering);
      syncInputSamplingTimer();
      syncMotionVecUI();
      syncLatencyUI();
      syncFrameWarpUI();
      syncPredictiveUI();
      syncInpaintingUI();
      pipeline.forceBaseCapture();
      if (!desyncRequested) {
        try {
          if (window.localStorage) {
            window.localStorage.setItem('frameWarp_desyncCanvas', '1');
          }
        } catch (e) {}
        window.location.reload();
      }
    }

    elBtnResetWarp.addEventListener('click', function () {
      applyResetPreset({
        motionVectors: false,
        autoDisengageWarp: false,
        edgeVoidTolerancePct: 25,
        predictiveInput: false,
        predictiveOvershootGuard: true,
        predictiveTargets: false,
        matchLatency: true,
        predictionModel: 'velocity',
        predictionFiltering: true,
        inputSampleMode: '1',
        inpainting: false,
        inpaintSharpness: 1.0,
        inpaintEdgeDither: true,
        inpaintDitherBandPx: 28,
        inpaintCloneMode: 'lastframe'
      });
    });

    elBtnResetFg.addEventListener('click', function () {
      applyResetPreset({
        motionVectors: true,
        autoDisengageWarp: false,
        edgeVoidTolerancePct: 25,
        predictiveInput: true,
        predictiveOvershootGuard: true,
        predictiveTargets: true,
        matchLatency: true,
        predictionModel: 'velocity',
        predictionFiltering: true,
        inputSampleMode: '1',
        inpainting: true,
        inpaintSharpness: 0.20,
        inpaintEdgeDither: true,
        inpaintDitherBandPx: 16,
        inpaintCloneMode: 'translate'
      });
    });

    elToggleFrameWarp.addEventListener('change', function () {
      config.frameWarp = this.checked;
      syncFrameWarpUI();
      syncPredictiveUI();
    });

    elToggleFrameGen.addEventListener('change', function () {
      config.frameGen = this.checked;
      syncFrameWarpUI();
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    elSliderFgMult.addEventListener('input', function () {
      config.frameGenMult = parseInt(this.value, 10);
      if (!config.frameGen) {
        config.frameGen = true;
      }
      syncFrameWarpUI();
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    for (var fmb = 0; fmb < fgModeButtons.length; fmb++) {
      fgModeButtons[fmb].addEventListener('click', function () {
        config.frameGenMode = this.getAttribute('data-fg-mode');
        if (!config.frameGen) {
          config.frameGen = true;
        }
        syncFrameWarpUI();
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      });
    }

    elToggleAutoDisengage.addEventListener('change', function () {
      config.autoDisengageWarp = this.checked;
      syncFrameWarpUI();
    });

    elSliderEdgeTolerance.addEventListener('input', function () {
      config.edgeVoidTolerancePct = parseInt(this.value, 10);
      syncFrameWarpUI();
    });

    elToggleMotionVec.addEventListener('change', function () {
      config.motionVectors = this.checked;
      syncMotionVecUI();
      pipeline.forceBaseCapture();
    });

    elSliderFpsCap.addEventListener('input', function () {
      var val = parseInt(this.value, 10);
      var maxHz = Math.max(20, Math.round(pipeline.telemetry.detectedDisplayHz || 60));
      config.baseFpsCap = val;
      config.matchDisplayHz = (val >= maxHz);
      syncLatencyUI();
      pipeline.forceBaseCapture();
    });

    elCheckMatchHz.addEventListener('change', function () {
      config.matchDisplayHz = this.checked;
      if (config.matchDisplayHz) {
        config.baseFpsCap = Math.max(20, Math.round(pipeline.telemetry.detectedDisplayHz || 60));
      }
      syncLatencyUI();
      pipeline.forceBaseCapture();
    });

    elSliderLatency.addEventListener('input', function () {
      config.engineLatencyMs = parseInt(this.value, 10);
      syncLatencyUI();
      pipeline.forceBaseCapture();
    });

    elToggleFpsFluct.addEventListener('change', function () {
      config.fpsFluctuation = this.checked;
      syncFpsFluctUI();
    });

    elSliderFpsFluct.addEventListener('input', function () {
      config.fpsFluctuationLevel = parseInt(this.value, 10);
      if (!config.fpsFluctuation) {
        config.fpsFluctuation = true;
      }
      syncFpsFluctUI();
    });

    elTogglePredictive.addEventListener('change', function () {
      config.predictiveInput = this.checked;
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    elToggleOvershoot.addEventListener('change', function () {
      config.predictiveOvershootGuard = this.checked;
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    elTogglePredTargets.addEventListener('change', function () {
      config.predictiveTargets = this.checked;
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    elSliderHorizon.addEventListener('input', function () {
      config.predictionHorizonMs = Math.round(parseFloat(this.value) * 10) / 10;
      if (config.matchLatency && Math.abs(config.predictionHorizonMs - getTotalLatencyMs()) > 0.15) {
        config.matchLatency = false;
        elCheckMatch.checked = false;
      }
      syncPredictiveUI();
      pipeline.forceBaseCapture();
    });

    elCheckMatch.addEventListener('change', function () {
      config.matchLatency = this.checked;
      if (config.matchLatency) {
        config.predictionHorizonMs = getTotalLatencyMs();
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      }
    });

    for (var pm = 0; pm < predModelButtons.length; pm++) {
      predModelButtons[pm].addEventListener('click', function () {
        config.predictionModel = this.getAttribute('data-pred-model');
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      });
    }

    elTogglePredFilter.addEventListener('change', function () {
      config.predictionFiltering = this.checked;
      cameraController.setPredictionFiltering(config.predictionFiltering);
      syncPredictiveUI();
    });

    for (var irb = 0; irb < inputRateButtons.length; irb++) {
      inputRateButtons[irb].addEventListener('click', function () {
        config.inputSampleMode = this.getAttribute('data-input-rate') || '1';
        syncInputSamplingTimer();
        syncPredictiveUI();
      });
    }

    elToggleInpainting.addEventListener('change', function () {
      config.inpainting = this.checked;
      syncInpaintingUI();
    });

    elSliderSharpness.addEventListener('input', function () {
      config.inpaintSharpness = parseInt(this.value, 10) / 100.0;
      if (config.viewMode === 'full' && !config.inpainting) {
        config.inpainting = true;
      }
      syncInpaintingUI();
    });

    elToggleDither.addEventListener('change', function () {
      config.inpaintEdgeDither = this.checked;
      if (config.viewMode === 'full' && !config.inpainting) {
        config.inpainting = true;
      }
      syncInpaintingUI();
    });

    elSliderDitherBand.addEventListener('input', function () {
      config.inpaintDitherBandPx = parseInt(this.value, 10);
      if (!config.inpaintEdgeDither) {
        config.inpaintEdgeDither = true;
      }
      if (config.viewMode === 'full' && !config.inpainting) {
        config.inpainting = true;
      }
      syncInpaintingUI();
    });

    for (var cmb = 0; cmb < cloneModeButtons.length; cmb++) {
      cloneModeButtons[cmb].addEventListener('click', function () {
        config.inpaintCloneMode = this.getAttribute('data-clone-mode');
        if (config.viewMode === 'full' && !config.inpainting) {
          config.inpainting = true;
        }
        syncInpaintingUI();
      });
    }

    elSliderOverscan.addEventListener('input', function () {
      config.overscanPct = parseInt(this.value, 10);
      pipeline.setOverscan(config.overscanPct);
      syncWarpQualityUI();
    });

    if (elSliderFov) {
      elSliderFov.addEventListener('input', function () {
        config.fovDeg = parseInt(this.value, 10);
        pipeline.setFov(config.fovDeg);
        syncWarpQualityUI();
      });
    }

    for (var qb = 0; qb < qualityButtons.length; qb++) {
      qualityButtons[qb].addEventListener('click', function () {
        config.warpQuality = this.getAttribute('data-warp-quality');
        pipeline.setWarpQuality(config.warpQuality);
        syncWarpQualityUI();
      });
    }

    elToggleAntialias.addEventListener('change', function () {
      config.antialias = this.checked;
      syncAntialiasUI();
    });

    elToggleSsr.addEventListener('change', function () {
      config.ssr = this.checked;
      syncAntialiasUI();
      pipeline.forceBaseCapture();
    });

    if (elToggleDesync) {
      elToggleDesync.addEventListener('change', function () {
        try {
          if (window.localStorage) {
            window.localStorage.setItem('frameWarp_desyncCanvas', this.checked ? '1' : '0');
          }
        } catch (e) {}
        window.location.reload();
      });
    }

    function syncAutoSweepUI() {
      for (var sm = 0; sm < sweepModeButtons.length; sm++) {
        var btn = sweepModeButtons[sm];
        btn.classList.toggle('active', btn.getAttribute('data-sweep-mode') === config.sweepMode);
      }
      if (elSliderSweepSpeed && elLabelSweepSpeed) {
        elSliderSweepSpeed.value = String(config.sweepSpeed);
        elLabelSweepSpeed.textContent = config.sweepSpeed.toFixed(2).replace(/0$/, '') + '\u00d7';
      }
      if (elDescAutoSweep) {
        elDescAutoSweep.textContent = config.sweepMode === 'circle'
          ? 'Constant-speed 360\u00b0 room orbit'
          : 'Figure-8 parallax pan & orbit';
      }
    }

    elToggleAutoSweep.addEventListener('change', function () {
      cameraController.setAutoSweep(this.checked);
      updateCameraStatusPill(this.checked, cameraController.state.fpsMode);
    });

    for (var smb = 0; smb < sweepModeButtons.length; smb++) {
      sweepModeButtons[smb].addEventListener('click', function () {
        config.sweepMode = this.getAttribute('data-sweep-mode');
        cameraController.setSweepMode(config.sweepMode);
        if (!cameraController.state.autoSweep) {
          cameraController.setAutoSweep(true);
          elToggleAutoSweep.checked = true;
          updateCameraStatusPill(true, cameraController.state.fpsMode);
        }
        syncAutoSweepUI();
      });
    }

    if (elSliderSweepSpeed) {
      elSliderSweepSpeed.addEventListener('input', function () {
        config.sweepSpeed = parseFloat(this.value) || 1.0;
        cameraController.setSweepSpeed(config.sweepSpeed);
        if (!cameraController.state.autoSweep) {
          cameraController.setAutoSweep(true);
          elToggleAutoSweep.checked = true;
          updateCameraStatusPill(true, cameraController.state.fpsMode);
        }
        syncAutoSweepUI();
      });
    }

    elToggleTargets.addEventListener('change', function () {
      config.movingTargets = this.checked;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elSliderTargetScale.addEventListener('input', function () {
      config.targetScale = parseInt(this.value, 10) / 100.0;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elSliderTargetSpeed.addEventListener('input', function () {
      config.targetSpeed = Math.round(parseFloat(this.value) * 10) / 10;
      syncTargetsUI();
    });

    elCheckTargetSpin.addEventListener('change', function () {
      config.targetSpinZ = this.checked;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elCheckTarget3D.addEventListener('change', function () {
      config.targetMove3D = this.checked;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elCheckTargetRandom.addEventListener('change', function () {
      config.targetRandom = this.checked;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elToggleRotatingObj.addEventListener('change', function () {
      config.rotatingObjects = this.checked;
      syncTargetsUI();
      pipeline.forceBaseCapture();
    });

    elToggleCrosshair.addEventListener('change', function () {
      config.crosshair = this.checked;
      syncCrosshairUI();
    });

    if (elToggleLatencyDot) {
      elToggleLatencyDot.addEventListener('change', function () {
        config.latencyDot = this.checked;
        syncCrosshairUI();
      });
    }

    elToggleWeapon.addEventListener('change', function () {
      config.showWeapon = this.checked;
      syncWeaponUI();
      pipeline.forceBaseCapture();
    });

    elBtnPointerLock.addEventListener('click', function () {
      cameraController.toggleFpsMode();
    });

    elBtnResetScore.addEventListener('click', function () {
      score.shots = 0;
      score.hits = 0;
      score.bullseyes = 0;
      syncScoreUI();
    });

    elBtnResetCam.addEventListener('click', function () {
      cameraController.resetCamera();
      pipeline.forceBaseCapture();
    });

    var GEAR_ICON_SVG =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="3"></circle>' +
      '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
      '</svg>';

    elBtnCollapse.addEventListener('click', function () {
      var collapsed = elControlPanel.classList.toggle('collapsed');
      elBtnCollapse.innerHTML = collapsed ? GEAR_ICON_SVG : '&minus;';
    });

    elBtnHudCollapse.addEventListener('click', function () {
      var minimized = elTelemetryHud.classList.toggle('minimized');
      elBtnHudCollapse.innerHTML = minimized ? '+' : '&minus;';
    });

    // --- Draggable Split-Screen Wiper ---
    var draggingWiper = false;

    elSplitLine.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      draggingWiper = true;
      elSplitLine.classList.add('dragging');
      if (elSplitLine.setPointerCapture) {
        elSplitLine.setPointerCapture(e.pointerId);
      }
      updateSplitLinePosition(e.clientX / Math.max(1, window.innerWidth));
    });

    elSplitLine.addEventListener('pointermove', function (e) {
      if (!draggingWiper) return;
      e.stopPropagation();
      updateSplitLinePosition(e.clientX / Math.max(1, window.innerWidth));
    });

    function stopWiperDrag(e) {
      if (!draggingWiper) return;
      draggingWiper = false;
      elSplitLine.classList.remove('dragging');
      if (e && elSplitLine.releasePointerCapture && elSplitLine.hasPointerCapture && elSplitLine.hasPointerCapture(e.pointerId)) {
        elSplitLine.releasePointerCapture(e.pointerId);
      }
    }

    elSplitLine.addEventListener('pointerup', stopWiperDrag);
    elSplitLine.addEventListener('pointercancel', stopWiperDrag);

    elSplitLine.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSplitLinePosition(config.splitPos - 0.03);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSplitLinePosition(config.splitPos + 0.03);
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      var inputType = e.target && e.target.type;
      if (tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (tag === 'INPUT' && inputType !== 'checkbox' && inputType !== 'range' && inputType !== 'button') return;

      if (e.code === 'Digit1') {
        config.viewMode = 'full';
        syncViewModeUI();
      } else if (e.code === 'Digit2') {
        config.viewMode = 'split';
        syncViewModeUI();
      } else if (e.code === 'Digit3') {
        config.viewMode = 'depth';
        syncViewModeUI();
      } else if (e.code === 'KeyF') {
        config.frameWarp = !config.frameWarp;
        syncFrameWarpUI();
      } else if (e.code === 'KeyP') {
        config.predictiveInput = !config.predictiveInput;
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      } else if (e.code === 'KeyV') {
        config.predictionModel =
          config.predictionModel === 'velocity'
            ? 'acceleration'
            : (config.predictionModel === 'acceleration' ? 'damped' : 'velocity');
        syncPredictiveUI();
        pipeline.forceBaseCapture();
      } else if (e.code === 'KeyI') {
        config.inpainting = !config.inpainting;
        syncInpaintingUI();
      } else if (e.code === 'KeyM') {
        config.movingTargets = !config.movingTargets;
        syncTargetsUI();
        pipeline.forceBaseCapture();
      } else if (e.code === 'KeyX') {
        config.crosshair = !config.crosshair;
        syncCrosshairUI();
      } else if (e.code === 'KeyG') {
        config.showWeapon = !config.showWeapon;
        syncWeaponUI();
        pipeline.forceBaseCapture();
      } else if (e.code === 'KeyT') {
        var nextSweep = !cameraController.state.autoSweep;
        cameraController.setAutoSweep(nextSweep);
        elToggleAutoSweep.checked = nextSweep;
        updateCameraStatusPill(nextSweep, cameraController.state.fpsMode);
      } else if (e.code === 'KeyL') {
        cameraController.toggleFpsMode();
      } else if (e.code === 'KeyR') {
        cameraController.resetCamera();
        pipeline.forceBaseCapture();
      }
    });

    // Initialize UI state
    syncFrameWarpUI();
    syncMotionVecUI();
    syncLatencyUI();
    syncPredictiveUI();
    syncInpaintingUI();
    syncWarpQualityUI();
    syncAntialiasUI();
    syncAutoSweepUI();
    syncTargetsUI();
    syncCrosshairUI();
    syncWeaponUI();
    syncViewModeUI();
    syncAdvancedUI();
    syncScoreUI();
    updateCameraStatusPill(true, false);

    // --- Main Display Render Loop (60+ FPS) ---
    var prevTimeMs = performance.now();
    var lastHudUpdateMs = 0;

    function updateTelemetryHUD(nowMs) {
      if (nowMs - lastHudUpdateMs < 90) return;
      lastHudUpdateMs = nowMs;

      var t = pipeline.telemetry;

      // Pulse Base Render indicator dot via compositor-only transform/opacity (no 60Hz box-shadow repaint)
      var pulseScale = 1.0 + t.baseCapturePulse * 0.35;
      elBaseDot.style.transform = 'scale(' + pulseScale.toFixed(2) + ')';
      elBaseDot.style.opacity = (0.65 + t.baseCapturePulse * 0.35).toFixed(2);

      // Keep Base Render FPS slider max & synced Prediction Horizon updated as Display Hz stabilizes
      if (t.detectedDisplayHz && t.detectedDisplayHz !== lastKnownDisplayHz) {
        lastKnownDisplayHz = t.detectedDisplayHz;
        syncLatencyUI();
        syncInputSamplingTimer();
        syncPredictiveUI();
      } else if (config.matchLatency) {
        var liveTotal = Math.min(300, Math.round(t.simulatedLatencyMs * 10) / 10);
        if (Math.abs(config.predictionHorizonMs - liveTotal) >= 0.2) {
          config.predictionHorizonMs = liveTotal;
          syncPredictiveUI();
        }
      }

      if (config.frameGen) {
        elValFps.textContent = (t.fgFps || t.displayFps).toFixed(1) + ' FG';
        elValFpsSub.textContent = (t.baseFps || 0).toFixed(1) + ' real (' + config.frameGenMult + '\u00d7)';
        elValFpsSub.classList.remove('hidden');
      } else {
        // Without Frame Gen, presented FPS matches actual Base Render FPS (not Display Hz!)
        elValFps.textContent = (t.baseFps || t.displayFps).toFixed(1);
        elValFpsSub.classList.add('hidden');
      }
      if (config.viewMode === 'full' && (!config.frameWarp || t.warpAutoDisengaged) && !config.frameGen) {
        elValWarpTime.textContent = t.warpAutoDisengaged ? 'AUTO-OFF' : 'OFF';
      } else {
        var wt = t.warpProcessMs || 0;
        var wtText = wt < 10 ? wt.toFixed(2) : wt.toFixed(1);
        elValWarpTime.textContent = wtText + ' ms (' + (t.warpTimerSource || 'CPU') + ')';
      }
      if (config.autoDisengageWarp && config.frameWarp && config.viewMode === 'full') {
        syncFrameWarpUI();
      }
      var baseLatStr = formatMs(t.simulatedLatencyMs);
      var warpMs = t.warpProcessMs || 0;
      if (config.viewMode !== 'full') {
        elValLatency.textContent = baseLatStr + ' ms';
        elValLatencySub.classList.add('hidden');
      } else if (t.interpHoldMode === 'classic') {
        elValLatency.textContent = formatMs(t.simulatedLatencyMs + t.interpHoldbackMs + warpMs) + ' ms';
        elValLatencySub.textContent = baseLatStr + ' + ' + formatMs(t.interpHoldbackMs) + ' hold';
        elValLatencySub.classList.remove('hidden');
      } else if (t.interpHoldMode === 'postwarp') {
        elValLatency.textContent = formatMs(t.interpHoldbackMs + warpMs) + ' ms';
        elValLatencySub.textContent = 'FG hold (base ' + baseLatStr + ')';
        elValLatencySub.classList.remove('hidden');
      } else if (t.interpHoldMode === 'predictive') {
        elValLatency.textContent = (warpMs < 10 ? warpMs.toFixed(2) : warpMs.toFixed(1)) + ' ms';
        elValLatencySub.textContent = 'pred (base ' + baseLatStr + ')';
        elValLatencySub.classList.remove('hidden');
      } else if (config.frameGen && config.frameGenMode !== 'interpolate') {
        if (config.frameWarp && !t.warpAutoDisengaged) {
          elValLatency.textContent = (warpMs < 10 ? warpMs.toFixed(2) : warpMs.toFixed(1)) + ' ms';
          elValLatencySub.textContent = 'extrap (base ' + baseLatStr + ')';
        } else {
          elValLatency.textContent = formatMs(t.simulatedLatencyMs + warpMs) + ' ms';
          elValLatencySub.textContent = 'extrap (no warp)';
        }
        elValLatencySub.classList.remove('hidden');
      } else if (config.frameWarp && !t.warpAutoDisengaged) {
        elValLatency.textContent = (warpMs < 10 ? warpMs.toFixed(2) : warpMs.toFixed(1)) + ' ms';
        elValLatencySub.textContent = 'warped (base ' + baseLatStr + ')';
        elValLatencySub.classList.remove('hidden');
      } else {
        elValLatency.textContent = baseLatStr + ' ms';
        elValLatencySub.classList.add('hidden');
      }

      var leftInpaint =
        config.splitLeft === MODES.INPAINTED || config.splitLeft === MODES.PRED_INPAINTED;
      var rightInpaint =
        config.splitRight === MODES.INPAINTED || config.splitRight === MODES.PRED_INPAINTED;

      var fillLabel = config.inpaintCloneMode === 'lastframe'
        ? 'Last Frame'
        : (config.inpaintCloneMode === 'mirror' ? 'Mirror' : 'Translate');

      if (config.viewMode === 'split') {
        elValInpaintStatus.textContent = (leftInpaint ? 'ON' : 'OFF') + ' | ' + (rightInpaint ? 'ON' : 'OFF');
        elValInpaintStatus.classList.toggle('emerald', leftInpaint || rightInpaint);
      } else if (config.viewMode === 'full' && config.frameWarp && config.inpainting) {
        elValInpaintStatus.textContent = fillLabel + ' (ON)';
        elValInpaintStatus.classList.add('emerald');
      } else {
        elValInpaintStatus.textContent = 'OFF';
        elValInpaintStatus.classList.remove('emerald');
      }

      var pct = t.activeDisoccludedPct;
      if (config.viewMode === 'full' && !config.frameWarp) {
        elValDisoccluded.textContent = 'Warp OFF';
        elDisocclusionBar.style.width = '0%';
      } else {
        elValDisoccluded.textContent = pct.toFixed(1) + '%';
        // Scale bar visually so 20% screen void fills 100% of the meter
        var barPct = Math.min(100, (pct / 20.0) * 100.0);
        elDisocclusionBar.style.width = barPct.toFixed(1) + '%';
      }

      // Show side-by-side Unpred vs Pred void % whenever Split-Screen compares both branches
      var splitComparingPred =
        config.viewMode === 'split' &&
        ((config.splitLeft <= 1 && (config.splitRight === 2 || config.splitRight === 3)) ||
         (config.splitRight <= 1 && (config.splitLeft === 2 || config.splitLeft === 3)));

      elDisocclusionCompare.classList.toggle('hidden', !splitComparingPred);
      if (splitComparingPred) {
        elValDisoccludedUnpred.textContent = t.disoccludedUnpredPct.toFixed(1) + '%';
        elValDisoccludedPred.textContent = t.disoccludedPredPct.toFixed(1) + '%';
      }
    }

    function animate(nowMs) {
      requestAnimationFrame(animate);
      if (contextLost) return;
      var dt = Math.min(0.05, Math.max(0.0001, (nowMs - prevTimeMs) * 0.001));
      prevTimeMs = nowMs;

      cameraController.update(dt, nowMs);
      sceneBundle.updateScene(dt, config.movingTargets, {
        targetScale: config.targetScale,
        targetSpeed: config.targetSpeed,
        targetSpinZ: config.targetSpinZ,
        targetMove3D: config.targetMove3D,
        targetRandom: config.targetRandom,
        rotatingObjects: config.rotatingObjects
      });
      pipeline.render(nowMs, config);
      if (config.crosshair && config.movingTargets) {
        var aimCam = pipeline.getAimCamera(config);
        var liveClock = pipeline.applyDisplayedTargetsForAim(config);
        var onTarget = sceneBundle.checkCrosshairOnTarget(aimCam);
        sceneBundle.applyTargetsAtClock(liveClock);
        elCrosshair.classList.toggle('on-target', onTarget);
      } else {
        elCrosshair.classList.remove('on-target');
      }
      updateTelemetryHUD(nowMs);
    }

    requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
