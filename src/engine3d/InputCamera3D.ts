import * as THREE from 'three';
import type { SaveDataV1, StationId } from '../types/game.ts';
import { TRASH_POS } from './Bistro3DConstants.ts';
import type {
  Bistro3DCallbacks,
  StationRuntimeState,
  TableRuntimeState
} from './Bistro3DTypes.ts';
import type { Chef3DRig } from './Characters3D.ts';
import type { FirstPersonRig3D } from './FirstPersonRig3D.ts';

export interface CameraInputState {
  keysPressed: Set<string>;
  joyVecX: number;
  joyVecZ: number;
  cameraZoom: number;
  cameraYawOffset: number;
  targetCameraYaw: number;
  cameraPitch: number;
  targetCameraPitch: number;
  introProgress: number;
  firstPersonMode: boolean;
  fpYaw: number;
  targetFpYaw: number;
  fpPitch: number;
  targetFpPitch: number;
  fpBobPhase: number;
  isPointerLocked: boolean;
  isOrbitDragging: boolean;
  lastOrbitClientX: number;
  lastOrbitClientY: number;
  touchDragStartX: number;
  touchDragStartY: number;
  touchDragMoved: boolean;
  leftDragActive: boolean;
  leftDragMoved: boolean;
  activeTouches: Map<number, { x: number; y: number }>;
  lastPinchDist: number;
  openingSec: number;
  raycaster: THREE.Raycaster;
  pointerNdc: THREE.Vector2;
  tmpFloorPlane: THREE.Plane;
  tmpHitPoint: THREE.Vector3;
}

export function createInitialCameraInputState(): CameraInputState {
  return {
    keysPressed: new Set<string>(),
    joyVecX: 0,
    joyVecZ: 0,
    cameraZoom: 0.92,
    cameraYawOffset: 0,
    targetCameraYaw: 0,
    cameraPitch: 0.68,
    targetCameraPitch: 0.68,
    introProgress: 0,
    firstPersonMode: false,
    fpYaw: 0,
    targetFpYaw: 0,
    fpPitch: -0.14,
    targetFpPitch: -0.14,
    fpBobPhase: 0,
    isPointerLocked: false,
    isOrbitDragging: false,
    lastOrbitClientX: 0,
    lastOrbitClientY: 0,
    touchDragStartX: 0,
    touchDragStartY: 0,
    touchDragMoved: false,
    leftDragActive: false,
    leftDragMoved: false,
    activeTouches: new Map<number, { x: number; y: number }>(),
    lastPinchDist: 0,
    openingSec: 0,
    raycaster: new THREE.Raycaster(),
    pointerNdc: new THREE.Vector2(),
    tmpFloorPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    tmpHitPoint: new THREE.Vector3()
  };
}

export interface InputCameraHost {
  domElement: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  chef: Chef3DRig;
  chefPos: THREE.Vector3;
  fpRig: FirstPersonRig3D;
  backWallGroup: THREE.Group;
  leftWallGroup: THREE.Group;
  rightWallGroup: THREE.Group;
  stations: readonly StationRuntimeState[];
  tables: readonly TableRuntimeState[];
  callbacks: Bistro3DCallbacks;
  reducedMotion: boolean;
  getSave: () => SaveDataV1;
  getTimeSec: () => number;
  getChefMoving: () => boolean;
  getHeldCount: () => number;
  getDashTimer: () => number;
  getCameraShake: () => number;
  getTraySwayZ: () => number;
  getNearbyStationId: () => StationId | null;
  getActiveCounterStation: () => StationId | null;
  getCounterBlend: () => number;
  getBaseFov: () => number;
  getCatLivePos: () => THREE.Vector3;
  handleResize: () => void;
  clearWalkIntent: () => void;
  setPendingInteract: (pending: { kind: 'trash' } | { kind: 'cat' } | null) => void;
  setWalkTarget: (x: number, z: number) => void;
  commandWalkToStation: (stationId: StationId) => void;
  commandWalkToTable: (tableIndex: number) => void;
  triggerPrimaryAction: () => void;
  onWebglContextLost: () => void;
  onWebglContextRestored: () => void;
}

