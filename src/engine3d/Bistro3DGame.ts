import { happyLine, regularGreeting, waitingLine } from '../data/Regulars.ts';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { STATIONS_META } from '../data/RecipesConfig.ts';
import type { PlatformBridge } from '../platform/PlatformBridge.ts';
import {
  buildRequestedDishForStation,
  evaluateTrayAgainstOrder,
  scoreSingleDish,
  clampDeltaTime,
  computeUpgradeBonuses,
  evaluateHeatQuality,
  generateCustomerOrder,
  getUnlockedStations,
  stepFryerHeat,
  stepGrillHeat
} from '../state/GameCore.ts';
import { bestSlot, extractDishSpecialNote, finishRecipe, recipeColor } from '../state/KitchenRecipes.ts';
import type { CustomerOrder, RequestedDish, SaveDataV1, StationId } from '../types/game.ts';
import { createAlleyWorld3D } from './AlleyWorld3D.ts';
import { createBusserHelper3D, createChef3D, createCustomer3D } from './Characters3D.ts';
import type { BusserHelper3DRig, Chef3DRig, Customer3DRig } from './Characters3D.ts';
import { EnvironmentFx3D } from './EnvironmentFx3D.ts';
import { FirstPersonRig3D } from './FirstPersonRig3D.ts';
import {
  createCoinStack3D,
  createCookingStation3D,
  createDecor3DMap,
  createDiningTable3D,
  createDish3D,
  createTrashBin3D
} from './KitchenAndProps3D.ts';
import { createBistroPBRBundle, createNightAlleyEnvMap } from './ProceduralPBR.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';
import { WorldOverlay3D } from './WorldOverlay3D.ts';
import {
  STATION_NAMES,
  TABLE_COLLIDE_HALF_D,
  TABLE_COLLIDE_HALF_W,
  type ActionPromptState,
  type Bistro3DCallbacks,
  type CounterPrepState,
  type FlyingDishFx,
  type HeldDishItem,
  type LeavingGuest,
  type QuickStationChoice,
  type StationRuntimeState,
  type TableRuntimeState
} from './Bistro3DTypes.ts';

export type {
  ActionPromptState,
  Bistro3DCallbacks,
  CounterPrepState,
  HeldDishItem,
  OrderTicketItemSummary,
  OrderTicketSummary,
  QuickStationChoice,
  TableOutcomeEvent
} from './Bistro3DTypes.ts';

const STATION_POSITIONS: readonly { id: StationId; pos: THREE.Vector3 }[] = [
  { id: 'noodle', pos: new THREE.Vector3(-5.25, 0, -3.75) },
  { id: 'grill', pos: new THREE.Vector3(-1.75, 0, -3.75) },
  { id: 'fryer', pos: new THREE.Vector3(1.75, 0, -3.75) },
  { id: 'drink', pos: new THREE.Vector3(5.25, 0, -3.75) }
];

const TABLE_POSITIONS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-3.85, 0, -0.25),
  new THREE.Vector3(3.85, 0, -0.25),
  new THREE.Vector3(-4.8, 0, 2.85),
  new THREE.Vector3(4.8, 0, 2.85),
  new THREE.Vector3(-4.6, -0.04, 5.95),
  new THREE.Vector3(4.6, -0.04, 5.95)
];

const TRASH_POS = new THREE.Vector3(-8.05, 0, 1.55);
const CAT_SHELF_POS = new THREE.Vector3(-8.3, 1.24, -0.55);
const CAT_FLOOR_POS = new THREE.Vector3(-1.65, 0.02, 4.45);
const HELPER_HOME_POS = new THREE.Vector3(7.45, 0, -0.65);

export class Bistro3DGame {
  private container: HTMLElement;
  private overlayLayer: HTMLElement;
  private audio: ProceduralAsmrAudio;
  private platform: PlatformBridge;
  private callbacks: Bistro3DCallbacks;

  private pbr: BistroPBRBundle;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private usePostFx = true;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private ambientLight: THREE.HemisphereLight;
  private hoodLight: THREE.PointLight;
  private grillLight: THREE.PointLight;
  private lanternLightL: THREE.PointLight;
  private lanternLightR: THREE.PointLight;
  private alleyNeonLightL: THREE.PointLight;
  private alleyNeonLightR: THREE.PointLight;
  private passingHeadlight: THREE.PointLight;
  private isOrbitDragging = false;
  private lastOrbitClientX = 0;
  private lastOrbitClientY = 0;
  private touchDragStartX = 0;
  private touchDragStartY = 0;
  private touchDragMoved = false;
  private leftDragActive = false;
  private leftDragMoved = false;
  private activeTouches: Map<number, { x: number; y: number }> = new Map();
  private lastPinchDist = 0;
  private abortController = new AbortController();
  private chefWorkPose: 'idle' | 'cooking' | 'cleaning' = 'idle';
  private chefMoving = false;

  private floorMesh: THREE.Mesh;
  private backWallGroup: THREE.Group;
  private leftWallGroup: THREE.Group;
  private rightWallGroup: THREE.Group;
  private decorMap: Record<string, THREE.Group> = {};
  private envFx: EnvironmentFx3D;
  private fpRig: FirstPersonRig3D;
  private overlayHud: WorldOverlay3D;

  private chef: Chef3DRig;
  private helperRig: BusserHelper3DRig;
  private helperPos = HELPER_HOME_POS.clone();
  private helperYaw = -0.35;
  private helperWalkTime = 0;
  private helperUnlockedAnnounced = false;
  private chefPos = new THREE.Vector3(0, 0, -0.8);
  private chefYaw = 0;
  private heldDishes: HeldDishItem[] = [];
  private walkTarget: THREE.Vector3 | null = null;
  private walkWaypoints: THREE.Vector3[] = [];
  private pendingAutoInteract:
    | { kind: 'station'; id: StationId }
    | { kind: 'table'; index: number }
    | { kind: 'trash' }
    | { kind: 'cat' }
    | null = null;
  private walkTargetRing: THREE.Mesh;
  private walkAnimTime = 0;
  private footstepCooldown = 0;
  private catPetCooldown = 0;
  private fullHandsToastCooldown = 0;
  private ambientSteamClock = 0;

  // Hướng 1 + 2: Counter POV, Dash, Squash-Stretch, Tray Sway, Parabol Flying Dishes & Micro Shake
  private activeCounterStation: StationId | null = null;
  private counterBlend = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private chefSquashY = 1;
  private prevChefVelX = 0;
  private prevChefVelZ = 0;
  private traySwayX = 0;
  private traySwayZ = 0;
  private cameraShake = 0;
  private foodBounceTimer = 0;
  private flyingDishes: FlyingDishFx[] = [];
  private lastPromptSig = '';
  private lastCounterSig = '';
  private lastQuickChoicesSig = '';
  private nearbyTarget:
    | { kind: 'station'; st: StationRuntimeState; label: string; ready: boolean }
    | { kind: 'serve'; tb: TableRuntimeState; label: string; ready: boolean }
    | { kind: 'clean'; tb: TableRuntimeState; label: string; ready: boolean }
    | { kind: 'trash'; label: string; ready: boolean }
    | { kind: 'cat'; label: string; ready: boolean }
    | null = null;

  private stations: StationRuntimeState[] = [];
  private tables: TableRuntimeState[] = [];
  private leavingGuests: LeavingGuest[] = [];
  private spawnCooldownSec = 0;
  private lastSpawnedCustomerId = '';
  private spawnedThisShift = 0;

  private tmpOneVec = new THREE.Vector3(1, 1, 1);
  private tmpFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmpHitPoint = new THREE.Vector3();
  private tmpExitGoal = new THREE.Vector3();

  private keysPressed: Set<string> = new Set();
  private joyVecX = 0;
  private joyVecZ = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private cameraZoom = 1.0;
  private cameraYawOffset = 0;
  private targetCameraYaw = 0;
  private cameraPitch = 0.72;
  private targetCameraPitch = 0.72;
  private introProgress = 0;

  // Chế độ Nhập Vai Góc Nhìn Thứ Nhất (First-Person Eye-Level) mặc định — không chóng mặt, không lật camera!
  private firstPersonMode = true;
  private fpYaw = 0;
  private targetFpYaw = 0;
  private fpPitch = -0.14;
  private targetFpPitch = -0.14;
  private fpBobPhase = 0;
  private isPointerLocked = false;

  private timeSec = 0;
  private lastRafMs = 0;
  private nextFrameMs = 0;
  private overlayDueMs = 0;
  private viewWidth = 1;
  private viewHeight = 1;
  private bonuses = computeUpgradeBonuses([]);
  private unlockedCount = 1;
  private readonly nextFrame = (now: number) => this.loop(now);
  private openingSec = 0;
  private heatHintCooldown = 0;
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private fpsSamples = 0;
  private fpsClockSec = 0;
  private currentFps = 60;
  private disposed = false;

  constructor(
    container: HTMLElement,
    overlayLayer: HTMLElement,
    audio: ProceduralAsmrAudio,
    platform: PlatformBridge,
    callbacks: Bistro3DCallbacks
  ) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.audio = audio;
    this.platform = platform;
    this.callbacks = callbacks;

    const save = callbacks.getSave();
    if (!save.totalServed && save.nightNumber === 1 && !this.reducedMotion) this.openingSec = 3.2;
    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;

    // 1. Khởi tạo WebGLRenderer chuẩn điện ảnh (ACESFilmic + SRGB + PCFShadowMap)
    this.renderer = new THREE.WebGLRenderer({
      antialias: save.perfPreset !== 'low',
      powerPreference: save.perfPreset === 'low' ? 'low-power' : 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    // Bật shadowMap TRƯỚC khi gắn mesh nhận/đổ bóng
    this.renderer.shadowMap.enabled = save.shadows3d;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, save.dprCap));
    this.renderer.setSize(initW, initH, false);
    container.appendChild(this.renderer.domElement);

    // 2. Tạo vật liệu PBR thủ tục & bản đồ phản xạ môi trường IBL hẻm đêm (PMREM)
    this.pbr = createBistroPBRBundle();
    this.envRenderTarget = createNightAlleyEnvMap(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1222);
    this.scene.fog = new THREE.FogExp2(0x0b1222, 0.019);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.76;

    this.chefPos.set(STATION_POSITIONS[0].pos.x, 0, -1.65);
    this.camera = new THREE.PerspectiveCamera(64, initW / Math.max(1, initH), 0.08, 95);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Khay gỗ sơn mài, dụng cụ nấu & vòng highlight mục tiêu cho góc nhìn thứ nhất
    this.fpRig = new FirstPersonRig3D(this.camera, this.scene, this.pbr);
    this.overlayHud = new WorldOverlay3D();
    this.camera.position.set(0, 18.2, 20.4);
    this.camera.lookAt(0, 0.6, 1.1);

