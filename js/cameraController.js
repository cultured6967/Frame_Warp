(function () {
  'use strict';

  window.FrameWarp = window.FrameWarp || {};

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function createCameraController(domElement, bounds, callbacks) {
    callbacks = callbacks || {};

    var state = {
      pos: new THREE.Vector3(0, 2.15, 7.6),
      yaw: 0,
      pitch: -0.04,

      prevPos: new THREE.Vector3(0, 2.15, 7.6),
      prevYaw: 0,
      prevPitch: -0.04,

      linVel: new THREE.Vector3(0, 0, 0),
      angVelYaw: 0,
      angVelPitch: 0,

      instLinVel: new THREE.Vector3(0, 0, 0),
      instAngVelYaw: 0,
      instAngVelPitch: 0,

      linAccel: new THREE.Vector3(0, 0, 0),
      angAccelYaw: 0,
      angAccelPitch: 0,

      autoSweep: true,
      sweepMode: 'sweep', // 'sweep' (Figure-8) | 'circle' (Constant-speed room orbit)
      sweepTime: 0.45,
      sweepSpeed: 1.0,
      predictionFiltering: true,

      fpsMode: false,
      isPointerLocked: false,
      isDragging: false,
      hasLastMouse: false,
      lastMouseX: 0,
      lastMouseY: 0,

      keys: Object.create(null),
      history: []
    };

    var moveVelocity = new THREE.Vector3();
    var forwardVec = new THREE.Vector3();
    var rightVec = new THREE.Vector3();
    var moveDir = new THREE.Vector3();
    var instLinVel = new THREE.Vector3();
    var prevLinVel = new THREE.Vector3();
    var instLinAccel = new THREE.Vector3();

    var MOUSE_SENSITIVITY_LOCK = 0.0022;
    var MOUSE_SENSITIVITY_DRAG = 0.0038;
    var MAX_HISTORY_MS = 650;

    function disableAutoSweepFromUser() {
      if (state.autoSweep) {
        state.autoSweep = false;
        if (callbacks.onAutoSweepChange) {
          callbacks.onAutoSweepChange(false);
        }
      }
    }

    function applyDragDelta(dx, dy, sensitivity) {
      // Clamp sudden pointer-lock spike jumps
      dx = clamp(dx, -220, 220);
      dy = clamp(dy, -220, 220);
      state.yaw -= dx * sensitivity;
      state.pitch = clamp(state.pitch - dy * sensitivity, -1.35, 1.35);
    }

    function enterFpsMode() {
      if (state.fpsMode) return;
      state.fpsMode = true;
      state.isDragging = false;
      state.hasLastMouse = false;
      domElement.classList.remove('dragging');
      domElement.classList.add('fps-mode');
      disableAutoSweepFromUser();
      requestPointerLock();
      if (callbacks.onFpsModeChange) {
        callbacks.onFpsModeChange(true, state.isPointerLocked);
      }
    }

    function exitFpsMode() {
      if (!state.fpsMode && !state.isPointerLocked) return;
      state.fpsMode = false;
      state.hasLastMouse = false;
      domElement.classList.remove('fps-mode');
      exitPointerLock();
      if (callbacks.onFpsModeChange) {
        callbacks.onFpsModeChange(false, false);
      }
    }

    function toggleFpsMode() {
      if (state.fpsMode || state.isPointerLocked) {
        exitFpsMode();
      } else {
        enterFpsMode();
      }
    }

    function onWindowMouseDown(e) {
      // Middle mouse button toggles FPS mode anywhere (prevent browser auto-scroll)
      if (e.button === 1) {
        e.preventDefault();
        toggleFpsMode();
        return;
      }

      // While pointer-locked in FPS mode, left-click fires a shot
      if (e.button === 0 && state.isPointerLocked) {
        e.preventDefault();
        if (callbacks.onShoot) {
          callbacks.onShoot();
        }
      }
    }

    function onAuxClick(e) {
      if (e.button === 1) {
        e.preventDefault();
      }
    }

    function onCanvasMouseDown(e) {
      if (e.button !== 0) return;
      if (state.isPointerLocked) return; // Handled in onWindowMouseDown
      if (state.fpsMode) {
        // Fallback FPS mode when pointer lock is unavailable
        e.preventDefault();
        if (callbacks.onShoot) {
          callbacks.onShoot();
        }
        return;
      }
      state.isDragging = true;
      state.lastMouseX = e.clientX;
      state.lastMouseY = e.clientY;
      domElement.classList.add('dragging');
      disableAutoSweepFromUser();
    }

    function onMouseMove(e) {
      if (state.isPointerLocked) {
        disableAutoSweepFromUser();
        applyDragDelta(e.movementX || 0, e.movementY || 0, MOUSE_SENSITIVITY_LOCK);
        return;
      }
      if (state.fpsMode) {
        // Seamless free-look fallback if pointer lock was not granted
        disableAutoSweepFromUser();
        if (!state.hasLastMouse) {
          state.lastMouseX = e.clientX;
          state.lastMouseY = e.clientY;
          state.hasLastMouse = true;
          return;
        }
        var fdx = e.clientX - state.lastMouseX;
        var fdy = e.clientY - state.lastMouseY;
        state.lastMouseX = e.clientX;
        state.lastMouseY = e.clientY;
        applyDragDelta(fdx, fdy, MOUSE_SENSITIVITY_LOCK * 1.25);
        return;
      }
      if (!state.isDragging) return;
      var dx = e.clientX - state.lastMouseX;
      var dy = e.clientY - state.lastMouseY;
      state.lastMouseX = e.clientX;
      state.lastMouseY = e.clientY;
      applyDragDelta(dx, dy, MOUSE_SENSITIVITY_DRAG);
    }

    function onMouseUp() {
      if (state.isDragging) {
        state.isDragging = false;
        domElement.classList.remove('dragging');
      }
    }

    // Touch drag fallback for touchpads / touchscreens
    var touchId = null;
    function onTouchStart(e) {
      if (e.touches.length !== 1) return;
      var t = e.touches[0];
      touchId = t.identifier;
      state.isDragging = true;
      state.lastMouseX = t.clientX;
      state.lastMouseY = t.clientY;
      disableAutoSweepFromUser();
    }

    function onTouchMove(e) {
      if (!state.isDragging || touchId === null) return;
      for (var i = 0; i < e.touches.length; i++) {
        var t = e.touches[i];
        if (t.identifier === touchId) {
          var dx = t.clientX - state.lastMouseX;
          var dy = t.clientY - state.lastMouseY;
          state.lastMouseX = t.clientX;
          state.lastMouseY = t.clientY;
          applyDragDelta(dx, dy, MOUSE_SENSITIVITY_DRAG);
          break;
        }
      }
    }

    function onTouchEnd() {
      state.isDragging = false;
      touchId = null;
    }

    function onPointerLockChange() {
      var wasLocked = state.isPointerLocked;
      state.isPointerLocked = document.pointerLockElement === domElement;
      if (state.isPointerLocked) {
        state.fpsMode = true;
        state.isDragging = false;
        domElement.classList.remove('dragging');
        domElement.classList.add('fps-mode');
        disableAutoSweepFromUser();
      } else if (wasLocked) {
        // User pressed ESC or exited pointer lock -> exit FPS mode cleanly
        state.fpsMode = false;
        state.hasLastMouse = false;
        domElement.classList.remove('fps-mode');
      }
      if (callbacks.onFpsModeChange) {
        callbacks.onFpsModeChange(state.fpsMode, state.isPointerLocked);
      }
      if (callbacks.onPointerLockChange) {
        callbacks.onPointerLockChange(state.isPointerLocked);
      }
    }

    function onKeyDown(e) {
      // ESC exits fallback FPS mode even when not pointer-locked
      if (e.code === 'Escape' && state.fpsMode && !state.isPointerLocked) {
        exitFpsMode();
        return;
      }

      // Ignore keyboard movement only inside text inputs or dropdowns (not checkboxes/sliders)
      var tag = e.target && e.target.tagName;
      var inputType = e.target && e.target.type;
      if (tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (tag === 'INPUT' && inputType !== 'checkbox' && inputType !== 'range' && inputType !== 'button') return;

      var code = e.code;
      // Let focused range sliders keep ArrowLeft/ArrowRight adjustment without hijacking WASD
      if (tag === 'INPUT' && inputType === 'range' && code.indexOf('Arrow') === 0) return;
      state.keys[code] = true;
      if (
        code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
        code === 'KeyQ' || code === 'KeyE' || code === 'ArrowUp' || code === 'ArrowDown' ||
        code === 'ArrowLeft' || code === 'ArrowRight'
      ) {
        disableAutoSweepFromUser();
      }
    }

    function onKeyUp(e) {
      state.keys[e.code] = false;
    }

    function onBlur() {
      state.keys = Object.create(null);
      state.isDragging = false;
      state.hasLastMouse = false;
      domElement.classList.remove('dragging');
      if (state.fpsMode && !state.isPointerLocked) {
        exitFpsMode();
      }
    }

    domElement.addEventListener('mousedown', onCanvasMouseDown);
    window.addEventListener('mousedown', onWindowMouseDown);
    window.addEventListener('auxclick', onAuxClick);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    domElement.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    function requestPointerLock() {
      if (domElement.requestPointerLock) {
        try {
          var result = domElement.requestPointerLock();
          if (result && typeof result.catch === 'function') {
            result.catch(function () {});
          }
        } catch (err) {
          // Ignore browsers disallowing pointer lock in headless/iframe contexts
        }
      }
    }

    function exitPointerLock() {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    }

    function clampToBounds(vec) {
      vec.x = clamp(vec.x, bounds.minX, bounds.maxX);
      vec.y = clamp(vec.y, bounds.minY, bounds.maxY);
      vec.z = clamp(vec.z, bounds.minZ, bounds.maxZ);
      return vec;
    }

    function resetCamera() {
      state.pos.set(0, 2.15, 7.6);
      state.yaw = 0;
      state.pitch = -0.04;
      moveVelocity.set(0, 0, 0);
      state.linVel.set(0, 0, 0);
      state.angVelYaw = 0;
      state.angVelPitch = 0;
      state.linAccel.set(0, 0, 0);
      state.angAccelYaw = 0;
      state.angAccelPitch = 0;
      state.sweepTime = 0;
      state.history.length = 0;
      lastStepMs = 0;
    }

    var lastStepMs = 0;

    function update(dt, nowMs) {
      var elapsedMs = lastStepMs > 0 ? (nowMs - lastStepMs) : (dt * 1000);
      // Avoid tiny sub-1.5ms intervals when 2x high-rate sampling fires just before rAF
      if (lastStepMs > 0 && elapsedMs < 1.5) return;
      lastStepMs = nowMs;
      var safeDt = clamp(elapsedMs * 0.001, 0.0015, 0.05);

      state.prevPos.copy(state.pos);
      state.prevYaw = state.yaw;
      state.prevPitch = state.pitch;

      if (state.autoSweep) {
        var targetX, targetY, targetZ, targetYaw, targetPitch;
        if (state.sweepMode === 'circle') {
          // Constant-speed 360-degree circular orbit around the room (clears all walls & pillars)
          state.sweepTime += safeDt * 0.48 * state.sweepSpeed;
          var angle = state.sweepTime;
          var orbitR = 10.5;
          targetX = orbitR * Math.sin(angle);
          targetY = 2.25;
          targetZ = -2.0 + orbitR * Math.cos(angle);

          var cdx = 0.0 - targetX;
          var cdy = 2.25 - targetY;
          var cdz = -2.0 - targetZ;
          var cHoriz = Math.sqrt(cdx * cdx + cdz * cdz);
          targetYaw = Math.atan2(-cdx, -cdz);
          targetPitch = clamp(Math.atan2(cdy, cHoriz), -1.2, 1.2);
        } else {
          state.sweepTime += safeDt * 1.15 * state.sweepSpeed;
          var phase = state.sweepTime;

          // Smooth sinusoidal figure-8 parallax strafe + subtle orbit arc + gentle yaw pan
          // Generates strong foreground-over-background disocclusion AND viewport edge motion
          targetX = 2.75 * Math.sin(phase);
          targetY = 2.15 + 0.28 * Math.sin(phase * 2.0);
          targetZ = 7.45 + 0.55 * Math.cos(phase * 2.0);

          // Smoothly aim toward the central sculpture while adding slight pan
          var lookTargetX = 0.0;
          var lookTargetY = 2.15;
          var lookTargetZ = -3.8;
          var dx = lookTargetX - targetX;
          var dy = lookTargetY - targetY;
          var dz = lookTargetZ - targetZ;
          var horizDist = Math.sqrt(dx * dx + dz * dz);

          targetYaw = Math.atan2(-dx, -dz) + 0.14 * Math.cos(phase);
          targetPitch = clamp(Math.atan2(dy, horizDist), -1.2, 1.2);
        }

        // Smooth blend on first frames after toggling auto-sweep back on
        var blend = 1.0 - Math.exp(-safeDt * 10.0);
        state.pos.x += (targetX - state.pos.x) * blend;
        state.pos.y += (targetY - state.pos.y) * blend;
        state.pos.z += (targetZ - state.pos.z) * blend;

        // Shortest-angle blend for yaw
        var yawDiff = targetYaw - state.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        state.yaw += yawDiff * blend;
        state.pitch += (targetPitch - state.pitch) * blend;
      } else {
        // Manual WASD + QE + Arrow movement
        var speed = (state.keys['ShiftLeft'] || state.keys['ShiftRight']) ? 7.8 : 4.2;

        // Horizontal forward and right basis from yaw
        forwardVec.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
        rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

        moveDir.set(0, 0, 0);
        if (state.keys['KeyW'] || state.keys['ArrowUp']) moveDir.add(forwardVec);
        if (state.keys['KeyS'] || state.keys['ArrowDown']) moveDir.sub(forwardVec);
        if (state.keys['KeyD'] || state.keys['ArrowRight']) moveDir.add(rightVec);
        if (state.keys['KeyA'] || state.keys['ArrowLeft']) moveDir.sub(rightVec);
        if (state.keys['KeyE'] || state.keys['Space']) moveDir.y += 1;
        if (state.keys['KeyQ'] || state.keys['KeyC']) moveDir.y -= 1;

        if (moveDir.lengthSq() > 0.0001) {
          moveDir.normalize().multiplyScalar(speed);
        }

        // Snappy tactical-FPS acceleration (~90 ms ramp) and crisp ground friction (~75 ms stop)
        if (moveDir.lengthSq() > 0.0001) {
          var accelBlend = 1.0 - Math.exp(-safeDt * 24.0);
          moveVelocity.lerp(moveDir, accelBlend);
        } else {
          var decelBlend = 1.0 - Math.exp(-safeDt * 30.0);
          moveVelocity.lerp(moveDir, decelBlend);
          if (moveVelocity.lengthSq() < 0.0004) {
            moveVelocity.set(0, 0, 0);
          }
        }
        state.pos.addScaledVector(moveVelocity, safeDt);
        clampToBounds(state.pos);
      }

      // Estimate linear & angular velocity via fast EMA (tau = 26ms)
      prevLinVel.copy(state.linVel);
      var prevAngYaw = state.angVelYaw;
      var prevAngPitch = state.angVelPitch;

      instLinVel.subVectors(state.pos, state.prevPos).divideScalar(safeDt);
      var instAngYaw = (state.yaw - state.prevYaw) / safeDt;
      var instAngPitch = (state.pitch - state.prevPitch) / safeDt;

      // Guard against discontinuous velocity spikes
      if (instLinVel.length() > 16.0) instLinVel.setLength(16.0);
      instAngYaw = clamp(instAngYaw, -7.5, 7.5);
      instAngPitch = clamp(instAngPitch, -7.5, 7.5);

      state.instLinVel.copy(instLinVel);
      state.instAngVelYaw = instAngYaw;
      state.instAngVelPitch = instAngPitch;

      var velAlpha = state.predictionFiltering ? (1.0 - Math.exp(-safeDt / 0.026)) : 1.0;
      state.linVel.lerp(instLinVel, velAlpha);
      state.angVelYaw += (instAngYaw - state.angVelYaw) * velAlpha;
      state.angVelPitch += (instAngPitch - state.angVelPitch) * velAlpha;

      // Estimate linear & angular acceleration (2nd order) via damped EMA (tau = 45ms) or raw
      instLinAccel.subVectors(state.linVel, prevLinVel).divideScalar(safeDt);
      var instAngAccelYaw = (state.angVelYaw - prevAngYaw) / safeDt;
      var instAngAccelPitch = (state.angVelPitch - prevAngPitch) / safeDt;

      if (instLinAccel.length() > 35.0) instLinAccel.setLength(35.0);
      instAngAccelYaw = clamp(instAngAccelYaw, -26.0, 26.0);
      instAngAccelPitch = clamp(instAngAccelPitch, -26.0, 26.0);

      var accelAlpha = state.predictionFiltering ? (1.0 - Math.exp(-safeDt / 0.045)) : 1.0;
      state.linAccel.lerp(instLinAccel, accelAlpha);
      state.angAccelYaw += (instAngAccelYaw - state.angAccelYaw) * accelAlpha;
      state.angAccelPitch += (instAngAccelPitch - state.angAccelPitch) * accelAlpha;

      // In manual mode, zero residual linear velocity/braking acceleration once movement stops
      // so releasing WASD never causes a deceleration rebound.
      if (!state.autoSweep && moveDir.lengthSq() < 0.0001) {
        state.linVel.set(0, 0, 0);
        state.linAccel.set(0, 0, 0);
      }

      // Push snapshot into pose history buffer
      state.history.push({
        time: nowMs,
        pos: state.pos.clone(),
        yaw: state.yaw,
        pitch: state.pitch,
        linVel: state.linVel.clone(),
        angVelYaw: state.angVelYaw,
        angVelPitch: state.angVelPitch,
        linAccel: state.linAccel.clone(),
        angAccelYaw: state.angAccelYaw,
        angAccelPitch: state.angAccelPitch
      });

      // Prune entries older than MAX_HISTORY_MS
      var cutoff = nowMs - MAX_HISTORY_MS;
      while (state.history.length > 2 && state.history[1].time < cutoff) {
        state.history.shift();
      }
    }

    function getCurrentPose() {
      return {
        pos: state.pos.clone(),
        yaw: state.yaw,
        pitch: state.pitch,
        linVel: state.linVel.clone(),
        angVelYaw: state.angVelYaw,
        angVelPitch: state.angVelPitch,
        instLinVel: state.instLinVel.clone(),
        instAngVelYaw: state.instAngVelYaw,
        instAngVelPitch: state.instAngVelPitch,
        linAccel: state.linAccel.clone(),
        angAccelYaw: state.angAccelYaw,
        angAccelPitch: state.angAccelPitch
      };
    }

    function sampleHistoricalPose(nowMs, delayMs) {
      var hist = state.history;
      if (delayMs <= 0.5 || hist.length === 0) {
        return getCurrentPose();
      }
      var targetTime = nowMs - delayMs;
      if (targetTime <= hist[0].time) {
        var first = hist[0];
        return {
          pos: first.pos.clone(),
          yaw: first.yaw,
          pitch: first.pitch,
          linVel: first.linVel.clone(),
          angVelYaw: first.angVelYaw,
          angVelPitch: first.angVelPitch,
          linAccel: first.linAccel.clone(),
          angAccelYaw: first.angAccelYaw,
          angAccelPitch: first.angAccelPitch
        };
      }
      var lastIdx = hist.length - 1;
      if (targetTime >= hist[lastIdx].time) {
        return getCurrentPose();
      }

      // Find bracketing interval [i, i+1]
      for (var i = lastIdx - 1; i >= 0; i--) {
        var a = hist[i];
        var b = hist[i + 1];
        if (targetTime >= a.time && targetTime <= b.time) {
          var span = Math.max(0.0001, b.time - a.time);
          var t = clamp((targetTime - a.time) / span, 0, 1);
          return {
            pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, t),
            yaw: a.yaw + (b.yaw - a.yaw) * t,
            pitch: a.pitch + (b.pitch - a.pitch) * t,
            linVel: new THREE.Vector3().lerpVectors(a.linVel, b.linVel, t),
            angVelYaw: a.angVelYaw + (b.angVelYaw - a.angVelYaw) * t,
            angVelPitch: a.angVelPitch + (b.angVelPitch - a.angVelPitch) * t,
            linAccel: new THREE.Vector3().lerpVectors(a.linAccel, b.linAccel, t),
            angAccelYaw: a.angAccelYaw + (b.angAccelYaw - a.angAccelYaw) * t,
            angAccelPitch: a.angAccelPitch + (b.angAccelPitch - a.angAccelPitch) * t
          };
        }
      }

      return getCurrentPose();
    }

    function extrapolate1D(pos, vel, acc, t, useAccel) {
      if (!useAccel) {
        return pos + vel * t;
      }
      // Braking deceleration (acc opposing vel) slows to a stop at tStop = -vel / acc
      // and must not reverse direction and bounce back past the stopping point.
      if (vel * acc < 0) {
        var tStop = -vel / acc;
        var tEff = t < tStop ? t : tStop;
        return pos + vel * tEff + 0.5 * acc * tEff * tEff;
      }
      if (Math.abs(vel) < 0.02) {
        return pos;
      }
      return pos + vel * t + 0.5 * acc * t * t;
    }

    function predictPose(historicalPose, horizonMs, model) {
      var t = Math.max(0, horizonMs) * 0.001;
      var useAccel = (model === 'acceleration' && !!historicalPose.linAccel);
      var ax = useAccel ? historicalPose.linAccel.x : 0;
      var ay = useAccel ? historicalPose.linAccel.y : 0;
      var az = useAccel ? historicalPose.linAccel.z : 0;

      var predictedPos = new THREE.Vector3(
        extrapolate1D(historicalPose.pos.x, historicalPose.linVel.x, ax, t, useAccel),
        extrapolate1D(historicalPose.pos.y, historicalPose.linVel.y, ay, t, useAccel),
        extrapolate1D(historicalPose.pos.z, historicalPose.linVel.z, az, t, useAccel)
      );
      var predictedYaw = extrapolate1D(
        historicalPose.yaw,
        historicalPose.angVelYaw,
        useAccel ? historicalPose.angAccelYaw : 0,
        t,
        useAccel
      );
      var predictedPitch = extrapolate1D(
        historicalPose.pitch,
        historicalPose.angVelPitch,
        useAccel ? historicalPose.angAccelPitch : 0,
        t,
        useAccel
      );

      clampToBounds(predictedPos);
      return {
        pos: predictedPos,
        yaw: predictedYaw,
        pitch: clamp(predictedPitch, -1.35, 1.35),
        linVel: historicalPose.linVel.clone(),
        angVelYaw: historicalPose.angVelYaw,
        angVelPitch: historicalPose.angVelPitch
      };
    }

    function applyPoseToCamera(camera, pose) {
      camera.position.copy(pose.pos);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pose.pitch, pose.yaw, 0);
      camera.updateMatrixWorld(true);
    }

    return {
      state: state,
      update: update,
      getCurrentPose: getCurrentPose,
      sampleHistoricalPose: sampleHistoricalPose,
      predictPose: predictPose,
      applyPoseToCamera: applyPoseToCamera,
      enterFpsMode: enterFpsMode,
      exitFpsMode: exitFpsMode,
      toggleFpsMode: toggleFpsMode,
      requestPointerLock: requestPointerLock,
      exitPointerLock: exitPointerLock,
      resetCamera: resetCamera,
      sampleHighRate: function (nowMs) {
        update(0.008, nowMs);
      },
      setPredictionFiltering: function (enabled) {
        state.predictionFiltering = !!enabled;
      },
      setAutoSweep: function (enabled) {
        state.autoSweep = !!enabled;
      },
      setSweepMode: function (mode) {
        var next = (mode === 'circle') ? 'circle' : 'sweep';
        if (next !== state.sweepMode) {
          state.sweepMode = next;
          // Start circle orbit smoothly from the front (+Z) side of the room
          if (next === 'circle') {
            state.sweepTime = Math.atan2(state.pos.x, state.pos.z + 2.0);
          }
        }
      },
      setSweepSpeed: function (speed) {
        state.sweepSpeed = clamp(speed, 0.25, 3.0);
      }
    };
  }

  window.FrameWarp.createCameraController = createCameraController;
})();