export function bindInputEvents3D(
  host: InputCameraHost,
  state: CameraInputState,
  signal: AbortSignal
): void {
  const skipOpening = (): void => {
    state.openingSec = 0;
  };
  window.addEventListener('pointerdown', skipOpening, { once: true, signal });
  window.addEventListener('keydown', skipOpening, { once: true, signal });
  window.addEventListener('resize', () => host.handleResize(), { passive: true, signal });
  window.addEventListener(
    'orientationchange',
    () => {
      host.handleResize();
      window.setTimeout(() => host.handleResize(), 120);
    },
    { passive: true, signal }
  );

  host.domElement.addEventListener(
    'webglcontextlost',
    (evt) => {
      evt.preventDefault();
      host.onWebglContextLost();
    },
    { signal }
  );
  host.domElement.addEventListener(
    'webglcontextrestored',
    () => {
      host.onWebglContextRestored();
    },
    { signal }
  );

  window.addEventListener(
    'keydown',
    (evt) => {
      if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
      const tag = document.activeElement?.tagName ?? '';
      if (host.callbacks.isPaused() || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = evt.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'r', 'f'].includes(k)) {
        state.keysPressed.add(k);
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(k)) {
          host.clearWalkIntent();
        }
        host.callbacks.onFirstInteract();
      }
      if (k === 'e') {
        if (!evt.repeat) host.triggerPrimaryAction();
      }
      if (evt.key === '1') host.commandWalkToStation('noodle');
      if (evt.key === '2') host.commandWalkToStation('grill');
      if (evt.key === '3') host.commandWalkToStation('fryer');
      if (evt.key === '4') host.commandWalkToStation('drink');
    },
    { signal }
  );

  if (typeof document !== 'undefined') {
    document.addEventListener(
      'pointerlockchange',
      () => {
        state.isPointerLocked = document.pointerLockElement === host.domElement;
        host.callbacks.onPointerLockChanged?.(state.isPointerLocked);
      },
      { signal }
    );
  }

  window.addEventListener(
    'keyup',
    (evt) => {
      state.keysPressed.delete(evt.key.toLowerCase());
    },
    { signal }
  );

  window.addEventListener(
    'blur',
    () => {
      state.keysPressed.clear();
      state.activeTouches.clear();
      state.lastPinchDist = 0;
      state.isOrbitDragging = false;
      state.leftDragActive = false;
      state.leftDragMoved = false;
      state.touchDragMoved = false;
      state.joyVecX = 0;
      state.joyVecZ = 0;
    },
    { signal }
  );

  host.domElement.addEventListener(
    'wheel',
    (evt) => {
      if (host.callbacks.isPaused() || state.firstPersonMode) return;
      state.cameraZoom = Math.max(0.55, Math.min(1.48, state.cameraZoom + Math.sign(evt.deltaY) * 0.06));
    },
    { passive: true, signal }
  );

  host.domElement.addEventListener('contextmenu', (evt) => evt.preventDefault(), { signal });
  window.addEventListener(
    'pointermove',
    (evt) => {
      if (host.callbacks.isPaused()) return;
      if (state.isPointerLocked && state.firstPersonMode) {
        state.targetFpYaw -= evt.movementX * 0.0018;
        state.targetFpPitch = Math.max(-0.58, Math.min(0.46, state.targetFpPitch - evt.movementY * 0.0016));
        return;
      }
      if (evt.pointerType === 'touch' && state.activeTouches.has(evt.pointerId)) {
        state.activeTouches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
        if (state.activeTouches.size === 2) {
          state.touchDragMoved = true;
          const pts = Array.from(state.activeTouches.values());
          const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
          if (!state.firstPersonMode && state.lastPinchDist > 8) {
            const delta = (state.lastPinchDist - dist) * 0.0026;
            state.cameraZoom = Math.max(0.55, Math.min(1.48, state.cameraZoom + delta));
          }
          state.lastPinchDist = dist;
          return;
        }
        if (state.activeTouches.size === 1) {
          const dx = evt.clientX - state.lastOrbitClientX;
          const dy = evt.clientY - state.lastOrbitClientY;
          if (!state.touchDragMoved && Math.hypot(evt.clientX - state.touchDragStartX, evt.clientY - state.touchDragStartY) > 12) {
            state.touchDragMoved = true;
          }
          if (state.touchDragMoved) {
            if (state.firstPersonMode) {
              state.targetFpYaw -= dx * 0.0042;
              state.targetFpPitch = Math.max(-0.58, Math.min(0.46, state.targetFpPitch - dy * 0.0032));
            } else {
              state.targetCameraYaw -= dx * 0.0062;
              state.targetCameraPitch = Math.max(0.24, Math.min(1.16, state.targetCameraPitch + dy * 0.004));
            }
          }
          state.lastOrbitClientX = evt.clientX;
          state.lastOrbitClientY = evt.clientY;
          return;
        }
      }
      if (state.leftDragActive) {
        const movedDist = Math.hypot(evt.clientX - state.touchDragStartX, evt.clientY - state.touchDragStartY);
        if (!state.leftDragMoved && movedDist > 10) {
          state.leftDragMoved = true;
        }
        if (state.leftDragMoved) {
          const dx = evt.clientX - state.lastOrbitClientX;
          const dy = evt.clientY - state.lastOrbitClientY;
          if (state.firstPersonMode) {
            state.targetFpYaw -= dx * 0.0042;
            state.targetFpPitch = Math.max(-0.58, Math.min(0.46, state.targetFpPitch - dy * 0.0032));
          } else {
            state.targetCameraYaw -= dx * 0.0058;
            state.targetCameraPitch = Math.max(0.24, Math.min(1.16, state.targetCameraPitch + dy * 0.0038));
          }
        }
        state.lastOrbitClientX = evt.clientX;
        state.lastOrbitClientY = evt.clientY;
        return;
      }
      if (!state.isOrbitDragging) return;
      const dx = evt.clientX - state.lastOrbitClientX;
      const dy = evt.clientY - state.lastOrbitClientY;
      state.lastOrbitClientX = evt.clientX;
      state.lastOrbitClientY = evt.clientY;
      if (state.firstPersonMode) {
        state.targetFpYaw -= dx * 0.0032;
        state.targetFpPitch = Math.max(-0.58, Math.min(0.46, state.targetFpPitch - dy * 0.0028));
      } else {
        state.targetCameraYaw -= dx * 0.0062;
        state.targetCameraPitch = Math.max(0.24, Math.min(1.16, state.targetCameraPitch + dy * 0.0042));
      }
    },
    { signal }
  );

  const handleFloorClick = (clientX: number, clientY: number): void => {
    if (state.firstPersonMode) {
      host.triggerPrimaryAction();
      return;
    }
    const rect = host.domElement.getBoundingClientRect();
    state.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    state.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    state.raycaster.setFromCamera(state.pointerNdc, host.camera);
    if (!state.raycaster.ray.intersectPlane(state.tmpFloorPlane, state.tmpHitPoint)) return;
    if (Math.abs(state.tmpHitPoint.x) > 14 || state.tmpHitPoint.z < -8 || state.tmpHitPoint.z > 12) return;

    for (const st of host.stations) {
      if (Math.hypot(state.tmpHitPoint.x - st.pos.x, state.tmpHitPoint.z - st.pos.z) < 1.75) {
        host.commandWalkToStation(st.id);
        return;
      }
    }
    for (const tb of host.tables) {
      if (Math.hypot(state.tmpHitPoint.x - tb.pos.x, state.tmpHitPoint.z - tb.pos.z) < 1.95) {
        host.commandWalkToTable(tb.index);
        return;
      }
    }
    const catPos = host.getCatLivePos();
    if (
      host.getSave().ownedUpgrades.includes('calico_cat') &&
      Math.hypot(state.tmpHitPoint.x - catPos.x, state.tmpHitPoint.z - catPos.z) < 1.45
    ) {
      const standX = catPos.x < -6.5 ? -7.1 : catPos.x;
      const standZ = catPos.x < -6.5 ? catPos.z : Math.max(-2.0, catPos.z - 0.85);
      host.setPendingInteract({ kind: 'cat' });
      host.setWalkTarget(standX, standZ);
      return;
    }
    if (Math.hypot(state.tmpHitPoint.x - TRASH_POS.x, state.tmpHitPoint.z - TRASH_POS.z) < 1.25) {
      host.setPendingInteract({ kind: 'trash' });
      host.setWalkTarget(-7.1, TRASH_POS.z);
      return;
    }
    host.setPendingInteract(null);
    host.setWalkTarget(state.tmpHitPoint.x, state.tmpHitPoint.z);
  };

  const endPointer = (evt: PointerEvent): void => {
    if (evt.pointerType === 'touch') {
      if (!state.activeTouches.has(evt.pointerId)) return;
      const wasSingleTap = state.activeTouches.size === 1 && !state.touchDragMoved && !host.callbacks.isPaused();
      state.activeTouches.delete(evt.pointerId);
      if (state.activeTouches.size < 2) state.lastPinchDist = 0;
      if (wasSingleTap) {
        handleFloorClick(evt.clientX, evt.clientY);
      }
      if (state.activeTouches.size === 0) {
        state.touchDragMoved = false;
      }
      return;
    }
    if (evt.button === 0 && state.leftDragActive) {
      const wasClick = !state.leftDragMoved && !host.callbacks.isPaused();
      state.leftDragActive = false;
      state.leftDragMoved = false;
      if (wasClick) {
        handleFloorClick(evt.clientX, evt.clientY);
      }
    }
    if (evt.button === 2 || evt.button === 1) {
      state.isOrbitDragging = false;
    }
  };
  const cancelPointer = (evt: PointerEvent): void => {
    if (evt.pointerType === 'touch') {
      state.activeTouches.delete(evt.pointerId);
      if (state.activeTouches.size < 2) state.lastPinchDist = 0;
      if (state.activeTouches.size === 0) state.touchDragMoved = false;
    } else {
      state.leftDragActive = false;
      state.leftDragMoved = false;
      state.isOrbitDragging = false;
    }
  };
  window.addEventListener('pointerup', endPointer, { signal });
  window.addEventListener('pointercancel', cancelPointer, { signal });

  host.domElement.addEventListener(
    'pointerdown',
    (evt) => {
      if (host.callbacks.isPaused()) return;
      host.callbacks.onFirstInteract();
      if (evt.pointerType === 'touch') {
        state.activeTouches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
        state.touchDragStartX = evt.clientX;
        state.touchDragStartY = evt.clientY;
        state.lastOrbitClientX = evt.clientX;
        state.lastOrbitClientY = evt.clientY;
        state.touchDragMoved = false;
        if (state.activeTouches.size >= 2) {
          host.clearWalkIntent();
        }
        return;
      }
      if (evt.button === 2 || evt.button === 1) {
        state.isOrbitDragging = true;
        state.lastOrbitClientX = evt.clientX;
        state.lastOrbitClientY = evt.clientY;
        return;
      }
      if (evt.button === 0) {
        state.leftDragActive = true;
        state.leftDragMoved = false;
        state.touchDragStartX = evt.clientX;
        state.touchDragStartY = evt.clientY;
        state.lastOrbitClientX = evt.clientX;
        state.lastOrbitClientY = evt.clientY;
      }
    },
    { signal }
  );
}