    // 3. Hệ thống ánh sáng điện ảnh đa lớp cho không gian quán mở rộng 18m (Orange-Teal contrast!)
    this.ambientLight = new THREE.HemisphereLight(0x88b4e8, 0x3b2110, 0.65);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffe1ad, 1.42);
    this.keyLight.position.set(6.8, 16.5, 8.2);
    this.keyLight.castShadow = save.shadows3d;
    const shadowRes = save.perfPreset === 'high' ? 2048 : 1024;
    this.keyLight.shadow.mapSize.width = shadowRes;
    this.keyLight.shadow.mapSize.height = shadowRes;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 42;
    this.keyLight.shadow.camera.left = -13.5;
    this.keyLight.shadow.camera.right = 13.5;
    this.keyLight.shadow.camera.top = 13.5;
    this.keyLight.shadow.camera.bottom = -13.5;
    this.keyLight.shadow.bias = -0.0007;
    this.scene.add(this.keyLight);

    this.hoodLight = new THREE.PointLight(0xffd796, 4.4, 16, 1.45);
    this.hoodLight.position.set(0, 2.75, -3.1);
    this.grillLight = new THREE.PointLight(0xf97316, 3.1, 9, 1.5);
    this.grillLight.position.set(-1.75, 1.85, -3.4);
    this.lanternLightL = new THREE.PointLight(0xf59e0b, 4.2, 14, 1.45);
    this.lanternLightL.position.set(-7.6, 2.6, 5.8);
    this.lanternLightR = new THREE.PointLight(0xf59e0b, 4.2, 14, 1.45);
    this.lanternLightR.position.set(7.6, 2.6, 5.8);
    this.alleyNeonLightL = new THREE.PointLight(0x38bdf8, 4.0, 16, 1.5);
    this.alleyNeonLightL.position.set(-8.2, 3.6, 9.0);
    this.alleyNeonLightR = new THREE.PointLight(0xfb7185, 3.6, 16, 1.5);
    this.alleyNeonLightR.position.set(8.2, 3.6, 9.2);
    const diningWarmL = new THREE.PointLight(0xffcf87, 2.8, 11, 1.5);
    diningWarmL.position.set(-4.8, 3.1, 1.8);
    const diningWarmR = new THREE.PointLight(0xffcf87, 2.8, 11, 1.5);
    diningWarmR.position.set(4.8, 3.1, 1.8);
    this.passingHeadlight = new THREE.PointLight(0xfff1c9, 0, 18, 1.35);
    this.passingHeadlight.position.set(-24, 1.25, 12.2);
    this.scene.add(
      this.hoodLight,
      this.grillLight,
      this.lanternLightL,
      this.lanternLightR,
      this.alleyNeonLightL,
      this.alleyNeonLightR,
      diningWarmL,
      diningWarmR,
      this.passingHeadlight
    );

    // 4. Hậu kỳ Selective HDR Bloom (threshold 1.05: chỉ đèn neon, nến, than hồng & bóng đèn mới phát sáng dịu!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.36, 0.54, 1.05);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 5. Dựng không gian hẻm đêm & quán ăn PBR chi tiết
    const world = createAlleyWorld3D(this.pbr);
    this.floorMesh = world.floorMesh;
    this.backWallGroup = world.backWallGroup;
    this.leftWallGroup = world.leftWallGroup;
    this.rightWallGroup = world.rightWallGroup;
    this.scene.add(world.group);

    this.scene.add(createTrashBin3D(TRASH_POS, this.pbr));

    this.decorMap = createDecor3DMap(this.pbr);
    for (const grp of Object.values(this.decorMap)) {
      this.scene.add(grp);
    }

    this.envFx = new EnvironmentFx3D(
      this.scene,
      world,
      this.pbr,
      {
        ambientLight: this.ambientLight,
        keyLight: this.keyLight,
        grillLight: this.grillLight,
        lanternLightL: this.lanternLightL,
        lanternLightR: this.lanternLightR,
        alleyNeonLightR: this.alleyNeonLightR,
        passingHeadlight: this.passingHeadlight
      },
      this.decorMap,
      this.audio,
      CAT_SHELF_POS,
      CAT_FLOOR_POS
    );

    // 6. 4 Trạm chế biến 3D + nhãn trạng thái có thể chạm trực tiếp
    for (const cfg of STATION_POSITIONS) {
      const rig = createCookingStation3D(cfg.id, cfg.pos, this.pbr);
      this.scene.add(rig.root);
      const labelEl = this.createWorldLabel('world-station-label');
      labelEl.addEventListener('pointerdown', (evt) => {
        evt.stopPropagation();
        if (this.callbacks.isPaused()) return;
        this.callbacks.onFirstInteract();
        this.commandWalkToStation(cfg.id);
      });
      this.stations.push({
        id: cfg.id,
        rig,
        pos: cfg.pos.clone(),
        unlocked: cfg.id === 'noodle',
        progress: 0,
        cooking: false,
        recipe: buildRequestedDishForStation(cfg.id, () => 0),
        cookingDishLabel: STATION_NAMES[cfg.id],
        cookingColor: 0xd97706,
        goldenNotified: false,
        burntVisualApplied: false,
        autoHeld: false,
        prepStep: 0,
        flipped: false,
        flipAnimT: 0,
        scoopKind: 'none',
        scoopT: 0,
        pendingFinish: false,
        fuel: 100,
        refillAnimT: 0,
        labelEl,
        lastHtmlSig: ''
      });
    }

    // 7. 6 Bàn ăn (2 Quầy Bar gần bếp + 2 bàn trong nhà + 2 bàn sân hiên) + phiếu gọi món nổi
    TABLE_POSITIONS.forEach((tPos, idx) => {
      const rig = createDiningTable3D(idx, tPos, this.pbr, idx < 2);
      this.scene.add(rig.root);
      const bubbleEl = this.createWorldLabel('world-order-bubble hidden');
      bubbleEl.addEventListener('pointerdown', (evt) => {
        evt.stopPropagation();
        if (this.callbacks.isPaused()) return;
        this.callbacks.onFirstInteract();
        this.commandWalkToTable(idx);
      });
      this.tables.push({
        index: idx,
        rig,
        pos: tPos.clone(),
        phase: 'empty',
        order: null,
        fulfilledSlots: [],
        delivered: [],
        customerRig: null,
        customerPos: new THREE.Vector3(0, -0.06, 11.4),
        waypoints: [],
        eatTimer: 0,
        pendingOutcome: null,
        cleanProgress: 0,
        waveTimer: 0,
        mood: 'neutral',
        bubbleEl,
        lastHtmlSig: ''
      });
    });

    // 8. Đầu bếp 3D & Bé Phụ Bếp 3D tự động thu xu lau bàn
    this.chef = createChef3D(this.pbr);
    this.chef.root.position.copy(this.chefPos);
    this.scene.add(this.chef.root);

    this.helperRig = createBusserHelper3D(this.pbr);
    this.helperRig.root.position.copy(this.helperPos);
    this.helperRig.root.rotation.y = this.helperYaw;
    this.helperRig.root.visible = false;
    this.scene.add(this.helperRig.root);

    this.walkTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 24),
      new THREE.MeshBasicMaterial({ color: 0xf3c278, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    this.walkTargetRing.rotation.x = -Math.PI / 2;
    this.walkTargetRing.position.set(0, 0.03, 0);
    this.walkTargetRing.visible = false;
    this.scene.add(this.walkTargetRing);

    this.syncUpgradesAndUnlocks();
    this.applyPerformanceSettings(save);
    this.bindInputEvents();

    this.lastRafMs = performance.now();
    requestAnimationFrame(this.nextFrame);
  }

  private createWorldLabel(className: string): HTMLElement {
    const el = document.createElement('div');
    el.className = className;
    this.overlayLayer.appendChild(el);
    return el;
  }

  public setJoystickVector(nx: number, nz: number): void {
    this.joyVecX = Math.max(-1, Math.min(1, nx));
    this.joyVecZ = Math.max(-1, Math.min(1, nz));
    if (Math.hypot(this.joyVecX, this.joyVecZ) > 0.12) {
      if (this.activeCounterStation) this.exitCounterMode();
      this.walkTarget = null;
      this.walkWaypoints = [];
      this.pendingAutoInteract = null;
      this.walkTargetRing.visible = false;
    }
  }

  public resetCameraAngle(): void {
    this.cameraZoom = 1.0;
    this.cameraYawOffset = 0;
    this.targetCameraYaw = 0;
    this.cameraPitch = 0.72;
    this.targetCameraPitch = 0.72;
    this.firstPersonMode = true;
    this.fpYaw = 0;
    this.targetFpYaw = 0;
    this.fpPitch = -0.14;
    this.targetFpPitch = -0.14;
    this.handleResize();
  }

  public setFirstPersonMode(active: boolean): void {
    this.firstPersonMode = active;
    if (!active && this.isPointerLocked && typeof document !== 'undefined') {
      document.exitPointerLock?.();
    }
    if (active) {
      this.targetCameraPitch = 0.72;
    } else {
      this.targetCameraPitch = 0.68;
    }
    this.chef.root.visible = !active;
    if (!active) {
      this.fpRig.trayGroup.visible = false;
      this.fpRig.toolGroup.visible = false;
    }
    this.handleResize();
  }

  public setStreetView(active: boolean): void {
    this.setFirstPersonMode(!active);
  }

  public togglePointerLock(): void {
    if (!this.firstPersonMode) {
      this.setFirstPersonMode(true);
    }
    if (typeof document === 'undefined') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    } else {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Bỏ qua êm ái nếu trình duyệt chặn Pointer Lock
      }
    }
  }

  public captureSnapshotDataUrl(): string | null {
    try {
      if (this.usePostFx) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private panFromX(worldX: number): number {
    return Math.max(-0.82, Math.min(0.82, worldX / 8.2));
  }

  private formatShortOrderItem(item: CustomerOrder['items'][number]): string {
    if (item.station === 'noodle') {
      const baseTag = item.base === 'pho' ? 'Phở' : item.base === 'ramen' ? 'Ramen' : 'Miến';
      const brothTag = item.broth === 'spicy_red' ? 'Cay' : item.broth === 'miso_cream' ? 'Miso' : 'Xương';
      return `${baseTag} ${brothTag}`;
    }
    if (item.station === 'grill') {
      return item.base === 'beef_mushroom' ? 'Bò Nấm' : item.base === 'garlic_bread' ? 'Bánh Mì' : 'Xiên Than';
    }
    if (item.station === 'fryer') {
      return item.base === 'golden_gyoza' ? 'Há Cảo' : item.base === 'potato_wedges' ? 'Khoai Múi' : 'Gà Giòn';
    }
    if (item.liquid === 'berry_mint_soda') return 'Soda';
    if (item.liquid === 'brown_sugar_milk') return 'Trà Sữa';
    if (item.liquid === 'kumquat_honey') return 'Trà Tắc';
    return 'Trà Đào';
  }

  private chosenRecipe: RequestedDish | null = null;

  public recipeChoices(): RequestedDish[] {
    const id = this.activeCounterStation ?? (this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null);
    if (!id || this.stations.some((s) => s.id === id && s.cooking)) return [];
    const choices = this.waitingRecipes(id);
    return choices.length ? choices : [buildRequestedDishForStation(id, () => 0)];
  }

  public startRecipe(recipe: RequestedDish): void {
    if (this.recipeChoices()[0]?.station !== recipe.station) return;
    this.chosenRecipe = recipe;
    if (!this.firstPersonMode && !this.activeCounterStation && this.nearbyTarget?.kind === 'station') {
      this.openCounterMode(this.nearbyTarget.st);
    }
    this.triggerPrimaryAction();
    this.chosenRecipe = null;
  }

  public startQuickChoice(stationId: StationId, recipe: RequestedDish): void {
    const st = this.stations.find((s) => s.id === stationId);
    if (!st || !st.unlocked || st.cooking) return;
    this.chosenRecipe = recipe;
    if (!this.firstPersonMode && this.activeCounterStation !== stationId) {
      this.openCounterMode(st);
    }
    this.triggerCounterStepForStation(st, 'primary');
    this.chosenRecipe = null;
  }

  private waitingRecipes(id: StationId): RequestedDish[] {
    const choices: RequestedDish[] = [];
    const line = this.tables.filter((t) => t.order && (t.phase === 'seated' || t.phase === 'walking_in'))
      .sort((a, b) => a.order!.remainingPatienceSec - b.order!.remainingPatienceSec);
    for (const table of line) {
      table.order!.items.forEach((item, i) => {
        if (!table.fulfilledSlots[i] && item.station === id) choices.push(item);
      });
    }
    return choices;
  }

  private getRequestedDishVisual(stationId: StationId) {
    const waiting = this.waitingRecipes(stationId);
    const reserved = waiting.map(() => false);
    for (const held of this.heldDishes) {
      const slot = bestSlot(held.prepared, waiting, reserved);
      if (slot >= 0 && scoreSingleDish(held.prepared, waiting[slot]!) >= 65) reserved[slot] = true;
    }
    const recipe = this.chosenRecipe ?? waiting.find((_, i) => !reserved[i]) ?? waiting[0]
      ?? buildRequestedDishForStation(stationId, () => 0);
    return { recipe, color: recipeColor(recipe), label: this.formatShortOrderItem(recipe) };
  }

  public walkToBestTable(): void {
    let table: TableRuntimeState | undefined;
    let highest = -1;
    for (const tb of this.tables) {
      if (tb.phase !== 'seated' || !tb.order) continue;
      for (const dish of this.heldDishes) {
        const slot = bestSlot(dish.prepared, tb.order.items, tb.fulfilledSlots);
        if (slot < 0) continue;
        const score = scoreSingleDish(dish.prepared, tb.order.items[slot]!);
        if (score > highest) {
          table = tb;
          highest = score;
        }
      }
    }
    if (table) this.commandWalkToTable(table.index);
    else this.callbacks.onToast('Chưa có bàn nào đang đợi món này.');
  }

  public getMaxCarry(): number {
    const owned = this.callbacks.getSave().ownedUpgrades;
    return owned.includes('broth_kettle') || owned.length >= 3 ? 3 : 2;
  }

  public applyPerformanceSettings(save: SaveDataV1): void {
    const prevShadows = this.renderer.shadowMap.enabled;
    const dpr = Math.min(window.devicePixelRatio || 1, save.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);

    this.renderer.shadowMap.enabled = save.shadows3d;
    this.keyLight.castShadow = save.shadows3d;
    this.floorMesh.receiveShadow = save.shadows3d;
    this.renderer.shadowMap.needsUpdate = true;

    if (prevShadows !== save.shadows3d) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.needsUpdate = true;
          } else if (obj.material instanceof THREE.Material) {
            obj.material.needsUpdate = true;
          }
        }
      });
    }

    // Máy yếu bỏ qua EffectComposer/Bloom để tiết kiệm GPU tối đa
    this.usePostFx = save.perfPreset !== 'low';
    this.bloomPass.strength = save.perfPreset === 'high' ? 0.36 : 0.24;
    this.envFx.applyPerformanceSettings(save);
    this.handleResize();
  }

  public syncUpgradesAndUnlocks(): void {
    const save = this.callbacks.getSave();
    this.bonuses = computeUpgradeBonuses(save.ownedUpgrades);
    const owned = new Set(save.ownedUpgrades);
    const unlocked = new Set(getUnlockedStations(save.level, save.sandboxUnlockAll));

    this.unlockedCount = unlocked.size;
    for (const [id, grp] of Object.entries(this.decorMap)) {
      grp.visible = owned.has(id);
    }
    for (const st of this.stations) {
      st.unlocked = unlocked.has(st.id);
      st.rig.lockOverlay.visible = !st.unlocked;
    }
    const helperActive = save.level >= 6 || save.ownedUpgrades.length >= 3 || save.sandboxUnlockAll;
    const wasVisible = this.helperRig.root.visible;
    this.helperRig.root.visible = helperActive;
    if (helperActive && !wasVisible && this.helperUnlockedAnnounced) {
      this.callbacks.onToast('Bé Phụ Bếp 3D đã gia nhập quán — tự động gom xu và lau bàn phụ bạn.');
    }
    this.helperUnlockedAnnounced = true;
    this.callbacks.onHeldChanged(this.heldDishes, this.getMaxCarry());
  }

  public resetForNewShift(): void {
    this.heldDishes = [];
    this.rebuildHeldMeshes();
    this.exitCounterMode();
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.chefPos.set(STATION_POSITIONS[0].pos.x, 0, -1.65);
    this.chef.root.position.copy(this.chefPos);
    this.chef.root.visible = !this.firstPersonMode;
    this.fpYaw = 0;
    this.targetFpYaw = 0;
    this.fpPitch = -0.14;
    this.targetFpPitch = -0.14;
    this.helperPos.copy(HELPER_HOME_POS);
    this.helperRig.root.position.copy(this.helperPos);
    this.helperYaw = -0.35;
    this.helperRig.root.rotation.y = this.helperYaw;
    this.spawnedThisShift = 0;
    this.spawnCooldownSec = 0;
    this.fullHandsToastCooldown = 0;

    for (const fx of this.flyingDishes) {
      this.scene.remove(fx.mesh);
      this.disposeObject3D(fx.mesh);
    }
    this.flyingDishes = [];

    for (const st of this.stations) {
      st.progress = 0;
      st.cooking = false;
      st.goldenNotified = false;
      st.burntVisualApplied = false;
      st.autoHeld = false;
      st.prepStep = 0;
      st.flipped = false;
      st.flipAnimT = 0;
      st.scoopKind = 'none';
      st.scoopT = 0;
      st.pendingFinish = false;
      st.fuel = 100;
      st.refillAnimT = 0;
      st.lastHtmlSig = '';
      if (st.rig.pourStreamMesh) st.rig.pourStreamMesh.visible = false;
      if (st.rig.oilFoamMesh) st.rig.oilFoamMesh.visible = false;
      if (st.rig.tongsRig && st.id === 'noodle') st.rig.tongsRig.visible = false;
      if (st.rig.iceScoopRig) st.rig.iceScoopRig.visible = false;
      this.clearGroup(st.rig.activeFoodAnchor);
    }

    for (const tb of this.tables) {
      if (tb.customerRig) {
        this.scene.remove(tb.customerRig.root);
        this.disposeObject3D(tb.customerRig.root);
        tb.customerRig = null;
      }
      this.clearGroup(tb.rig.dishAnchor);
      this.clearGroup(tb.rig.coinAnchor);
      this.clearGroup(tb.rig.dirtyAnchor);
      tb.phase = 'empty';
      tb.order = null;
      tb.fulfilledSlots = [];
      tb.delivered = [];
      tb.waypoints = [];
      tb.pendingOutcome = null;
      tb.cleanProgress = 0;
      tb.waveTimer = 0;
      tb.mood = 'neutral';
      tb.lastHtmlSig = '';
      if (tb.bubbleEl) tb.bubbleEl.classList.add('hidden');
    }

    for (const lg of this.leavingGuests) {
      this.scene.remove(lg.rig.root);
      this.disposeObject3D(lg.rig.root);
    }
    this.leavingGuests = [];
    this.overlayHud.resetSignature();
    this.lastQuickChoicesSig = '';
    this.callbacks.onQuickChoicesChanged?.(null, []);
    this.callbacks.onOrderTicketsChanged?.([]);
    this.syncUpgradesAndUnlocks();
  }

  public tossHeldDish(): void {
    if (this.heldDishes.length === 0) return;
    this.heldDishes.pop();
    this.rebuildHeldMeshes();
    this.audio.playTapPlop(230);
    this.callbacks.onToast('Đã bỏ 1 món khỏi khay trên tay.');
  }

  public handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.viewWidth = w;
    this.viewHeight = h;
    this.camera.aspect = w / Math.max(1, h);
    const isPortrait = h > w * 1.15;
    if (this.firstPersonMode) {
      this.camera.fov = isPortrait ? 74 : 64;
    } else {
      this.camera.fov = isPortrait ? 52 : 42;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  private bindInputEvents(): void {
    const sig = this.abortController.signal;
    const skipOpening = () => { this.openingSec = 0; };
    window.addEventListener('pointerdown', skipOpening, { once: true, signal: sig });
    window.addEventListener('keydown', skipOpening, { once: true, signal: sig });
    window.addEventListener('resize', () => this.handleResize(), { passive: true, signal: sig });
    window.addEventListener('orientationchange', () => this.handleResize(), { passive: true, signal: sig });

    window.addEventListener(
      'keydown',
      (evt) => {
        const tag = document.activeElement?.tagName ?? '';
        if (this.callbacks.isPaused() || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const k = evt.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'r', 'f'].includes(k)) {
          this.keysPressed.add(k);
          if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(k)) {
            this.walkTarget = null;
            this.walkWaypoints = [];
            this.pendingAutoInteract = null;
            this.walkTargetRing.visible = false;
          }
          this.callbacks.onFirstInteract();
        }
        if (k === 'e') {
          if (this.firstPersonMode) {
            if (!evt.repeat) this.triggerPrimaryAction();
          } else {
            this.keysPressed.add(k);
          }
        }
        if (evt.key === '1') this.commandWalkToStation('noodle');
        if (evt.key === '2') this.commandWalkToStation('grill');
        if (evt.key === '3') this.commandWalkToStation('fryer');
        if (evt.key === '4') this.commandWalkToStation('drink');
      },
      { signal: sig }
    );

    if (typeof document !== 'undefined') {
      document.addEventListener(
        'pointerlockchange',
        () => {
          this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
          this.callbacks.onPointerLockChanged?.(this.isPointerLocked);
        },
        { signal: sig }
      );
    }

    window.addEventListener(
      'keyup',
      (evt) => {
        this.keysPressed.delete(evt.key.toLowerCase());
      },
      { signal: sig }
    );

    window.addEventListener(
      'blur',
      () => {
        this.keysPressed.clear();
        this.activeTouches.clear();
        this.lastPinchDist = 0;
        this.isOrbitDragging = false;
        this.joyVecX = 0;
        this.joyVecZ = 0;
      },
      { signal: sig }
    );

    // Cuộn chuột để zoom rộng góc nhìn 3D (cận cảnh 0.55x <-> toàn phố đêm 360° 1.48x)
    this.renderer.domElement.addEventListener(
      'wheel',
      (evt) => {
        if (this.callbacks.isPaused()) return;
        this.cameraZoom = Math.max(0.55, Math.min(1.48, this.cameraZoom + Math.sign(evt.deltaY) * 0.06));
      },
      { passive: true, signal: sig }
    );

    // Xoay camera 360° tự do bằng chuột phải/giữa, kéo chuột trái (>10px), hoặc kéo 1 ngón trên Mobile; chụm 2 ngón để Zoom
    this.renderer.domElement.addEventListener('contextmenu', (evt) => evt.preventDefault(), { signal: sig });
    window.addEventListener(
      'pointermove',
      (evt) => {
        // Khi khóa chuột FPS (Pointer Lock): xoay góc nhìn mượt bằng movementX/Y
        if (this.isPointerLocked && this.firstPersonMode && !this.callbacks.isPaused()) {
          this.targetFpYaw -= evt.movementX * 0.0018;
          this.targetFpPitch = Math.max(-0.58, Math.min(0.46, this.targetFpPitch - evt.movementY * 0.0016));
          return;
        }
        if (evt.pointerType === 'touch' && this.activeTouches.has(evt.pointerId)) {
          this.activeTouches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
          if (this.activeTouches.size === 2) {
            const pts = Array.from(this.activeTouches.values());
            const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
            if (this.lastPinchDist > 8) {
              const delta = (this.lastPinchDist - dist) * 0.0026;
              this.cameraZoom = Math.max(0.55, Math.min(1.48, this.cameraZoom + delta));
            }
            this.lastPinchDist = dist;
            return;
          }
          if (this.activeTouches.size === 1) {
            const dx = evt.clientX - this.lastOrbitClientX;
            const dy = evt.clientY - this.lastOrbitClientY;
            if (!this.touchDragMoved && Math.hypot(evt.clientX - this.touchDragStartX, evt.clientY - this.touchDragStartY) > 12) {
              this.touchDragMoved = true;
            }
            if (this.touchDragMoved) {
              if (this.firstPersonMode) {
                this.targetFpYaw -= dx * 0.0042;
                this.targetFpPitch = Math.max(-0.58, Math.min(0.46, this.targetFpPitch - dy * 0.0032));
              } else {
                this.targetCameraYaw -= dx * 0.0062;
                this.targetCameraPitch = Math.max(0.24, Math.min(1.16, this.targetCameraPitch + dy * 0.004));
              }
            }
            this.lastOrbitClientX = evt.clientX;
            this.lastOrbitClientY = evt.clientY;
            return;
          }
        }
        if (this.leftDragActive && !this.firstPersonMode) {
          const movedDist = Math.hypot(evt.clientX - this.touchDragStartX, evt.clientY - this.touchDragStartY);
          if (!this.leftDragMoved && movedDist > 10) {
            this.leftDragMoved = true;
          }
          if (this.leftDragMoved) {
            const dx = evt.clientX - this.lastOrbitClientX;
            const dy = evt.clientY - this.lastOrbitClientY;
            this.targetCameraYaw -= dx * 0.0058;
            this.targetCameraPitch = Math.max(0.24, Math.min(1.16, this.targetCameraPitch + dy * 0.0038));
          }
          this.lastOrbitClientX = evt.clientX;
          this.lastOrbitClientY = evt.clientY;
          return;
        }
        if (!this.isOrbitDragging) return;
        const dx = evt.clientX - this.lastOrbitClientX;
        const dy = evt.clientY - this.lastOrbitClientY;
        this.lastOrbitClientX = evt.clientX;
        this.lastOrbitClientY = evt.clientY;
        if (this.firstPersonMode) {
          this.targetFpYaw -= dx * 0.0032;
          this.targetFpPitch = Math.max(-0.58, Math.min(0.46, this.targetFpPitch - dy * 0.0028));
        } else {
          this.targetCameraYaw -= dx * 0.0062;
          this.targetCameraPitch = Math.max(0.24, Math.min(1.16, this.targetCameraPitch + dy * 0.0042));
        }
      },
      { signal: sig }
    );

    const handleFloorClick = (clientX: number, clientY: number): void => {
      if (this.firstPersonMode) {
        // Nhập vai: click chuột trái tương tác ngay vào vật trước tâm ngắm (múc mì, lật xiên, giao món, thu xu!)
        this.triggerPrimaryAction();
        return;
      }
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (!this.raycaster.ray.intersectPlane(this.tmpFloorPlane, this.tmpHitPoint)) return;
      if (Math.abs(this.tmpHitPoint.x) > 14 || this.tmpHitPoint.z < -8 || this.tmpHitPoint.z > 12) return;

      for (const st of this.stations) {
        if (Math.hypot(this.tmpHitPoint.x - st.pos.x, this.tmpHitPoint.z - st.pos.z) < 1.5) {
          this.commandWalkToStation(st.id);
          return;
        }
      }
      for (const tb of this.tables) {
        if (Math.hypot(this.tmpHitPoint.x - tb.pos.x, this.tmpHitPoint.z - tb.pos.z) < 1.65) {
          this.commandWalkToTable(tb.index);
          return;
        }
      }
      if (
        this.callbacks.getSave().ownedUpgrades.includes('calico_cat') &&
        Math.hypot(this.tmpHitPoint.x - this.envFx.catLivePos.x, this.tmpHitPoint.z - this.envFx.catLivePos.z) < 1.45
      ) {
        const standX = this.envFx.catLivePos.x < -6.5 ? -7.1 : this.envFx.catLivePos.x;
        const standZ = this.envFx.catLivePos.x < -6.5 ? this.envFx.catLivePos.z : Math.max(-2.0, this.envFx.catLivePos.z - 0.85);
        this.pendingAutoInteract = { kind: 'cat' };
        this.setWalkTarget(standX, standZ);
        return;
      }
      if (Math.hypot(this.tmpHitPoint.x - TRASH_POS.x, this.tmpHitPoint.z - TRASH_POS.z) < 1.25) {
        this.pendingAutoInteract = { kind: 'trash' };
        this.setWalkTarget(-7.1, TRASH_POS.z);
        return;
      }
      this.pendingAutoInteract = null;
      this.setWalkTarget(this.tmpHitPoint.x, this.tmpHitPoint.z);
    };

    const endPointer = (evt: PointerEvent): void => {
      if (evt.pointerType === 'touch') {
        const wasSingleTap = this.activeTouches.size === 1 && !this.touchDragMoved && !this.callbacks.isPaused();
        this.activeTouches.delete(evt.pointerId);
        if (this.activeTouches.size < 2) this.lastPinchDist = 0;
        if (wasSingleTap) {
          handleFloorClick(evt.clientX, evt.clientY);
        }
        this.touchDragMoved = false;
      } else if (this.leftDragActive) {
        const wasClick = !this.leftDragMoved && !this.callbacks.isPaused();
        this.leftDragActive = false;
        this.leftDragMoved = false;
        if (wasClick) {
          handleFloorClick(evt.clientX, evt.clientY);
        }
      }
      this.isOrbitDragging = false;
    };
    window.addEventListener('pointerup', endPointer, { signal: sig });
    window.addEventListener('pointercancel', endPointer, { signal: sig });

    // Bắt đầu kéo xoay 360° hoặc bấm sàn/nồi 3D
    this.renderer.domElement.addEventListener(
      'pointerdown',
      (evt) => {
        if (this.callbacks.isPaused()) return;
        this.callbacks.onFirstInteract();
        if (evt.pointerType === 'touch') {
          this.activeTouches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
          this.touchDragStartX = evt.clientX;
          this.touchDragStartY = evt.clientY;
          this.lastOrbitClientX = evt.clientX;
          this.lastOrbitClientY = evt.clientY;
          this.touchDragMoved = false;
          if (this.activeTouches.size >= 2) {
            this.walkTarget = null;
            this.walkTargetRing.visible = false;
          }
          return;
        }
        if (evt.button === 2 || evt.button === 1) {
          this.isOrbitDragging = true;
          this.lastOrbitClientX = evt.clientX;
          this.lastOrbitClientY = evt.clientY;
          return;
        }
        if (evt.button === 0) {
          this.leftDragActive = true;
          this.leftDragMoved = false;
          this.touchDragStartX = evt.clientX;
          this.touchDragStartY = evt.clientY;
          this.lastOrbitClientX = evt.clientX;
          this.lastOrbitClientY = evt.clientY;
        }
      },
      { signal: sig }
    );
  }

  public commandWalkToStation(stationId: StationId): void {
    const st = this.stations.find((s) => s.id === stationId);
    if (!st) return;
    if (!st.unlocked) {
      const meta = STATIONS_META.find((m) => m.id === stationId);
      if (meta) {
        this.callbacks.onToast(`Cần đạt Cấp ${meta.unlockLevel} (hoặc bật Thử 4 Trạm) để mở ${meta.name}.`);
      }
      return;
    }
    this.exitCounterMode();
    const targetX = st.pos.x;
    const targetZ = st.pos.z + 1.35;
    if (Math.hypot(this.chefPos.x - targetX, this.chefPos.z - targetZ) < 0.72) {
      this.pendingAutoInteract = null;
      this.interactWithStation(st);
      return;
    }
    this.pendingAutoInteract = { kind: 'station', id: stationId };
    this.setWalkTarget(targetX, targetZ);
  }

  public commandWalkToTable(tableIndex: number): void {
    const tb = this.tables[tableIndex];
    if (!tb) return;
    this.exitCounterMode();
    const standX = tb.pos.x > 0 ? tb.pos.x - 1.68 : tb.pos.x + 1.68;
    const standZ = tb.pos.z - 0.58;
    if (Math.hypot(this.chefPos.x - standX, this.chefPos.z - standZ) < 0.85) {
      this.pendingAutoInteract = null;
      this.interactWithTable(tb);
      return;
    }
    this.pendingAutoInteract = { kind: 'table', index: tableIndex };
    this.setWalkTarget(standX, standZ);
  }

  public exitCounterMode(): void {
    if (!this.activeCounterStation) return;
    const prev = this.stations.find((s) => s.id === this.activeCounterStation);
    if (prev) {
      if (prev.rig.pourStreamMesh) prev.rig.pourStreamMesh.visible = false;
      if (prev.rig.tongsRig && prev.id === 'noodle') prev.rig.tongsRig.visible = false;
      if (prev.rig.iceScoopRig) prev.rig.iceScoopRig.visible = false;
      prev.scoopKind = 'none';
      prev.scoopT = 0;
      prev.pendingFinish = false;
    }
    this.activeCounterStation = null;
    this.chef.root.visible = !this.firstPersonMode;
    this.lastCounterSig = '';
    this.callbacks.onCounterPrepChanged?.(null);
  }

  public triggerDash(): void {
    if (this.callbacks.isPaused() || this.activeCounterStation) return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    let dx = 0;
    let dz = 0;
    if (this.firstPersonMode) {
      let moveFwd = -this.joyVecZ;
      let moveRight = this.joyVecX;
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) moveFwd += 1;
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) moveFwd -= 1;
      if (this.keysPressed.has('a')) moveRight -= 1;
      if (this.keysPressed.has('d')) moveRight += 1;
      const fx = -Math.sin(this.fpYaw);
      const fz = -Math.cos(this.fpYaw);
      const rx = Math.cos(this.fpYaw);
      const rz = -Math.sin(this.fpYaw);
      dx = rx * moveRight + fx * moveFwd;
      dz = rz * moveRight + fz * moveFwd;
      if (Math.hypot(dx, dz) < 0.05) {
        dx = fx;
        dz = fz;
      }
    } else {
      dx = this.joyVecX;
      dz = this.joyVecZ;
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) dz -= 1;
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) dz += 1;
      if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) dx -= 1;
      if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) dx += 1;
      if (Math.hypot(dx, dz) > 0.05 && Math.abs(this.cameraYawOffset) > 0.001) {
        const cosY = Math.cos(this.cameraYawOffset);
        const sinY = Math.sin(this.cameraYawOffset);
        const rx = dx * cosY + dz * sinY;
        const rz = -dx * sinY + dz * cosY;
        dx = rx;
        dz = rz;
      }
    }
    const mag = Math.hypot(dx, dz);
    if (mag > 0.05) {
      this.dashDirX = dx / mag;
      this.dashDirZ = dz / mag;
    } else {
      this.dashDirX = this.firstPersonMode ? -Math.sin(this.fpYaw) : Math.sin(this.chefYaw);
      this.dashDirZ = this.firstPersonMode ? -Math.cos(this.fpYaw) : Math.cos(this.chefYaw);
    }

    this.dashTimer = 0.2;
    this.dashCooldown = 0.85;
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.chefSquashY = 0.8;
    this.audio.playTapPlop(320, this.panFromX(this.chefPos.x));
    this.platform.triggerHaptic('light');
    for (let i = 0; i < 4; i++) {
      this.spawnSteamPuff(
        this.chefPos.x + (Math.random() - 0.5) * 0.4,
        0.18,
        this.chefPos.z + (Math.random() - 0.5) * 0.4,
        false
      );
    }
  }

  public triggerPrimaryAction(): void {
    if (this.callbacks.isPaused()) return;
    this.callbacks.onFirstInteract();
    if (this.activeCounterStation) {
      this.triggerCounterStep('primary');
      return;
    }
    const near = this.nearbyTarget;
    if (!near) return;
    if (near.kind === 'station') {
      this.interactWithStation(near.st);
    } else if (near.kind === 'serve' || near.kind === 'clean') {
      this.interactWithTable(near.tb);
    } else if (near.kind === 'trash') {
      const burntIdx = this.heldDishes.findIndex((d) => d.isBurnt);
      if (burntIdx >= 0) {
        this.heldDishes.splice(burntIdx, 1);
        this.rebuildHeldMeshes();
        this.audio.playTapPlop(210, this.panFromX(TRASH_POS.x));
        this.spawnFloatingPopupAt(TRASH_POS, 'Đã bỏ món cháy', '#fca5a5');
      }
    } else if (near.kind === 'cat') {
      this.petCalicoCat();
    }
  }

  public triggerCounterStep(action: 'primary' | 'flip' | 'exit' = 'primary'): void {
    if (!this.activeCounterStation) return;
    if (action === 'exit') {
      this.exitCounterMode();
      return;
    }
    const st = this.stations.find((s) => s.id === this.activeCounterStation);
    if (!st) {
      this.exitCounterMode();
      return;
    }
    const bonuses = this.bonuses;
    const pan = this.panFromX(st.pos.x);
    const save = this.callbacks.getSave();
    const isHeatStation = st.id === 'grill' || st.id === 'fryer';

    // Châm nước dùng / Thêm than hồng khi bếp sắp cạn (không áp dụng trong Zen Mode)
    if ((st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15) {
      st.fuel = 100;
      st.refillAnimT = 0.8;
      this.fpRig.triggerSwing();
      if (st.id === 'noodle') {
        this.audio.playBrothPour(pan);
        this.spawnSteamPuff(st.pos.x - 0.35, 1.56, st.pos.z - 0.05, false);
        this.spawnSteamPuff(st.pos.x + 0.35, 1.56, st.pos.z - 0.05, false);
        this.spawnFloatingPopupAt(st.pos, '+3 Xu · Đầy nồi', '#fde68a');
        this.callbacks.onKitchenBonus?.(3, 4, 'Đã châm đầy nồi nước dùng nóng hổi!');
      } else {
        this.audio.playCharcoalSizzle(pan);
        this.spawnSparkBurst(st.pos.x, 1.45, st.pos.z, 10, 0xfb923c);
        this.spawnFloatingPopupAt(st.pos, '+3 Xu · Than rực', '#fdba74');
        this.callbacks.onKitchenBonus?.(3, 4, 'Đã thêm than hồng — vỉ nướng lại rực lửa!');
      }
      this.platform.triggerHaptic('medium');
      this.emitCounterPrepState();
      return;
    }

    if (!isHeatStation) {
      const maxCarry = this.getMaxCarry();
      if (this.heldDishes.length >= maxCarry) {
        this.callbacks.onToast('Khay trên tay đã đầy — hãy giao bớt món trước.');
        this.exitCounterMode();
        return;
      }
      if (!st.cooking) {
        st.cooking = true;
        st.progress = 0;
        st.prepStep = 0;
        const visual = this.getRequestedDishVisual(st.id);
        st.recipe = visual.recipe;
        st.cookingDishLabel = visual.label;
        st.cookingColor = visual.color;
      }
      if (st.pendingFinish) return;
      if (st.scoopKind !== 'none' && st.scoopT > 0 && st.scoopT < 1) return;

      const nextStep = Math.min(3, st.prepStep + 1) as 1 | 2 | 3;
      st.prepStep = nextStep;
      st.progress = Math.round((nextStep / 3) * 100);
      this.foodBounceTimer = 0.28;
      this.fpRig.triggerSwing();
      this.clearGroup(st.rig.activeFoodAnchor);
      st.rig.activeFoodAnchor.add(createDish3D(st.id, this.pbr, st.cookingColor, false, nextStep, st.recipe));

      if (st.id === 'noodle') {
        if (nextStep === 1) {
          st.scoopKind = 'strainer';
          st.scoopT = 0.01;
          this.audio.playTapPlop(440, pan);
        } else if (nextStep === 2) {
          st.scoopKind = 'ladle';
          st.scoopT = 0.01;
          if (st.rig.ladleRig) {
            const liq = st.rig.ladleRig.getObjectByName('ladle-liquid') as THREE.Mesh | undefined;
            if (liq) {
              (liq.material as THREE.MeshStandardMaterial).color.setHex(st.cookingColor);
              liq.visible = true;
            }
          }
          if (st.rig.pourStreamMesh) {
            (st.rig.pourStreamMesh.material as THREE.MeshBasicMaterial).color.setHex(st.cookingColor);
          }
          this.audio.playBrothPour(pan);
          this.spawnSteamPuff(st.pos.x + 0.18, 1.48, st.pos.z + 0.44, false);
        } else {
          st.scoopKind = 'tongs';
          st.scoopT = 0.01;
          st.pendingFinish = true;
          this.audio.playBowlClink(pan);
        }
      } else {
        if (nextStep === 1) {
          const ice = st.recipe.station === 'drink' && st.recipe.hasIce;
          st.scoopKind = ice ? 'ice' : 'none';
          st.scoopT = ice ? 0.01 : 0;
          if (ice) this.audio.playIceClink(pan);
          else this.audio.playTapPlop(420, pan);
        } else if (nextStep === 2) {
          st.scoopKind = 'pour_drink';
          st.scoopT = 0.01;
          if (st.rig.pourStreamMesh) {
            (st.rig.pourStreamMesh.material as THREE.MeshBasicMaterial).color.setHex(st.cookingColor);
          }
          this.audio.playBrothPour(pan);
        } else {
          st.scoopKind = 'seal';
          st.scoopT = 0.01;
          st.pendingFinish = true;
          this.audio.playCupSealClack(pan);
        }
      }
      this.platform.triggerHaptic(nextStep === 3 ? 'success' : 'light');
      this.emitCounterPrepState();
      return;
    }

    // Trạm nhiệt: Grill & Fryer
    if (!st.cooking) {
      st.cooking = true;
      st.progress = 0;
      st.flipped = false;
      st.flipAnimT = 0;
      st.goldenNotified = false;
      st.burntVisualApplied = false;
      st.autoHeld = false;
      const visual = this.getRequestedDishVisual(st.id);
      st.recipe = visual.recipe;
      st.cookingDishLabel = visual.label;
      st.cookingColor = visual.color;
      this.clearGroup(st.rig.activeFoodAnchor);
      st.rig.activeFoodAnchor.add(createDish3D(st.id, this.pbr, visual.color, false, 3, st.recipe));
      this.foodBounceTimer = 0.24;
      this.fpRig.triggerSwing();
      if (st.id === 'grill') this.audio.playCharcoalSizzle(pan);
      else this.audio.playDeepFryCrackle(pan);
      this.platform.triggerHaptic('medium');
      this.emitCounterPrepState();
      return;
    }

    if (
      st.id === 'grill' &&
      !st.flipped &&
      (action === 'flip' || (st.progress >= 28 && st.progress < 68))
    ) {
      st.flipped = true;
      st.flipAnimT = 1.0;
      st.scoopKind = 'brush';
      st.scoopT = 0.01;
      this.foodBounceTimer = 0.3;
      this.fpRig.triggerSwing();
      this.audio.playSauceBrush(pan);
      this.spawnSparkBurst(st.pos.x, 1.5, st.pos.z, 7, 0xfbbf24);
      this.spawnFloatingPopupAt(st.pos, 'Đã lật mặt', '#fde68a');
      this.platform.triggerHaptic('medium');
      this.emitCounterPrepState();
      return;
    }

    const idealMin = st.id === 'grill' ? 68 : 70;
    const idealMax = st.id === 'grill' ? 88 : 90;
    const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
    const canGrab = heatEval.status === 'golden' || heatEval.status === 'burnt' || st.autoHeld || st.progress >= 55;
    if (!canGrab && this.heatHintCooldown === 0) {
      this.heatHintCooldown = 1.2;
      this.callbacks.onToast(st.id === 'grill' && !st.flipped
        ? 'Chờ mặt dưới se lại rồi lật ở 28–67%.'
        : 'Chờ thêm chút, nghe tiếng chuông rồi lấy món.');
    }
    if (canGrab && this.heldDishes.length >= this.getMaxCarry()) {
      this.callbacks.onToast('Khay đầy rồi, giao bớt món nhé.');
      return;
    }
    if (canGrab) {
      const finished: HeldDishItem = {
        station: st.id,
        dishLabel: st.cookingDishLabel,
        prepared: finishRecipe(st.recipe, st.progress, st.flipped),
        isGolden: heatEval.status === 'golden' && (st.id !== 'grill' || st.flipped),
        isBurnt: heatEval.status === 'burnt',
        variantColor: st.cookingColor
      };
      st.cooking = false;
      st.progress = 0;
      st.flipped = false;
      st.autoHeld = false;
      if (st.id === 'grill' && !save.zenMode) {
        st.fuel = Math.max(0, st.fuel - 25);
      }
      this.fpRig.triggerSwing();
      this.clearGroup(st.rig.activeFoodAnchor);
      this.audio.playTapPlop(heatEval.status === 'burnt' ? 220 : 720, pan);
      this.platform.triggerHaptic(heatEval.status === 'golden' ? 'success' : 'light');
      this.deliverOrCarryFinishedDish(st, finished);
      this.exitCounterMode();
    }
  }

  private findWaitingBarTableFor(stationId: StationId): TableRuntimeState | null {
    for (let i = 0; i < Math.min(2, this.tables.length); i++) {
      const tb = this.tables[i]!;
      if (tb.phase !== 'seated' || !tb.order) continue;
      const hasSlot = tb.order.items.some(
        (it, idx) => !tb.fulfilledSlots[idx] && it.station === stationId
      );
      if (hasSlot) return tb;
    }
    return null;
  }

  private deliverOrCarryFinishedDish(st: StationRuntimeState, dish: HeldDishItem): void {
    const barTb = !this.firstPersonMode && !dish.isBurnt ? this.tables.slice(0, 2).find((tb) =>
      tb.phase === 'seated' && tb.order?.items.some((item, i) =>
        !tb.fulfilledSlots[i] && scoreSingleDish(dish.prepared, item) === 100)) : null;
    if (barTb && Math.abs(barTb.pos.x - st.pos.x) < 4.5 && this.activeCounterStation === st.id && !this.firstPersonMode) {
      // Đẩy trượt thẳng món nóng hổi từ Quầy Bếp sang bàn Quầy Bar đối diện!
      const startWorld = new THREE.Vector3(st.pos.x, 1.38, st.pos.z + 0.35);
      this.spawnFlyingDish(dish, startWorld, new THREE.Vector3(barTb.pos.x, 1.05, barTb.pos.z), 0.32, 0.36);
      this.applyDishToTable(barTb, dish);
      return;
    }

    if (this.heldDishes.length < this.getMaxCarry()) {
      this.heldDishes.push(dish);
      this.rebuildHeldMeshes();
      this.chefSquashY = 1.15;
      this.spawnFloatingPopupAt(
        st.pos,
        dish.isGolden
          ? `${dish.dishLabel} vàng giòn`
          : dish.isBurnt
            ? 'Hơi quá lửa'
            : `${dish.dishLabel} sẵn sàng`,
        dish.isBurnt ? '#fca5a5' : '#86efac'
      );
    } else {
      this.callbacks.onToast('Khay trên tay đã đầy — không thể gắp thêm.');
    }
  }

  private openCounterMode(st: StationRuntimeState): void {
    this.walkTarget = null;
    this.walkWaypoints = [];
    this.pendingAutoInteract = null;
    this.walkTargetRing.visible = false;
    this.activeCounterStation = st.id;
    this.chefPos.set(st.pos.x, 0, st.pos.z + 1.35);
    this.chef.root.position.copy(this.chefPos);
    this.chefYaw = Math.PI;
    this.chef.root.rotation.y = this.chefYaw;
    this.emitCounterPrepState();
  }

  private interactWithStation(st: StationRuntimeState): void {
    if (!st.unlocked) return;
    const isHeatStation = st.id === 'grill' || st.id === 'fryer';
    if (isHeatStation && st.cooking && !this.firstPersonMode) {
      const bonuses = this.bonuses;
      const idealMin = st.id === 'grill' ? 68 : 70;
      const idealMax = st.id === 'grill' ? 88 : 90;
      const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
      if (
        (heatEval.status === 'golden' || heatEval.status === 'burnt' || st.autoHeld) &&
        this.heldDishes.length < this.getMaxCarry()
      ) {
        const dish: HeldDishItem = {
          station: st.id,
          dishLabel: st.cookingDishLabel,
          prepared: finishRecipe(st.recipe, st.progress, st.flipped),
          isGolden: heatEval.status === 'golden' && (st.id !== 'grill' || st.flipped),
          isBurnt: heatEval.status === 'burnt',
          variantColor: st.cookingColor
        };
        st.cooking = false;
        st.progress = 0;
        st.flipped = false;
        st.autoHeld = false;
        this.clearGroup(st.rig.activeFoodAnchor);
        this.audio.playTapPlop(heatEval.status === 'burnt' ? 220 : 720, this.panFromX(st.pos.x));
        this.platform.triggerHaptic(heatEval.status === 'golden' ? 'success' : 'light');
        this.deliverOrCarryFinishedDish(st, dish);
        return;
      }
    }
    if (this.firstPersonMode) {
      // Nhập vai: tương tác trực tiếp vào trạm đang nhìn, KHÔNG lật hay giành xoay camera!
      this.triggerCounterStepForStation(st, 'primary');
      return;
    }
    this.openCounterMode(st);
  }

  private triggerCounterStepForStation(st: StationRuntimeState, action: 'primary' | 'flip' | 'exit' = 'primary'): void {
    const prevActive = this.activeCounterStation;
    this.activeCounterStation = st.id;
    this.triggerCounterStep(action);
    if (this.firstPersonMode) {
      this.activeCounterStation = prevActive;
    }
  }

  private applyDishToTable(tb: TableRuntimeState, dish: HeldDishItem): boolean {
    if (tb.phase !== 'seated' || !tb.order || !tb.customerRig) return false;
    const slotIdx = bestSlot(dish.prepared, tb.order.items, tb.fulfilledSlots);
    if (slotIdx < 0) return false;
    tb.fulfilledSlots[slotIdx] = true;
    tb.delivered.push(dish.prepared);
    const dishMesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
    const dCount = tb.rig.dishAnchor.children.length;
    dishMesh.position.set((dCount % 2) * 0.44 - 0.14, 0, Math.floor(dCount / 2) * 0.34 - 0.12);
    dishMesh.scale.setScalar(0.84);
    tb.rig.dishAnchor.add(dishMesh);

    this.audio.playBowlClink(this.panFromX(tb.pos.x));
    this.platform.triggerHaptic('medium');

    if (dish.station !== 'drink') this.spawnSteamPuff(tb.pos.x, 1.12, tb.pos.z, false);
    if (!this.reducedMotion && this.callbacks.getSave().perfPreset !== 'low') {
      this.cameraShake = 0.055;
    }

    if (tb.fulfilledSlots.every(Boolean)) {
      tb.phase = 'eating';
      tb.eatTimer = 2.4;
      tb.customerRig.chopsticksGroup.visible = true;
      const order = tb.order;
      const save = this.callbacks.getSave();
      const result = evaluateTrayAgainstOrder(tb.delivered, order, save.ownedUpgrades);
      tb.pendingOutcome = {
        ...result, order, worldX: tb.pos.x,
        patienceRatio01: order.remainingPatienceSec / Math.max(1, order.maxPatienceSec)
      };
      const profile = CUSTOMERS_STORY_CONFIG.find((p) => p.id === order.customerId);
      if (profile) {
        const visits = save.customerVisits[profile.id] ?? 0;
        const line = dish.isBurnt ? 'Hơi khét rồi, lần sau bớt lửa nhé.'
          : !result.isPass ? 'Hình như món này khác với lúc gọi…'
          : result.accuracyScore < 90 ? 'Vị hôm nay hơi khác một chút.'
          : happyLine(profile, order, visits);
        this.callbacks.onCustomerWhisper?.(profile.name, profile.roleTitle, line);
      }
      this.spawnFloatingPopupAt(tb.pos, result.accuracyScore + '%', result.isPass ? '#fde68a' : '#fca5a5');
    }
    return true;
  }

  private interactWithTable(tb: TableRuntimeState): void {
    if (tb.phase === 'needs_clean') {
      this.chefWorkPose = 'cleaning';
      this.chefSquashY = 0.88;
      tb.cleanProgress = 1;
      this.completeTableCleanup(tb);
      return;
    }
    if (tb.phase === 'seated' && tb.order && this.heldDishes.length > 0) {
      let deliveredAny = false;
      const startPos = new THREE.Vector3(this.chefPos.x, 1.05, this.chefPos.z);
      for (let slotIdx = 0; slotIdx < tb.order.items.length; slotIdx++) {
        if (tb.fulfilledSlots[slotIdx]) continue;
        const req = tb.order.items[slotIdx]!;
        let heldIdx = -1;
        let bestScore = -1;
        for (let hi = 0; hi < this.heldDishes.length; hi++) {
          const cand = this.heldDishes[hi]!;
          if (cand.station !== req.station) continue;
          const rank = scoreSingleDish(cand.prepared, req);
          if (rank > bestScore) {
            bestScore = rank;
            heldIdx = hi;
          }
        }
        if (heldIdx >= 0) {
          const dish = this.heldDishes.splice(heldIdx, 1)[0]!;
          const endPos = new THREE.Vector3(tb.pos.x, 1.02, tb.pos.z);
          this.spawnFlyingDish(dish, startPos, endPos, 0.26, 0.55);
          this.applyDishToTable(tb, dish);
          deliveredAny = true;
        }
      }
      if (deliveredAny) {
        this.rebuildHeldMeshes();
        this.chefSquashY = 0.88;
      }
    }
  }

  private petCalicoCat(): void {
    if (this.catPetCooldown > 0) return;
    if (!this.callbacks.getSave().ownedUpgrades.includes('calico_cat')) return;
    this.catPetCooldown = 3.2;
    const catPos = this.envFx.catLivePos;
    this.audio.playCatPurr(this.panFromX(catPos.x));
    this.platform.triggerHaptic('light');
    this.spawnSparkBurst(catPos.x, catPos.y + 0.45, catPos.z, 5, 0xf9a8d4);
    this.spawnFloatingPopupAt(catPos, 'Meo~ Ấm quá', '#f9a8d4');
  }

  private spawnFlyingDish(
    dish: HeldDishItem,
    start: THREE.Vector3,
    end: THREE.Vector3,
    duration = 0.26,
    arcHeight = 0.52,
    onArrive?: () => void
  ): void {
    const mesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
    mesh.scale.setScalar(0.78);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.flyingDishes.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      t: 0,
      duration,
      arcHeight,
      onArrive
    });
  }

  private buildTableEntryWaypoints(tb: TableRuntimeState): THREE.Vector3[] {
    const laneZ = tb.pos.z + 1.12;
    const floorY = tb.pos.z > 4.8 ? -0.04 : 0;
    return [
      new THREE.Vector3(0, -0.06, 8.8),
      new THREE.Vector3(0, -0.04, 7.15),
      new THREE.Vector3(0, floorY, Math.min(7.15, laneZ)),
      new THREE.Vector3(tb.rig.seatPos.x, floorY, Math.min(7.15, laneZ)),
      tb.rig.seatPos.clone()
    ];
  }

  private buildTableExitWaypoints(startPos: THREE.Vector3): THREE.Vector3[] {
    const aisleX = startPos.x >= 0 ? 0.6 : -0.6;
    const floorY = startPos.z > 4.8 ? -0.04 : 0;
    return [
      new THREE.Vector3(startPos.x, floorY, Math.min(7.2, startPos.z + 0.55)),
      new THREE.Vector3(aisleX, floorY, Math.min(7.2, startPos.z + 0.55)),
      new THREE.Vector3(aisleX, -0.04, 7.6),
      new THREE.Vector3(aisleX * 1.4, -0.06, 13.8)
    ];
  }

  private resolveTableCollision(x: number, z: number): { x: number; z: number } {
    let fx = Math.max(-7.35, Math.min(7.35, x));
    let fz = Math.max(-2.35, Math.min(6.75, z));
    for (const tb of this.tables) {
      const dx = fx - tb.pos.x;
      const dz = fz - tb.pos.z;
      const overlapX = TABLE_COLLIDE_HALF_W - Math.abs(dx);
      const overlapZ = TABLE_COLLIDE_HALF_D - Math.abs(dz);
      if (overlapX > 0 && overlapZ > 0) {
        if (overlapX < overlapZ) {
          fx += dx >= 0 ? overlapX : -overlapX;
        } else {
          fz += dz >= 0 ? overlapZ : -overlapZ;
        }
      }
    }
    return {
      x: Math.max(-7.35, Math.min(7.35, fx)),
      z: Math.max(-2.35, Math.min(6.75, fz))
    };
  }

  private setWalkTarget(x: number, z: number): void {
    const safe = this.resolveTableCollision(x, z);
    const fy = safe.z > 4.8 ? -0.04 : 0;
    const endVec = new THREE.Vector3(safe.x, fy, safe.z);
    // Waypoint dẫn đường qua hành lang giữa quán nếu đi vòng giữa các dãy bàn (không cọ/kẹt cạnh bàn!)
    this.walkWaypoints = [];
    if (
      Math.abs(this.chefPos.x) > 2.6 &&
      Math.abs(safe.x) > 2.6 &&
      Math.abs(safe.z - this.chefPos.z) > 1.7
    ) {
      const aisleX = this.chefPos.x > 0 ? 1.9 : -1.9;
      this.walkWaypoints.push(
        new THREE.Vector3(aisleX, this.chefPos.z > 4.8 ? -0.04 : 0, this.chefPos.z),
        new THREE.Vector3(aisleX, fy, safe.z)
      );
    }
    this.walkTarget = endVec;
    this.walkTargetRing.position.set(safe.x, safe.z > 4.8 ? -0.01 : 0.03, safe.z);
    this.walkTargetRing.visible = true;

  }

  private spawnSteamPuff(x: number, y: number, z: number, darkSmoke = false): void {
    const save = this.callbacks.getSave();
    if (!save.weatherFx && save.perfPreset === 'low') return;
    this.envFx.spawnSteamPuff(x, y, z, darkSmoke);
  }

  private spawnSparkBurst(x: number, y: number, z: number, count: number, colorHex = 0xffcf6e): void {
    const save = this.callbacks.getSave();
    if (!save.weatherFx && save.perfPreset === 'low') return;
    const actual = save.perfPreset === 'low' ? Math.max(1, Math.floor(count * 0.4)) : count;
    this.envFx.spawnSparkBurst(x, y, z, actual, colorHex);
  }

  public spawnFloatingPopupAt(worldPos: THREE.Vector3, text: string, color = '#f6d186'): void {
    const screen = this.projectToScreen(worldPos.x, worldPos.y + 1.68, worldPos.z);
    if (!screen) return;
    const el = document.createElement('div');
    el.className = 'world-float-popup';
    el.textContent = text;
    el.style.left = `${screen.x}px`;
    el.style.top = `${screen.y}px`;
    el.style.color = color;
    this.overlayLayer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1250);
  }

  private disposeObject3D(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !obj.geometry.userData['shared']) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) {
            if (!m.userData['shared']) m.dispose();
          }
        } else if (obj.material instanceof THREE.Material && !obj.material.userData['shared']) {
          obj.material.dispose();
        }
      }
    });
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0]!;
      g.remove(child);
      this.disposeObject3D(child);
    }
  }

  private rebuildHeldMeshes(): void {
    const anchor = this.chef.heldAnchor;
    // Giữ lại 3 child đầu là đế & viền khay gỗ sơn mài trên tay đầu bếp
    while (anchor.children.length > 3) {
      const child = anchor.children[3]!;
      anchor.remove(child);
      this.disposeObject3D(child);
    }
    while (this.fpRig.trayGroup.children.length > 3) {
      const child = this.fpRig.trayGroup.children[3]!;
      this.fpRig.trayGroup.remove(child);
      this.disposeObject3D(child);
    }
    this.heldDishes.forEach((dish, idx) => {
      const offsetX = this.heldDishes.length === 1 ? 0 : (idx - (this.heldDishes.length - 1) * 0.5) * 0.34;
      const mesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
      mesh.position.set(offsetX, 0.03, 0);
      mesh.scale.setScalar(0.8);
      anchor.add(mesh);

      const fpMesh = createDish3D(dish.station, this.pbr, dish.variantColor, dish.isBurnt, 3, dish.prepared);
      fpMesh.position.set(offsetX, 0.03, 0);
      fpMesh.scale.setScalar(0.82);
      this.fpRig.trayGroup.add(fpMesh);
    });
    this.callbacks.onHeldChanged(this.heldDishes, this.getMaxCarry());
  }

  private loop(nowMs: number): void {
    if (this.disposed) return;
    requestAnimationFrame(this.nextFrame);

    if (typeof document !== 'undefined' && document.hidden) {
      this.lastRafMs = nowMs;
      return;
    }

    const save = this.callbacks.getSave();
    const intervalMs = 1000 / (save.fpsCap === 30 ? 30 : 60);
    if (nowMs + 0.5 < this.nextFrameMs) return;
    // Giữ nhịp trên màn hình 90/120/144 Hz, không chạy bù sau khi treo tab.
    this.nextFrameMs = Math.max(this.nextFrameMs + intervalMs, nowMs + intervalMs * 0.25);
    const rawDt = Math.max(0, (nowMs - this.lastRafMs) / 1000);
    this.lastRafMs = nowMs;
    const dt = clampDeltaTime(rawDt);

    this.fpsSamples += 1;
    this.fpsClockSec += rawDt;
    if (this.fpsClockSec >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsClockSec);
      this.fpsSamples = 0;
      this.fpsClockSec = 0;
      const fpsEl = document.getElementById('fps-hud-badge');
      if (fpsEl) {
        fpsEl.style.display = save.showFpsHud ? 'inline-flex' : 'none';
        if (save.showFpsHud) {
          fpsEl.textContent = `${this.currentFps} FPS · ${save.dprCap}x`;
        }
      }
    }

    this.timeSec += dt;
    this.introProgress = Math.min(1, this.introProgress + dt * 0.85);

    if (!this.callbacks.isPaused()) {
      this.chefWorkPose = 'idle';
      this.updateChefMovement(dt);
      this.updateStations(dt, save);
      this.updateCustomersAndTables(dt, save);
      this.updateBusserHelper(dt);
      this.updateFlyingDishes(dt);
      this.updateNearbyPrompt();
      this.applyChefWorkGesture();
      if (this.activeCounterStation) {
        this.emitCounterPrepState();
      }
    }

    this.updateEnvironmentAndFx(dt, save);
    this.updateCameraFollow(dt);

    if (this.usePostFx) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    if (nowMs >= this.overlayDueMs) {
      this.overlayDueMs = nowMs + (save.perfPreset === 'low' ? 49 : 32);
      this.syncWorldHtmlOverlays(save);
    }
  }

  private updateChefMovement(dt: number): void {
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 0.28);
    if (this.foodBounceTimer > 0) this.foodBounceTimer = Math.max(0, this.foodBounceTimer - dt);

    // Đàn hồi Squash & Stretch về tỷ lệ chuẩn (1,1,1)
    this.chefSquashY += (1 - this.chefSquashY) * Math.min(1, dt * 14);
    const invXZ = 1 / Math.sqrt(Math.max(0.6, this.chefSquashY));
    this.chef.bodyGroup.scale.set(invXZ, this.chefSquashY, invXZ);

    if (this.activeCounterStation) {
      this.chefMoving = false;
      this.prevChefVelX = 0;
      this.prevChefVelZ = 0;
      this.traySwayX *= 0.85;
      this.traySwayZ *= 0.85;
      this.chef.heldAnchor.rotation.set(this.traySwayZ, 0, this.traySwayX);
      return;
    }

    let moveX = 0;
    let moveZ = 0;
    if (this.firstPersonMode) {
      // Di chuyển chuẩn FPS (W luôn tiến thẳng vào tâm ngắm, A/D bước ngang trái/phải!)
      let moveFwd = -this.joyVecZ;
      let moveRight = this.joyVecX;
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) moveFwd += 1;
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) moveFwd -= 1;
      if (this.keysPressed.has('a')) moveRight -= 1;
      if (this.keysPressed.has('d')) moveRight += 1;

      const fwdX = -Math.sin(this.fpYaw);
      const fwdZ = -Math.cos(this.fpYaw);
      const rightX = Math.cos(this.fpYaw);
      const rightZ = -Math.sin(this.fpYaw);
      moveX = rightX * moveRight + fwdX * moveFwd;
      moveZ = rightZ * moveRight + fwdZ * moveFwd;
    } else {
      moveX = this.joyVecX;
      moveZ = this.joyVecZ;
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) moveZ -= 1;
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) moveZ += 1;
      if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) moveX -= 1;
      if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) moveX += 1;

      // Đồng bộ hướng di chuyển WASD/Joystick theo góc xoay ngang hiện tại của camera Toàn Cảnh!
      if (Math.hypot(moveX, moveZ) > 0.05 && Math.abs(this.cameraYawOffset) > 0.001) {
        const cosY = Math.cos(this.cameraYawOffset);
        const sinY = Math.sin(this.cameraYawOffset);
        const rotX = moveX * cosY + moveZ * sinY;
        const rotZ = -moveX * sinY + moveZ * cosY;
        moveX = rotX;
        moveZ = rotZ;
      }
    }

    let speed = 6.4;
    if (this.dashTimer > 0) {
      moveX = this.dashDirX;
      moveZ = this.dashDirZ;
      speed = 14.2;
    } else if (Math.hypot(moveX, moveZ) < 0.05 && (this.walkWaypoints.length > 0 || this.walkTarget)) {
      const activeGoal = this.walkWaypoints.length > 0 ? this.walkWaypoints[0]! : this.walkTarget!;
      const dx = activeGoal.x - this.chefPos.x;
      const dz = activeGoal.z - this.chefPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.18) {
        if (this.walkWaypoints.length > 0) {
          this.walkWaypoints.shift();
        } else {
          this.walkTarget = null;
          this.walkTargetRing.visible = false;
          const pending = this.pendingAutoInteract;
          this.pendingAutoInteract = null;
          if (pending) {
            if (pending.kind === 'station') {
              const st = this.stations.find((s) => s.id === pending.id);
              if (st) this.interactWithStation(st);
            } else if (pending.kind === 'table') {
              const tb = this.tables[pending.index];
              if (tb) this.interactWithTable(tb);
            } else if (pending.kind === 'trash') {
              const burntIdx = this.heldDishes.findIndex((d) => d.isBurnt);
              if (burntIdx >= 0) {
                this.heldDishes.splice(burntIdx, 1);
                this.rebuildHeldMeshes();
                this.audio.playTapPlop(210, this.panFromX(TRASH_POS.x));
                this.spawnFloatingPopupAt(TRASH_POS, 'Đã bỏ món cháy', '#fca5a5');
              }
            } else if (pending.kind === 'cat') {
              this.petCalicoCat();
            }
          }
        }
      } else {
        moveX = dx / dist;
        moveZ = dz / dist;
      }
    }

    // Chớp mắt tự nhiên cho đầu bếp
    const blinkCycle = this.timeSec % 4.1;
    this.chef.eyesGroup.scale.y = blinkCycle > 3.98 ? 0.12 : 1.0;

    const mag = Math.hypot(moveX, moveZ);
    this.chefMoving = mag > 0.05;
    let curVx = 0;
    let curVz = 0;
    if (this.chefMoving) {
      const nx = moveX / Math.max(1, mag);
      const nz = moveZ / Math.max(1, mag);
      curVx = nx * speed;
      curVz = nz * speed;
      const resolved = this.resolveTableCollision(this.chefPos.x + curVx * dt, this.chefPos.z + curVz * dt);
      this.chefPos.x = resolved.x;
      this.chefPos.z = resolved.z;
      this.chefPos.y = resolved.z > 4.8 ? -0.04 : 0;
      this.chef.root.position.copy(this.chefPos);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.chefYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.chefYaw += diff * Math.min(1, dt * 15);
      this.chef.root.rotation.y = this.chefYaw;

      this.walkAnimTime += dt * (this.dashTimer > 0 ? 22 : 13);
      this.chef.bodyGroup.position.y = Math.abs(Math.sin(this.walkAnimTime)) * 0.09;
      this.chef.bodyGroup.rotation.x = this.dashTimer > 0 ? 0.24 : 0.09;
      this.chef.leftLegPivot.rotation.x = Math.sin(this.walkAnimTime) * 0.65;
      this.chef.rightLegPivot.rotation.x = -Math.sin(this.walkAnimTime) * 0.65;
      this.chef.rightArmPivot.rotation.z *= 0.78;

      if (this.heldDishes.length === 0) {
        this.chef.leftArmPivot.rotation.x = Math.sin(this.walkAnimTime) * 0.45;
        this.chef.rightArmPivot.rotation.x = -Math.sin(this.walkAnimTime) * 0.45;
      } else {
        this.chef.leftArmPivot.rotation.x = -1.05;
        this.chef.rightArmPivot.rotation.x = -1.05;
      }

      if (this.dashTimer <= 0) {
        this.footstepCooldown -= dt;
        if (this.footstepCooldown <= 0) {
          this.audio.playFootstep(this.panFromX(this.chefPos.x));
          this.footstepCooldown = 0.34;
        }
      }
    } else {
      this.chef.bodyGroup.position.y = Math.sin(this.timeSec * 2.5) * 0.014;
      this.chef.bodyGroup.rotation.x *= 0.84;
      this.chef.leftLegPivot.rotation.x *= 0.84;
      this.chef.rightLegPivot.rotation.x *= 0.84;
      const armRest = this.heldDishes.length > 0 ? -1.05 : -0.18;
      this.chef.leftArmPivot.rotation.x += (armRest - this.chef.leftArmPivot.rotation.x) * Math.min(1, dt * 10);
      this.chef.rightArmPivot.rotation.x += (armRest - this.chef.rightArmPivot.rotation.x) * Math.min(1, dt * 10);
    }

    // Quán tính khay bưng món lắc lư tự nhiên theo gia tốc đổi hướng!
    const accX = curVx - this.prevChefVelX;
    const accZ = curVz - this.prevChefVelZ;
    this.prevChefVelX = curVx;
    this.prevChefVelZ = curVz;
    const swayGain = this.heldDishes.length > 0 ? 0.025 : 0.008;
    const targetSwayX = Math.max(-0.18, Math.min(0.18, -accX * swayGain));
    const targetSwayZ = Math.max(-0.14, Math.min(0.14, accZ * swayGain));
    this.traySwayX += (targetSwayX - this.traySwayX) * Math.min(1, dt * 10);
    this.traySwayZ += (targetSwayZ - this.traySwayZ) * Math.min(1, dt * 10);
    this.chef.heldAnchor.rotation.set(this.traySwayZ, 0, this.traySwayX);

    if (this.catPetCooldown > 0) this.catPetCooldown = Math.max(0, this.catPetCooldown - dt);
  }

  private applyChefWorkGesture(): void {
    if (this.chefMoving || this.heldDishes.length > 0) return;
    if (this.chefWorkPose === 'cooking') {
      // Cử chỉ đảo muôi / pha chế sinh động khi đứng nấu
      this.chef.rightArmPivot.rotation.x = -0.78 + Math.sin(this.timeSec * 11) * 0.24;
      this.chef.rightArmPivot.rotation.z = Math.cos(this.timeSec * 11) * 0.14;
    } else if (this.chefWorkPose === 'cleaning') {
      // Cử chỉ lau bàn dọn bát gom xu nhanh gọn
      this.chef.rightArmPivot.rotation.x = -0.82;
      this.chef.rightArmPivot.rotation.z = Math.sin(this.timeSec * 14) * 0.34;
    } else {
      this.chef.rightArmPivot.rotation.z *= 0.85;
    }
  }

  private updateStations(dt: number, save: SaveDataV1): void {
    const bonuses = this.bonuses;
    this.heatHintCooldown = Math.max(0, this.heatHintCooldown - dt);
    if (this.fullHandsToastCooldown > 0) {
      this.fullHandsToastCooldown = Math.max(0, this.fullHandsToastCooldown - dt);
    }

    // Luôn có hơi nóng bốc dịu tự nhiên từ nồi phở/mì sôi & than hồng ngay cả khi nhàn rỗi
    this.ambientSteamClock += dt;
    if (this.ambientSteamClock >= 0.45) {
      this.ambientSteamClock = 0;
      const noodleSt = this.stations[0];
      if (noodleSt && noodleSt.unlocked) {
        this.spawnSteamPuff(noodleSt.pos.x - 0.42, 1.56, noodleSt.pos.z - 0.12, false);
      }
      const grillSt = this.stations[1];
      if (grillSt && grillSt.unlocked && save.perfPreset !== 'low') {
        this.spawnSparkBurst(grillSt.pos.x, 1.38, grillSt.pos.z, 1, 0xff7b29);
      }
    }

    for (const st of this.stations) {
      if (!st.unlocked) continue;
      const dist = Math.hypot(this.chefPos.x - st.pos.x, this.chefPos.z - (st.pos.z + 1.15));
      const isNear = dist < 1.45;
      const ringMat = st.rig.highlightRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = isNear ? 0.56 : 0.16;

      if (st.refillAnimT > 0) {
        st.refillAnimT = Math.max(0, st.refillAnimT - dt);
      }
      if (st.rig.coalMesh) {
        const cm = st.rig.coalMesh.material as THREE.MeshStandardMaterial;
        const lowFuel = !save.zenMode && st.fuel <= 15;
        const baseGlow = lowFuel ? 0.42 : st.cooking ? 1.85 : 1.25;
        cm.emissiveIntensity = baseGlow + Math.sin(this.timeSec * 6.5) * (lowFuel ? 0.08 : 0.25);
      }

      const isHeatStation = st.id === 'grill' || st.id === 'fryer';

      // Hiệu ứng nảy đàn hồi & lật xiên thịt 3D trên mặt bếp khi thao tác Counter POV
      if (st.id === this.activeCounterStation && this.foodBounceTimer > 0) {
        const bounce = 1 + Math.sin((this.foodBounceTimer / 0.28) * Math.PI) * 0.24;
        st.rig.activeFoodAnchor.scale.set(bounce, 1 / Math.sqrt(bounce), bounce);
      } else {
        st.rig.activeFoodAnchor.scale.lerp(this.tmpOneVec, Math.min(1, dt * 12));
      }
      if (st.flipAnimT > 0) {
        st.flipAnimT = Math.max(0, st.flipAnimT - dt * 3.4);
        st.rig.activeFoodAnchor.rotation.z = (1 - st.flipAnimT) * Math.PI;
        st.rig.activeFoodAnchor.position.y = 1.35 + Math.sin(st.flipAnimT * Math.PI) * 0.32;
      } else if (st.id === 'grill') {
        st.rig.activeFoodAnchor.rotation.z = st.flipped ? Math.PI : 0;
        st.rig.activeFoodAnchor.position.y = 1.35;
      }

      // Hoạt ảnh dụng cụ múc đồ ăn 3D vật lý (vợt trụng mì, muôi chan nước dùng, đũa gắp, chổi sốt, xúc đá, rót trà, dập nắp)
      if (st.scoopKind !== 'none') {
        const speed = st.scoopKind === 'ladle' || st.scoopKind === 'pour_drink' ? 1.55 : st.scoopKind === 'strainer' ? 1.75 : 2.15;
        st.scoopT += dt * speed;
        const u = Math.min(1, st.scoopT);

        if (st.scoopKind === 'strainer' && st.rig.strainerRig) {
          const noodleMesh = st.rig.strainerRig.getObjectByName('strainer-noodle');
          if (noodleMesh) noodleMesh.visible = u < 0.78;
          if (u < 0.35) {
            const k = u / 0.35;
            st.rig.strainerRig.position.set(-0.46, 1.46 + k * 0.42, -0.08 + k * 0.14);
            st.rig.strainerRig.rotation.set(0, 0, Math.sin(u * 40) * 0.12);
          } else if (u < 0.78) {
            const k = (u - 0.35) / 0.43;
            st.rig.strainerRig.position.set(-0.46 + k * 0.64, 1.88 - k * 0.16, 0.06 + k * 0.38);
            st.rig.strainerRig.rotation.set(0, 0, -k * 1.15);
          } else {
            const k = (u - 0.78) / 0.22;
            st.rig.strainerRig.position.set(0.18 - k * 0.64, 1.72 - k * 0.26, 0.44 - k * 0.52);
            st.rig.strainerRig.rotation.set(0, 0, -1.15 * (1 - k));
          }
        } else if (st.scoopKind === 'ladle' && st.rig.ladleRig) {
          const pouring = u > 0.34 && u < 0.82;
          if (st.rig.pourStreamMesh) {
            st.rig.pourStreamMesh.visible = pouring;
            if (pouring) {
              const pOsc = 0.88 + Math.sin(this.timeSec * 36) * 0.16;
              st.rig.pourStreamMesh.scale.set(pOsc, 1, pOsc);
            }
          }
          const brothSurf = st.rig.activeFoodAnchor.getObjectByName('dish-broth-surface');
          if (brothSurf && pouring) {
            const fillK = Math.min(1, (u - 0.34) / 0.46);
            brothSurf.scale.setScalar(0.35 + fillK * 0.65);
          }
          if (u < 0.34) {
            const k = u / 0.34;
            st.rig.ladleRig.position.set(0.46 - k * 0.28, 1.48 + k * 0.32, -0.1 + k * 0.54);
            st.rig.ladleRig.rotation.set(0, 0, 0);
          } else if (u < 0.82) {
            const k = Math.min(1, (u - 0.34) / 0.18);
            st.rig.ladleRig.position.set(0.18, 1.8, 0.44);
            st.rig.ladleRig.rotation.set(0, 0, k * 0.92);
          } else {
            const k = (u - 0.82) / 0.18;
            st.rig.ladleRig.position.set(0.18 + k * 0.28, 1.8 - k * 0.32, 0.44 - k * 0.54);
            st.rig.ladleRig.rotation.set(0, 0, 0.92 * (1 - k));
            const liq = st.rig.ladleRig.getObjectByName('ladle-liquid');
            if (liq && k > 0.2) liq.visible = false;
          }
        } else if (st.scoopKind === 'tongs' && st.rig.tongsRig) {
          st.rig.tongsRig.visible = u < 0.96;
          st.rig.tongsRig.position.set(0.68 - Math.sin(u * Math.PI) * 0.5, 1.54 - Math.sin(u * Math.PI) * 0.22, 0.34 + Math.sin(u * Math.PI) * 0.1);
          st.rig.tongsRig.rotation.z = Math.sin(u * Math.PI * 2) * 0.32;
        } else if (st.scoopKind === 'brush' && st.rig.tongsRig) {
          const swing = Math.sin(u * Math.PI);
          st.rig.tongsRig.position.set(0.95 - swing * 1.15, 1.44 + swing * 0.08, 0.2 - swing * 0.24);
          st.rig.tongsRig.rotation.z = Math.sin(u * Math.PI * 4) * 0.45;
        } else if (st.scoopKind === 'ice' && st.rig.iceScoopRig) {
          st.rig.iceScoopRig.visible = u < 0.95;
          const k = Math.sin(u * Math.PI);
          st.rig.iceScoopRig.position.set(-0.62 + k * 0.88, 1.48 + k * 0.24, 0.36);
          st.rig.iceScoopRig.rotation.z = -k * 0.95;
        } else if (st.scoopKind === 'pour_drink') {
          if (st.rig.pourStreamMesh) {
            st.rig.pourStreamMesh.visible = u < 0.85;
            const osc = 0.85 + Math.sin(this.timeSec * 38) * 0.18;
            st.rig.pourStreamMesh.scale.set(osc, 1, osc);
          }
          const fillScale = Math.min(1, u / 0.82);
          st.rig.activeFoodAnchor.traverse((child) => {
            if (child.name === 'dish-drink-fill') {
              child.scale.y = 0.2 + fillScale * 0.8;
            }
          });
        } else if (st.scoopKind === 'seal' && st.rig.sealerLeverRig) {
          st.rig.sealerLeverRig.rotation.x = Math.sin(u * Math.PI) * 1.25;
        }

        if (u >= 1) {
          st.scoopKind = 'none';
          st.scoopT = 0;
          if (st.rig.pourStreamMesh) st.rig.pourStreamMesh.visible = false;
          if (st.rig.tongsRig && st.id === 'noodle') st.rig.tongsRig.visible = false;
          if (st.rig.iceScoopRig) st.rig.iceScoopRig.visible = false;
          if (st.rig.sealerLeverRig) st.rig.sealerLeverRig.rotation.x = 0;
          if (st.rig.strainerRig) {
            st.rig.strainerRig.position.set(-0.46, 1.46, -0.08);
            st.rig.strainerRig.rotation.set(0, 0, 0);
          }
          if (st.rig.ladleRig) {
            st.rig.ladleRig.position.set(0.46, 1.48, -0.1);
            st.rig.ladleRig.rotation.set(0, 0, 0);
          }
          if (st.pendingFinish) {
            st.pendingFinish = false;
            const finished: HeldDishItem = {
              station: st.id,
              dishLabel: st.cookingDishLabel,
              prepared: finishRecipe(st.recipe, st.progress, st.flipped),
              isGolden: false,
              isBurnt: false,
              variantColor: st.cookingColor
            };
            st.cooking = false;
            st.progress = 0;
            st.prepStep = 0;
            if (st.id === 'noodle' && !save.zenMode) {
              st.fuel = Math.max(0, st.fuel - 22);
            }
            this.clearGroup(st.rig.activeFoodAnchor);
            this.deliverOrCarryFinishedDish(st, finished);
            if (this.activeCounterStation === st.id) this.exitCounterMode();
          }
        }
      }

      if (!isHeatStation) {
        // Trạm Mì & Nước chế biến chủ động theo 3 bước trong Counter POV (không tự nấu nhầm khi đi ngang!)
        if (st.cooking && st.id === 'noodle' && Math.random() < dt * 4) {
          this.spawnSteamPuff(st.pos.x, 1.56, st.pos.z + 0.25, false);
        }
      } else {
        const idealMin = st.id === 'grill' ? 68 : 70;
        const idealMax = st.id === 'grill' ? 88 : 90;

        if (st.cooking) {
          if (st.id === 'grill') {
            st.progress = stepGrillHeat(st.progress, dt, 22);
          } else if (!st.autoHeld) {
            const res = stepFryerHeat(st.progress, dt, bonuses.autoLiftFryer, 24);
            st.progress = res.nextHeat;
            if (res.shouldAutoLift) {
              st.autoHeld = true;
              this.audio.playGoldenDing(this.panFromX(st.pos.x));
              this.spawnFloatingPopupAt(st.pos, 'Đã nhấc giỏ', '#86efac');
            }
          }

          const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
          if (!st.goldenNotified && heatEval.status === 'golden') {
            st.goldenNotified = true;
            this.audio.playGoldenDing(this.panFromX(st.pos.x));
            this.spawnSparkBurst(st.pos.x, 1.5, st.pos.z, 6, 0x86efac);
          }
          if (!st.burntVisualApplied && heatEval.status === 'burnt') {
            st.burntVisualApplied = true;
            this.clearGroup(st.rig.activeFoodAnchor);
            st.rig.activeFoodAnchor.add(createDish3D(st.id, this.pbr, 0x3f1d0b, true, 3, st.recipe));
          }
          if (Math.random() < dt * 4.5) {
            this.spawnSteamPuff(st.pos.x, 1.52, st.pos.z, heatEval.status === 'burnt');
          }

          if (st.rig.oilFoamMesh) {
            st.rig.oilFoamMesh.visible = !st.autoHeld;
            if (!st.autoHeld) {
              const fScale = 0.94 + Math.sin(this.timeSec * 18) * 0.08;
              st.rig.oilFoamMesh.scale.set(fScale, fScale, 1);
            }
          }
          if (st.rig.fryerBasket) {
            const shakeY = st.autoHeld ? Math.sin(this.timeSec * 24) * 0.035 : 0;
            const targetY = (st.autoHeld ? 1.58 : 1.24) + shakeY;
            st.rig.fryerBasket.position.y += (targetY - st.rig.fryerBasket.position.y) * Math.min(1, dt * 8);
          }
        } else {
          if (st.rig.oilFoamMesh) st.rig.oilFoamMesh.visible = false;
          if (st.rig.fryerBasket) {
            st.rig.fryerBasket.position.y += (1.54 - st.rig.fryerBasket.position.y) * Math.min(1, dt * 6);
          }
        }
      }
    }
  }

  private updateCustomersAndTables(dt: number, save: SaveDataV1): void {
    const ordersPerShift = this.callbacks.getOrdersPerShift();
    const completed = this.callbacks.getOrdersCompletedInShift();
    let activeSeatedOrWalking = 0;
    for (const table of this.tables) {
      if (table.phase !== 'empty' && table.phase !== 'needs_clean') activeSeatedOrWalking++;
    }
    const unlockedCount = this.unlockedCount;
    const maxConcurrent = unlockedCount >= 3 ? 6 : unlockedCount === 2 ? 4 : save.nightNumber === 1 ? 2 : 3;

    this.spawnCooldownSec -= dt;
    if (
      this.spawnCooldownSec <= 0 &&
      activeSeatedOrWalking < maxConcurrent &&
      this.spawnedThisShift < ordersPerShift &&
      completed + activeSeatedOrWalking < ordersPerShift
    ) {
      const emptyTable = this.tables.find((t) => t.phase === 'empty');
      if (emptyTable) {
        const isVip = this.spawnedThisShift === ordersPerShift - 1;
        const order = generateCustomerOrder(
          save.level,
          save.sandboxUnlockAll,
          save.ownedUpgrades,
          Math.random,
          this.lastSpawnedCustomerId || undefined,
          isVip
        );
        this.lastSpawnedCustomerId = order.customerId;
        this.spawnedThisShift += 1;

        const profile =
          CUSTOMERS_STORY_CONFIG.find((c) => c.id === order.customerId) ?? CUSTOMERS_STORY_CONFIG[0]!;
        const cRig = createCustomer3D(profile, this.pbr, isVip);
        emptyTable.customerRig = cRig;
        emptyTable.reminded = false;
        const visits = save.customerVisits[profile.id] ?? 0;
        order.greetingLine = regularGreeting(order, visits, this.callbacks.isRainstormRush());
        emptyTable.companion = undefined;
        if (profile.id === 'guard_minh' && visits === 10) {
          const student = CUSTOMERS_STORY_CONFIG.find((c) => c.id === 'student_linh')!;
          const daughter = createCustomer3D({ ...student, coatColor: '#31796a', hairColor: '#2b1f21' }, this.pbr, false);
          daughter.root.scale.setScalar(0.94);
          daughter.root.position.set(0.82, 0, 0.18);
          daughter.root.rotation.y = -0.26;
          daughter.umbrellaGroup.visible = false;
          cRig.root.add(daughter.root);
          emptyTable.companion = daughter;
        }
        emptyTable.customerPos.set((Math.random() - 0.5) * 1.4, -0.06, 11.4);
        emptyTable.waypoints = this.buildTableEntryWaypoints(emptyTable);
        cRig.root.position.copy(emptyTable.customerPos);
        this.scene.add(cRig.root);

        emptyTable.order = order;
        emptyTable.fulfilledSlots = order.items.map(() => false);
        emptyTable.delivered = [];
        emptyTable.phase = 'walking_in';
        this.audio.playDoorChime();
        if (isVip) {
          this.callbacks.onToast('Khách VIP cuối ca đêm đang bước vào quán — phục vụ chuẩn nhận x1.5 Xu.');
        }
        this.spawnCooldownSec = save.level < 4 ? 6.5 : this.callbacks.isRainstormRush() ? 3.2 : 4.8;
      }
    }

    for (const tb of this.tables) {
      // Ngọn nến trên mỗi bàn rung nhẹ tự nhiên
      tb.rig.candleFlame.scale.y = 1.4 + Math.sin(this.timeSec * 11 + tb.index * 1.9) * 0.22;

      const distToChef = Math.hypot(this.chefPos.x - tb.pos.x, this.chefPos.z - tb.pos.z);
      const isChefNear = distToChef < 2.05;
      const ringMat = tb.rig.highlightRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = isChefNear && tb.phase !== 'empty' ? 0.54 : 0.1;

      if (tb.customerRig && tb.companion) {
        const step = tb.phase === 'walking_in' ? Math.sin(this.timeSec * 10) : 0;
        tb.companion.leftLegPivot.rotation.x = step * 0.45;
        tb.companion.rightLegPivot.rotation.x = -step * 0.45;
        tb.companion.headGroup.rotation.y = -0.24 + Math.sin(this.timeSec * 1.5) * 0.14;
        tb.companion.eyesGroup.scale.y = (this.timeSec + 0.4) % 3.6 > 3.47 ? 0.12 : 1;
      }
      if (tb.customerRig) {
        const blink = (this.timeSec + tb.index * 1.1) % 3.8;
        tb.customerRig.eyesGroup.scale.y = blink > 3.68 ? 0.12 : 1.0;
      }

      if (tb.phase === 'walking_in' && tb.customerRig) {
        // Đóng ô tự động khi bước vào trong hiên/phòng ăn khô ráo
        tb.customerRig.umbrellaGroup.visible = tb.customerPos.z > 7.45;
        const target = tb.waypoints.length > 0 ? tb.waypoints[0]! : tb.rig.seatPos;
        const dx = target.x - tb.customerPos.x;
        const dz = target.z - tb.customerPos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.16) {
          if (tb.waypoints.length > 0) {
            tb.waypoints.shift();
          }
          if (tb.waypoints.length === 0 && Math.hypot(tb.rig.seatPos.x - tb.customerPos.x, tb.rig.seatPos.z - tb.customerPos.z) < 0.25) {
            tb.customerPos.copy(tb.rig.seatPos);
            tb.customerRig.root.position.copy(tb.rig.seatPos);
            tb.customerRig.root.rotation.y = Math.PI;
            tb.customerRig.umbrellaGroup.visible = false;
            // Tư thế ngồi gập gối chân thực trên ghế đẩu gỗ
            tb.customerRig.bodyGroup.position.y = -0.14;
            tb.customerRig.leftLegPivot.rotation.x = -1.38;
            tb.customerRig.rightLegPivot.rotation.x = -1.38;
            tb.waveTimer = 1.4;
            tb.mood = 'neutral';
            tb.customerRig.smileMesh.visible = true;
            tb.customerRig.frownMesh.visible = false;
            tb.customerRig.browLeft.rotation.z = 0;
            tb.customerRig.browRight.rotation.z = 0;
            tb.phase = 'seated';
            this.audio.playChairSlide(this.panFromX(tb.pos.x));
            if (tb.order && this.callbacks.onCustomerWhisper) {
              const prof = CUSTOMERS_STORY_CONFIG.find((c) => c.id === tb.order?.customerId);
              if (prof) {
                this.callbacks.onCustomerWhisper(prof.name, prof.roleTitle, tb.order.greetingLine);
              }
            }
          }
        } else {
          const step = Math.min(d, dt * 3.65);
          tb.customerPos.x += (dx / d) * step;
          tb.customerPos.z += (dz / d) * step;
          tb.customerPos.y = tb.customerPos.z > 7.9 ? -0.06 : tb.customerPos.z > 4.8 ? -0.04 : 0;
          tb.customerRig.root.position.copy(tb.customerPos);
          tb.customerRig.root.rotation.y = Math.atan2(dx, dz);
          const stride = Math.sin(this.timeSec * 9 + tb.index);
          tb.customerRig.bodyGroup.position.y = Math.abs(stride) * 0.065;
          tb.customerRig.leftLegPivot.rotation.x = stride * 0.52;
          tb.customerRig.rightLegPivot.rotation.x = -stride * 0.52;
        }
      } else if (tb.phase === 'seated' && tb.order && tb.customerRig) {
        tb.customerRig.bodyGroup.position.y = -0.14 + Math.sin(this.timeSec * 2.2 + tb.index) * 0.015;
        const patRatio = tb.order.maxPatienceSec > 0 ? tb.order.remainingPatienceSec / tb.order.maxPatienceSec : 1;
        const isImpatient = !save.zenMode && patRatio < 0.32;
        tb.mood = isImpatient ? 'impatient' : 'neutral';
        tb.customerRig.smileMesh.visible = !isImpatient;
        tb.customerRig.frownMesh.visible = isImpatient;
        tb.customerRig.browLeft.rotation.z = isImpatient ? -0.22 : 0;
        tb.customerRig.browRight.rotation.z = isImpatient ? 0.22 : 0;

        if (tb.waveTimer > 0) {
          tb.waveTimer = Math.max(0, tb.waveTimer - dt);
          tb.customerRig.leftArmPivot.rotation.z = -2.15 + Math.sin(this.timeSec * 14) * 0.25;
        } else {
          tb.customerRig.leftArmPivot.rotation.z += (0.14 - tb.customerRig.leftArmPivot.rotation.z) * Math.min(1, dt * 8);
        }

        if (isImpatient && !tb.reminded) {
          tb.reminded = true;
          const profile = CUSTOMERS_STORY_CONFIG.find((c) => c.id === tb.order?.customerId);
          if (profile) this.callbacks.onCustomerWhisper?.(profile.name, profile.roleTitle, waitingLine(profile.id));
        }

        // Khách quay đầu nhìn theo người chơi khi đứng gần bàn (< 3.6m)
        let targetHeadY = Math.sin(this.timeSec * (isImpatient ? 3.2 : 0.9) + tb.index * 2) * (isImpatient ? 0.24 : 0.16);
        if (distToChef < 3.6) {
          const toChefWorld = Math.atan2(this.chefPos.x - tb.customerPos.x, this.chefPos.z - tb.customerPos.z);
          let rel = toChefWorld - tb.customerRig.root.rotation.y;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          targetHeadY = Math.max(-0.68, Math.min(0.68, rel));
        }
        tb.customerRig.headGroup.rotation.y += (targetHeadY - tb.customerRig.headGroup.rotation.y) * Math.min(1, dt * 6);
        tb.customerRig.headGroup.rotation.z = isImpatient ? Math.sin(this.timeSec * 8.5) * 0.08 : 0;
        if (tb.customerRig.vipHalo) {
          tb.customerRig.vipHalo.rotation.z += dt * 1.2;
        }

        if (!save.zenMode) {
          // Khi đang ở góc cận cảnh Quầy Bếp (Counter POV), làm chậm tụt kiên nhẫn còn 0.45x để thao tác thoải mái!
          const patFactor = this.activeCounterStation ? 0.45 : 1.0;
          tb.order.remainingPatienceSec = Math.max(0, tb.order.remainingPatienceSec - dt * patFactor);
        } else {
          tb.order.remainingPatienceSec = tb.order.maxPatienceSec * 0.85;
        }

        if (!save.zenMode && tb.order.remainingPatienceSec <= 0) {
          const cid = tb.order.customerId;
          this.sendCustomerLeaving(tb.customerRig, tb.customerPos);
          tb.customerRig = null;
          tb.order = null;
          tb.phase = 'empty';
          this.clearGroup(tb.rig.dishAnchor);
          this.audio.playTapPlop(175);
          this.callbacks.onWalkOut(cid);
        }
      } else if (tb.phase === 'eating' && tb.order && tb.customerRig) {
        tb.eatTimer -= dt;
        // Cử chỉ gắp thức ăn & gật gù thưởng thức tự nhiên
        const pleased = tb.pendingOutcome?.isPass ?? false;
        tb.mood = pleased ? 'happy' : 'upset';
        tb.customerRig.smileMesh.visible = pleased;
        tb.customerRig.frownMesh.visible = !pleased;
        tb.customerRig.browLeft.rotation.z = pleased ? 0.08 : -0.25;
        tb.customerRig.browRight.rotation.z = pleased ? -0.08 : 0.25;
        tb.customerRig.leftArmPivot.rotation.z += (0.14 - tb.customerRig.leftArmPivot.rotation.z) * Math.min(1, dt * 8);
        tb.customerRig.headGroup.rotation.x = pleased ? 0.14 + Math.sin(this.timeSec * 6.5) * 0.08 : 0.04;
        tb.customerRig.headGroup.rotation.y = pleased ? Math.sin(this.timeSec * 1.4) * 0.08 : Math.sin(this.timeSec * 8) * 0.26;
        tb.customerRig.rightArmPivot.rotation.x = -0.75 + Math.sin(this.timeSec * 6.2) * 0.34;
        tb.customerRig.rightArmPivot.rotation.z = -0.18 + Math.cos(this.timeSec * 6.2) * 0.12;
        if (Math.random() < dt * 2.2) {
          this.spawnSteamPuff(tb.pos.x, 1.15, tb.pos.z, false);
        }
        if (tb.eatTimer <= 0) {
          this.sendCustomerLeaving(tb.customerRig, tb.customerPos);
          tb.customerRig = null;
          tb.order = null;
          this.clearGroup(tb.rig.dishAnchor);
          tb.rig.dirtyAnchor.add(createDish3D('dirty', this.pbr));
          tb.rig.coinAnchor.add(createCoinStack3D(this.pbr));
          tb.phase = 'needs_clean';
          tb.cleanProgress = 0;
        }
      } else if (tb.phase === 'needs_clean') {
        tb.rig.coinAnchor.rotation.y += dt * 2.2;
        if (isChefNear) {
          this.chefWorkPose = 'cleaning';
          tb.cleanProgress += dt * 2.5;
          if (tb.cleanProgress >= 1) {
            this.completeTableCleanup(tb);
          }
        }
      }
    }

    for (let i = this.leavingGuests.length - 1; i >= 0; i--) {
      const lg = this.leavingGuests[i]!;
      lg.life += dt;
      const goal =
        lg.waypoints.length > 0
          ? lg.waypoints[0]!
          : this.tmpExitGoal.set(lg.pos.x, -0.06, 13.8);
      const ldx = goal.x - lg.pos.x;
      const ldz = goal.z - lg.pos.z;
      const ld = Math.hypot(ldx, ldz);
      if (ld < 0.22 && lg.waypoints.length > 0) {
        lg.waypoints.shift();
      } else if (ld > 0.01) {
        const lStep = Math.min(ld, dt * 3.55);
        lg.pos.x += (ldx / ld) * lStep;
        lg.pos.z += (ldz / ld) * lStep;
        lg.rig.root.rotation.y = Math.atan2(ldx, ldz);
      }
      lg.pos.y = lg.pos.z > 7.9 ? -0.06 : lg.pos.z > 4.8 ? -0.04 : 0;
      lg.rig.root.position.copy(lg.pos);
      lg.rig.umbrellaGroup.visible = lg.pos.z > 7.45;
      const stride = Math.sin(this.timeSec * 9 + i);
      lg.rig.bodyGroup.position.y = Math.abs(stride) * 0.065;
      lg.rig.leftLegPivot.rotation.x = stride * 0.5;
      lg.rig.rightLegPivot.rotation.x = -stride * 0.5;
      if (lg.life > 5.8 || lg.pos.z > 13.5) {
        this.scene.remove(lg.rig.root);
        this.disposeObject3D(lg.rig.root);
        this.leavingGuests.splice(i, 1);
      }
    }
  }

  private completeTableCleanup(tb: TableRuntimeState): void {
    if (tb.phase !== 'needs_clean') return;
    const outcome = tb.pendingOutcome;
    tb.pendingOutcome = null;
    this.clearGroup(tb.rig.coinAnchor);
    this.clearGroup(tb.rig.dirtyAnchor);
    tb.phase = 'empty';
    tb.cleanProgress = 0;
    this.audio.playTableClean(this.panFromX(tb.pos.x));
    this.spawnSparkBurst(tb.pos.x, 1.15, tb.pos.z, 7, 0xf6c96c);
    if (outcome) {
      const total =
        outcome.earnedCoins + outcome.tipCoins + outcome.comboBonusCoins + outcome.vipBonusCoins;
      this.spawnFloatingPopupAt(tb.pos, `+${total} Xu`, '#f6d186');
      this.callbacks.onOrderOutcome(outcome);
    }
  }

  private updateBusserHelper(dt: number): void {
    if (!this.helperRig.root.visible) return;
    const blink = (this.timeSec + 1.7) % 3.9;
    this.helperRig.eyesGroup.scale.y = blink > 3.78 ? 0.12 : 1.0;

    const dirtyTable = this.tables.find((t) => t.phase === 'needs_clean') ?? null;
    const targetX = dirtyTable
      ? dirtyTable.pos.x > 0
        ? dirtyTable.pos.x - 1.32
        : dirtyTable.pos.x + 1.32
      : HELPER_HOME_POS.x;
    const targetZ = dirtyTable ? dirtyTable.pos.z - 0.1 : HELPER_HOME_POS.z;

    const dx = targetX - this.helperPos.x;
    const dz = targetZ - this.helperPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.22) {
      // Dẫn đường qua hành lang giữa quán rộng 7.3m nếu bàn đích cách xa theo trục Z -> 100% không vướng bàn!
      let navX = targetX;
      let navZ = targetZ;
      if (Math.abs(this.helperPos.x) > 2.85 && Math.abs(targetZ - this.helperPos.z) > 1.55) {
        navX = this.helperPos.x > 0 ? 2.15 : -2.15;
        navZ = this.helperPos.z;
      }
      const ndx = navX - this.helperPos.x;
      const ndz = navZ - this.helperPos.z;
      const nDist = Math.max(0.001, Math.hypot(ndx, ndz));
      const speed = 4.6;
      const nx = ndx / nDist;
      const nz = ndz / nDist;
      const step = Math.min(nDist, speed * dt);
      const safe = this.resolveTableCollision(this.helperPos.x + nx * step, this.helperPos.z + nz * step);
      this.helperPos.x = safe.x;
      this.helperPos.z = safe.z;
      this.helperPos.y = safe.z > 4.8 ? -0.04 : 0;
      this.helperRig.root.position.copy(this.helperPos);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.helperYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.helperYaw += diff * Math.min(1, dt * 11);
      this.helperRig.root.rotation.y = this.helperYaw;

      this.helperWalkTime += dt * 11;
      this.helperRig.bodyGroup.position.y = Math.abs(Math.sin(this.helperWalkTime)) * 0.065;
      this.helperRig.leftLegPivot.rotation.x = Math.sin(this.helperWalkTime) * 0.52;
      this.helperRig.rightLegPivot.rotation.x = -Math.sin(this.helperWalkTime) * 0.52;
      this.helperRig.rightArmPivot.rotation.x = -Math.sin(this.helperWalkTime) * 0.35;
      this.helperRig.rightArmPivot.rotation.z *= 0.8;
    } else if (dirtyTable) {
      // Đứng cạnh bàn bẩn: xoay góc ngắn nhất hướng mặt vào bàn rồi lau dọn & gom xu!
      const lookYaw = Math.atan2(dirtyTable.pos.x - this.helperPos.x, dirtyTable.pos.z - this.helperPos.z);
      let diff = lookYaw - this.helperYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.helperYaw += diff * Math.min(1, dt * 10);
      this.helperRig.root.rotation.y = this.helperYaw;
      this.helperRig.leftLegPivot.rotation.x *= 0.82;
      this.helperRig.rightLegPivot.rotation.x *= 0.82;
      this.helperRig.rightArmPivot.rotation.x = -0.82;
      this.helperRig.rightArmPivot.rotation.z = Math.sin(this.timeSec * 14) * 0.36;
      dirtyTable.cleanProgress += dt * 1.65;
      if (dirtyTable.cleanProgress >= 1) {
        this.completeTableCleanup(dirtyTable);
      }
    } else {
      this.helperRig.bodyGroup.position.y = Math.sin(this.timeSec * 2.4 + 1.2) * 0.012;
      this.helperRig.leftLegPivot.rotation.x *= 0.85;
      this.helperRig.rightLegPivot.rotation.x *= 0.85;
      this.helperRig.rightArmPivot.rotation.x *= 0.85;
      this.helperRig.rightArmPivot.rotation.z *= 0.85;
    }
  }

  private sendCustomerLeaving(rig: Customer3DRig, startPos: THREE.Vector3): void {
    rig.bodyGroup.position.y = 0;
    rig.headGroup.rotation.set(0, 0, 0);
    rig.leftArmPivot.rotation.set(0, 0, 0.14);
    rig.rightArmPivot.rotation.set(0, 0, 0);
    rig.leftLegPivot.rotation.set(0, 0, 0);
    rig.rightLegPivot.rotation.set(0, 0, 0);
    rig.chopsticksGroup.visible = false;
    this.leavingGuests.push({
      rig,
      pos: startPos.clone(),
      waypoints: this.buildTableExitWaypoints(startPos),
      life: 0
    });
  }

  private updateFlyingDishes(dt: number): void {
    for (let i = this.flyingDishes.length - 1; i >= 0; i--) {
      const fx = this.flyingDishes[i]!;
      fx.t += dt / Math.max(0.05, fx.duration);
      const u = Math.min(1, fx.t);
      fx.mesh.position.lerpVectors(fx.start, fx.end, u);
      fx.mesh.position.y += Math.sin(u * Math.PI) * fx.arcHeight;
      fx.mesh.rotation.y += dt * 5.2;
      if (u >= 1) {
        this.scene.remove(fx.mesh);
        this.disposeObject3D(fx.mesh);
        fx.onArrive?.();
        this.flyingDishes.splice(i, 1);
      }
    }
  }

  private updateNearbyPrompt(): void {
    const save = this.callbacks.getSave();
    if (this.activeCounterStation && !this.firstPersonMode) {
      this.nearbyTarget = null;
      this.fpRig.updateBeacon(false, 0, 0, 0, 'amber', this.timeSec);
      if (this.lastQuickChoicesSig !== '') {
        this.lastQuickChoicesSig = '';
        this.callbacks.onQuickChoicesChanged?.(null, []);
      }
      return;
    }
    let best: typeof this.nearbyTarget = null;
    let bestScore = -999;

    const getGazeScore = (tx: number, tz: number, maxDist: number): number | null => {
      const dx = tx - this.chefPos.x;
      const dz = tz - this.chefPos.z;
      const d = Math.hypot(dx, dz);
      if (d > maxDist) return null;
      if (!this.firstPersonMode) return 10 - d;
      const fx = -Math.sin(this.fpYaw);
      const fz = -Math.cos(this.fpYaw);
      const dot = d > 0.05 ? (dx / d) * fx + (dz / d) * fz : 1;
      if (dot < 0.25 && d > 1.8) return null;
      return dot * 3.0 - d * 0.5;
    };

    // 1. Ưu tiên bàn cần giao món hoặc dọn bàn đang trước mặt
    for (const tb of this.tables) {
      const sc = getGazeScore(tb.pos.x, tb.pos.z, this.firstPersonMode ? 3.2 : 2.25);
      if (sc === null) continue;
      if (tb.phase === 'needs_clean' && sc + 1.0 > bestScore) {
        bestScore = sc + 1.0;
        best = { kind: 'clean', tb, label: 'Thu xu & Dọn bàn', ready: true };
      } else if (tb.phase === 'seated' && tb.order && this.heldDishes.length > 0) {
        const hasMatch = tb.order.items.some(
          (it, idx) => !tb.fulfilledSlots[idx] && this.heldDishes.some((h) => h.station === it.station)
        );
        if (hasMatch && sc + 1.2 > bestScore) {
          bestScore = sc + 1.2;
          best = { kind: 'serve', tb, label: 'Đặt món lên bàn', ready: true };
        }
      }
    }

    // 2. Nhắm trạm bếp phía trước với đúng công đoạn múc đồ ăn 3D!
    for (const st of this.stations) {
      if (!st.unlocked) continue;
      const sc = getGazeScore(st.pos.x, st.pos.z, this.firstPersonMode ? 3.1 : 1.9);
      if (sc === null) continue;
      if (sc > bestScore) {
        bestScore = sc;
        let lbl = `Vào ${STATION_NAMES[st.id]}`;
        const needsRefill = (st.id === 'noodle' || st.id === 'grill') && !save.zenMode && !st.cooking && st.fuel <= 15;
        if (this.firstPersonMode) {
          if (needsRefill) {
            lbl = st.id === 'noodle' ? 'Châm nước dùng (+3 Xu)' : 'Thêm than hồng (+3 Xu)';
          } else if (st.id === 'noodle') {
            lbl = st.prepStep === 0 ? 'Múc sợi mì' : st.prepStep === 1 ? 'Chan nước dùng' : 'Thêm đồ ăn kèm';
          } else if (st.id === 'drink') {
            lbl = st.prepStep === 0 ? 'Chuẩn bị ly' : st.prepStep === 1 ? 'Rót nước' : 'Dập nắp ly';
          } else if (st.id === 'grill') {
            lbl = !st.cooking ? 'Đặt lên vỉ' : !st.flipped && st.progress < 68 ? 'Lật và quét sốt' : `Gắp món (${Math.round(st.progress)}%)`;
          } else {
            lbl = !st.cooking ? 'Nhúng giỏ chiên' : `Vớt giỏ (${Math.round(st.progress)}%)`;
          }
        } else if (needsRefill) {
          lbl = st.id === 'noodle' ? 'Châm nước dùng (+3 Xu)' : 'Thêm than hồng (+3 Xu)';
        }
        best = { kind: 'station', st, label: lbl, ready: true };
      }
    }

    // 3. Thùng rác (chỉ khi cầm món cháy)
    if (this.heldDishes.some((d) => d.isBurnt)) {
      const sc = getGazeScore(TRASH_POS.x, TRASH_POS.z, 2.5);
      if (sc !== null && sc > bestScore) {
        bestScore = sc;
        best = { kind: 'trash', label: 'Bỏ món cháy', ready: true };
      }
    }

    // 4. Vuốt mèo tam thể
    if (save.ownedUpgrades.includes('calico_cat')) {
      const catPos = this.envFx.catLivePos;
      const sc = getGazeScore(catPos.x, catPos.z, 2.4);
      if (sc !== null && sc > bestScore) {
        bestScore = sc;
        best = { kind: 'cat', label: 'Vuốt mèo', ready: true };
      }
    }

    this.nearbyTarget = best;

    // Highlight 3D ring trực tiếp dưới vật đang ngắm
    if (best) {
      if (best.kind === 'station') {
        const needsRefill = (best.st.id === 'noodle' || best.st.id === 'grill') && !save.zenMode && !best.st.cooking && best.st.fuel <= 15;
        this.fpRig.updateBeacon(true, best.st.pos.x, 0, best.st.pos.z + 0.15, needsRefill ? 'orange' : 'amber', this.timeSec, 1.32);
      } else if (best.kind === 'serve' || best.kind === 'clean') {
        this.fpRig.updateBeacon(true, best.tb.pos.x, best.tb.pos.y, best.tb.pos.z, 'green', this.timeSec, 1.45);
      } else if (best.kind === 'trash') {
        this.fpRig.updateBeacon(true, TRASH_POS.x, 0, TRASH_POS.z, 'orange', this.timeSec, 0.92);
      } else {
        this.fpRig.updateBeacon(true, this.envFx.catLivePos.x, Math.max(0, this.envFx.catLivePos.y - 0.02), this.envFx.catLivePos.z, 'amber', this.timeSec, 0.85);
      }
    } else {
      this.fpRig.updateBeacon(false, 0, 0, 0, 'amber', this.timeSec);
    }

    // Dãy nút chọn nhanh phiếu chờ khi ngắm vào bếp rảnh
    const canPick =
      best?.kind === 'station' &&
      !best.st.cooking &&
      (save.zenMode || (best.st.id !== 'noodle' && best.st.id !== 'grill') || best.st.fuel > 15);
    if (canPick && best?.kind === 'station') {
      const waiting = this.waitingRecipes(best.st.id).slice(0, 3);
      const choices: QuickStationChoice[] = waiting.map((recipe, idx) => ({
        index: idx,
        label: this.formatShortOrderItem(recipe),
        note: extractDishSpecialNote(recipe),
        recipe
      }));
      const qSig = `${best.st.id}:${choices.map((c) => `${c.label}_${c.note}`).join('|')}`;
      if (qSig !== this.lastQuickChoicesSig) {
        this.lastQuickChoicesSig = qSig;
        this.callbacks.onQuickChoicesChanged?.(best.st.id, choices);
      }
    } else if (this.lastQuickChoicesSig !== '') {
      this.lastQuickChoicesSig = '';
      this.callbacks.onQuickChoicesChanged?.(null, []);
    }

    const state: ActionPromptState = best
      ? { visible: true, label: best.label, kind: best.kind, ready: best.ready }
      : { visible: true, label: this.firstPersonMode ? '' : 'Tới gần bếp/bàn', kind: 'idle', ready: false };
    state.canChoose = Boolean(canPick);
    const sig = `${state.canChoose}_${state.kind}_${state.label}_${state.ready ? 1 : 0}`;
    if (sig !== this.lastPromptSig) {
      this.lastPromptSig = sig;
      this.callbacks.onActionPromptChanged?.(state);
    }
  }

  private emitCounterPrepState(): void {
    // Góc nhìn nhập vai dùng nút hành động trực tiếp, không mở bảng của chế độ toàn cảnh.
    if (this.firstPersonMode || !this.activeCounterStation) return;
    const st = this.stations.find((s) => s.id === this.activeCounterStation);
    if (!st) return;

    const bonuses = this.bonuses;
    const barTb = this.findWaitingBarTableFor(st.id);
    const barProf = barTb?.order
      ? CUSTOMERS_STORY_CONFIG.find((c) => c.id === barTb.order?.customerId)
      : null;

    let payload: CounterPrepState;
    if (st.id === 'noodle' || st.id === 'drink') {
      const nextLabels =
        st.id === 'noodle'
          ? ['Cho sợi vào tô', 'Chan nước dùng', 'Thêm đồ ăn kèm']
          : ['Chuẩn bị ly', 'Rót nước', 'Dập nắp'];
      const hintText =
        st.prepStep === 0
          ? 'Chuẩn bị phần đầu tiên'
          : st.prepStep === 1
            ? 'Tiếp tục hoàn thiện lớp giữa'
            : 'Bước cuối — đẩy món nóng tới tay khách!';
      const label = st.cooking ? st.cookingDishLabel : this.getRequestedDishVisual(st.id).label;
      payload = {
        canChoose: !st.cooking,
        stationId: st.id,
        stationName: STATION_NAMES[st.id],
        dishLabel: label,
        step: st.prepStep,
        totalSteps: 3,
        progressPct: Math.round((st.prepStep / 3) * 100),
        status: 'prep',
        flipped: false,
        autoHeld: false,
        primaryLabel: nextLabels[Math.min(2, st.prepStep)]!,
        hint: barProf ? `${hintText} (Khách Bar ${barProf.name} đang chờ!)` : hintText,
        barCustomerName: barProf?.name ?? null
      };
    } else {
      const idealMin = st.id === 'grill' ? 68 : 70;
      const idealMax = st.id === 'grill' ? 88 : 90;
      const pct = Math.min(100, Math.round(st.progress));
      const heatEval = evaluateHeatQuality(st.progress, idealMin, idealMax, bonuses.goldenZoneBonus);
      const isGrill = st.id === 'grill';
      let primaryLabel = isGrill ? 'Đặt lên vỉ' : 'Nhúng giỏ chiên';
      let hint = isGrill
        ? 'Lật ở 28–67%, chờ chuông rồi gắp.'
        : 'Chờ chuông rồi nhấc giỏ. Bạn có thể rời bếp để giao món.';
      if (st.cooking) {
        if (isGrill && !st.flipped && st.progress < 68) {
          primaryLabel = `Lật mặt (${pct}%)`;
        } else if (heatEval.status === 'golden') {
          primaryLabel = isGrill ? `Gắp vàng giòn (${pct}%)` : `Vớt vàng giòn (${pct}%)`;
          hint = 'Vừa chín tới, gắp ngay!';
        } else if (heatEval.status === 'burnt') {
          primaryLabel = `Lấy ra ngay (${pct}%)`;
          hint = 'Hơi quá lửa — nhớ bỏ thùng rác nếu cháy!';
        } else {
          primaryLabel = `Đang chín (${pct}%)`;
        }
      }
      const label = st.cooking ? st.cookingDishLabel : this.getRequestedDishVisual(st.id).label;
      payload = {
        canChoose: !st.cooking,
        stationId: st.id,
        stationName: STATION_NAMES[st.id],
        dishLabel: label,
        step: st.cooking ? 1 : 0,
        totalSteps: 2,
        progressPct: pct,
        status: st.cooking ? heatEval.status : 'prep',
        flipped: st.flipped,
        autoHeld: st.autoHeld,
        primaryLabel,
        hint,
        barCustomerName: barProf?.name ?? null
      };
    }

    const sig = `${payload.stationId}_${payload.dishLabel}_${payload.canChoose}_${payload.step}_${payload.status}_${payload.progressPct}_${payload.flipped ? 1 : 0}_${payload.barCustomerName ?? ''}`;
    if (sig !== this.lastCounterSig) {
      this.lastCounterSig = sig;
      this.callbacks.onCounterPrepChanged?.(payload);
    }
  }

  private updateEnvironmentAndFx(dt: number, save: SaveDataV1): void {
    const progress01 =
      this.callbacks.getOrdersCompletedInShift() / Math.max(1, this.callbacks.getOrdersPerShift());
    this.envFx.update({
      dt,
      timeSec: this.timeSec,
      progress01,
      save,
      isStorm: this.callbacks.isRainstormRush(),
      isPaused: this.callbacks.isPaused(),
      panFromX: (x) => this.panFromX(x)
    });
    if (this.walkTargetRing.visible) {
      this.walkTargetRing.scale.setScalar(1 + Math.sin(this.timeSec * 7.5) * 0.1);
    }
  }

  private updateCameraFollow(dt: number): void {
    // 1. CHẾ ĐỘ NHẬP VAI GÓC NHÌN THỨ NHẤT (Eye-Level 1.64m — hòa nhập thật, KHÔNG lật ngược camera!)
    if (this.firstPersonMode) {
      if (!this.callbacks.isPaused()) {
        const turnSpeed = 1.65;
        if (this.keysPressed.has('arrowleft') || this.keysPressed.has('q')) {
          this.targetFpYaw += turnSpeed * dt;
        }
        if (this.keysPressed.has('arrowright') || this.keysPressed.has('r')) {
          this.targetFpYaw -= turnSpeed * dt;
        }
      }
      this.fpYaw += (this.targetFpYaw - this.fpYaw) * Math.min(1, dt * 12);
      this.fpPitch += (this.targetFpPitch - this.fpPitch) * Math.min(1, dt * 12);

      if (this.chefMoving) this.fpBobPhase += dt * (this.dashTimer > 0 ? 15 : 10);
      const bobY = this.reducedMotion ? 0 : this.chefMoving ? Math.sin(this.fpBobPhase) * 0.032 : Math.sin(this.timeSec * 1.8) * 0.008;
      const shakeAmp = this.cameraShake > 0.002 ? this.cameraShake * 0.45 : 0;
      const sx = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
      const sy = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;

      this.camera.position.set(this.chefPos.x + sx, this.chefPos.y + 1.64 + bobY + sy, this.chefPos.z);
      this.camera.rotation.set(this.fpPitch, this.fpYaw, 0, 'YXZ');
      if (this.openingSec > 0) {
        this.openingSec = Math.max(0, this.openingSec - dt);
        const u = this.openingSec / 3.2;
        const blend = u * u * (3 - 2 * u);
        this.camera.position.y += blend * 0.36;
        this.camera.position.z -= blend * 0.28;
        this.camera.rotation.x -= blend * 0.24;
        this.camera.rotation.y += blend * 0.12;
      }

      // Đung đưa khay đồ ăn & dụng cụ nấu ăn mượt mà theo nhịp bước chân và quán tính rẽ
      const yawVel = Math.max(-0.08, Math.min(0.08, (this.targetFpYaw - this.fpYaw) * 0.15));
      const focusedStation = this.nearbyTarget?.kind === 'station' ? this.nearbyTarget.st.id : null;
      this.fpRig.update(
        dt,
        this.timeSec,
        true,
        this.heldDishes.length > 0,
        this.chefMoving,
        this.fpBobPhase,
        yawVel,
        this.traySwayZ,
        this.reducedMotion,
        focusedStation
      );

      // Trong chế độ Nhập Vai luôn giữ nguyên cả 3 bức tường ấm cúng!
      this.chef.root.visible = false;
      this.backWallGroup.visible = true;
      this.leftWallGroup.visible = true;
      this.rightWallGroup.visible = true;
      return;
    }

    this.fpRig.update(dt, this.timeSec, false, false, false, 0, 0, 0, this.reducedMotion, null);
    // 2. CHẾ ĐỘ TOÀN CẢNH 360° (khi người chơi chủ động bấm V / nút Toàn Cảnh)
    if (!this.callbacks.isPaused()) {
      const yawSpeed = 1.65;
      const pitchSpeed = 1.05;
      if (this.keysPressed.has('q')) {
        this.targetCameraYaw -= yawSpeed * dt;
      }
      if (this.keysPressed.has('e')) {
        this.targetCameraYaw += yawSpeed * dt;
      }
      if (this.keysPressed.has('r')) {
        this.targetCameraPitch = Math.min(1.16, this.targetCameraPitch + pitchSpeed * dt);
      }
      if (this.keysPressed.has('f')) {
        this.targetCameraPitch = Math.max(0.24, this.targetCameraPitch - pitchSpeed * dt);
      }
    }

    this.cameraYawOffset += (this.targetCameraYaw - this.cameraYawOffset) * Math.min(1, dt * 9);
    this.cameraPitch += (this.targetCameraPitch - this.cameraPitch) * Math.min(1, dt * 8);

    const easeIntro = 1 - Math.pow(1 - this.introProgress, 3);
    this.chef.root.visible = true;

    const baseRadius = (22.5 + (1 - easeIntro) * 3.8) * this.cameraZoom;
    const horizDist = Math.cos(this.cameraPitch) * baseRadius;
    const vertHeight = Math.max(2.6, Math.sin(this.cameraPitch) * baseRadius);

    const lookX = this.chefPos.x * 0.14;
    const lookY = 0.78;
    const lookZ = 1.05 + this.chefPos.z * 0.12;

    const targetCamX = lookX + Math.sin(this.cameraYawOffset) * horizDist;
    const targetCamY = vertHeight;
    const targetCamZ = lookZ + Math.cos(this.cameraYawOffset) * horizDist;

    const shakeAmp = this.cameraShake > 0.002 ? this.cameraShake : 0;
    const sx = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
    const sy = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;

    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 6.5) + sx;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6.5) + sy;
    this.camera.position.z += (targetCamZ - this.camera.position.z) * Math.min(1, dt * 6.5);
    this.camera.lookAt(lookX, lookY, lookZ);

    // Auto-Cutaway thông minh chỉ ở chế độ Toàn Cảnh 360°
    this.backWallGroup.visible = this.camera.position.z >= -4.2;
    this.leftWallGroup.visible = this.camera.position.x >= -8.2;
    this.rightWallGroup.visible = this.camera.position.x <= 8.2;
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    return this.overlayHud.projectToScreen(this.camera, this.viewWidth, this.viewHeight, wx, wy, wz);
  }

  private syncWorldHtmlOverlays(save: SaveDataV1): void {
    this.overlayHud.sync({
      camera: this.camera,
      stations: this.stations,
      tables: this.tables,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      save,
      goldenZoneBonus: this.bonuses.goldenZoneBonus,
      counterBlend: this.counterBlend,
      activeCounterStation: this.activeCounterStation,
      formatShortOrderItem: (it) => this.formatShortOrderItem(it),
      extractDishSpecialNote,
      onOrderTicketsChanged: this.callbacks.onOrderTicketsChanged
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.abortController.abort();
    this.envFx.dispose();
    this.fpRig.dispose();
    this.disposeObject3D(this.scene);
    this.pbr.dispose();
    this.envRenderTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