export function updateCameraFollow3D(
  host: InputCameraHost,
  state: CameraInputState,
  dt: number
): void {
  const timeSec = host.getTimeSec();
  const chefMoving = host.getChefMoving();
  const cameraShake = host.getCameraShake();

  // Micro-FOV spring dịu khi Lướt Nhanh (tự tắt khi prefers-reduced-motion)
  const targetFov = host.getBaseFov() + (!host.reducedMotion && host.getDashTimer() > 0 ? 4.5 : 0);
  if (Math.abs(host.camera.fov - targetFov) > 0.04) {
    host.camera.fov += (targetFov - host.camera.fov) * Math.min(1, dt * 11);
    host.camera.updateProjectionMatrix();
  }

  if (state.firstPersonMode) {
    if (!host.callbacks.isPaused()) {
      const turnSpeed = 1.65;
      if (state.keysPressed.has('arrowleft') || state.keysPressed.has('q')) {
        state.targetFpYaw += turnSpeed * dt;
      }
      if (state.keysPressed.has('arrowright') || state.keysPressed.has('r')) {
        state.targetFpYaw -= turnSpeed * dt;
      }
    }
    state.fpYaw += (state.targetFpYaw - state.fpYaw) * Math.min(1, dt * 12);
    state.fpPitch += (state.targetFpPitch - state.fpPitch) * Math.min(1, dt * 12);

    if (chefMoving) state.fpBobPhase += dt * (host.getDashTimer() > 0 ? 15 : 10);
    const bobY = host.reducedMotion
      ? 0
      : chefMoving
        ? Math.sin(state.fpBobPhase) * 0.032
        : Math.sin(timeSec * 1.8) * 0.008;
    const shakeAmp = cameraShake > 0.002 ? cameraShake * 0.45 : 0;
    const sx = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
    const sy = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;

    host.camera.position.set(host.chefPos.x + sx, host.chefPos.y + 1.64 + bobY + sy, host.chefPos.z);
    host.camera.rotation.set(state.fpPitch, state.fpYaw, 0, 'YXZ');
    if (state.openingSec > 0) {
      state.openingSec = Math.max(0, state.openingSec - dt);
      const u = state.openingSec / 3.2;
      const blend = u * u * (3 - 2 * u);
      host.camera.position.y += blend * 0.36;
      host.camera.position.z -= blend * 0.28;
      host.camera.rotation.x -= blend * 0.24;
      host.camera.rotation.y += blend * 0.12;
    }

    const yawVel = Math.max(-0.08, Math.min(0.08, (state.targetFpYaw - state.fpYaw) * 0.15));
    host.fpRig.update(
      dt,
      timeSec,
      true,
      host.getHeldCount() > 0,
      chefMoving,
      state.fpBobPhase,
      yawVel,
      host.getTraySwayZ(),
      host.reducedMotion,
      host.getNearbyStationId()
    );

    host.chef.root.visible = false;
    host.backWallGroup.visible = true;
    host.leftWallGroup.visible = true;
    host.rightWallGroup.visible = true;
    return;
  }

  host.fpRig.update(dt, timeSec, false, false, false, 0, 0, 0, host.reducedMotion, null);
  if (!host.callbacks.isPaused()) {
    const yawSpeed = 1.65;
    const pitchSpeed = 1.05;
    if (state.keysPressed.has('q')) {
      state.targetCameraYaw -= yawSpeed * dt;
    }
    if (state.keysPressed.has('r')) {
      state.targetCameraPitch = Math.min(1.16, state.targetCameraPitch + pitchSpeed * dt);
    }
    if (state.keysPressed.has('f')) {
      state.targetCameraPitch = Math.max(0.24, state.targetCameraPitch - pitchSpeed * dt);
    }
  }

  state.cameraYawOffset += (state.targetCameraYaw - state.cameraYawOffset) * Math.min(1, dt * 9);
  state.cameraPitch += (state.targetCameraPitch - state.cameraPitch) * Math.min(1, dt * 8);

  const easeIntro = 1 - Math.pow(1 - state.introProgress, 3);
  host.chef.root.visible = true;

  const counterBlend = host.getCounterBlend();
  const activeStationId = host.getActiveCounterStation();
  const activeSt = activeStationId ? host.stations.find((s) => s.id === activeStationId) : null;

  const baseRadius = (22.5 + (1 - easeIntro) * 3.8) * state.cameraZoom * (1 - counterBlend * 0.24);
  const horizDist = Math.cos(state.cameraPitch) * baseRadius;
  const vertHeight = Math.max(2.6, Math.sin(state.cameraPitch) * baseRadius);

  // Màn dọc hẹp ngang nên khung hình phải đi theo đầu bếp nhiều hơn.
  const baseLookX = host.chefPos.x * (host.camera.aspect < 0.87 ? 0.42 : 0.14);
  const baseLookZ = 1.05 + host.chefPos.z * 0.12;
  const lookX = activeSt ? baseLookX + (activeSt.pos.x - baseLookX) * (counterBlend * 0.55) : baseLookX;
  const lookY = 0.78 + counterBlend * 0.28;
  const lookZ = activeSt ? baseLookZ + (activeSt.pos.z - baseLookZ) * (counterBlend * 0.55) : baseLookZ;

  const targetCamX = lookX + Math.sin(state.cameraYawOffset) * horizDist;
  const targetCamY = vertHeight;
  const targetCamZ = lookZ + Math.cos(state.cameraYawOffset) * horizDist;

  const shakeAmp = cameraShake > 0.002 ? cameraShake : 0;
  const sx = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
  const sy = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;

  host.camera.position.x += (targetCamX - host.camera.position.x) * Math.min(1, dt * 6.5) + sx;
  host.camera.position.y += (targetCamY - host.camera.position.y) * Math.min(1, dt * 6.5) + sy;
  host.camera.position.z += (targetCamZ - host.camera.position.z) * Math.min(1, dt * 6.5);
  host.camera.lookAt(lookX, lookY, lookZ);

  host.backWallGroup.visible = host.camera.position.z >= -4.2;
  host.leftWallGroup.visible = host.camera.position.x >= -8.2;
  host.rightWallGroup.visible = host.camera.position.x <= 8.2;
}
