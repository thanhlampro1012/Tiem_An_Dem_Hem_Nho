import * as THREE from 'three';
import type { ProceduralAsmrAudio } from '../audio/ProceduralAsmrAudio.ts';
import type { SaveDataV1 } from '../types/game.ts';
import type { AlleyEnvironment3D, AlleyWalker3D } from './AlleyWorld3D.ts';
import {
  MAX_PUDDLE_RIPPLES,
  MAX_RAIN_DROPS,
  MAX_SPARK_SPRITES,
  MAX_STEAM_SPRITES,
  type PooledSpriteParticle,
  type PuddleRipple
} from './Bistro3DTypes.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

export interface EnvironmentFxLights {
  ambientLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  hoodLight: THREE.PointLight;
  grillLight: THREE.PointLight;
  lanternLightL: THREE.PointLight;
  lanternLightR: THREE.PointLight;
  alleyNeonLightL: THREE.PointLight;
  alleyNeonLightR: THREE.PointLight;
  passingHeadlight: THREE.PointLight;
}

export interface EnvironmentFxUpdateArgs {
  dt: number;
  timeSec: number;
  progress01: number;
  save: SaveDataV1;
  isStorm: boolean;
  isFestivalGlow?: boolean;
  isPaused: boolean;
  panFromX: (x: number) => number;
  renderer?: THREE.WebGLRenderer;
  bloomPass?: { strength: number };
}

/**
 * Quản lý môi trường hẻm đêm 360°, mưa rơi Zero-GC, gợn vũng nước, khói/tia lửa, đèn pha quét đường,
 * đồng hồ treo tường, mèo tam thể nhảy giữa kệ/sàn và chuyển màu bầu trời theo ca đêm.
 */
export class EnvironmentFx3D {
  public readonly rainMesh: THREE.InstancedMesh;
  public readonly catLivePos: THREE.Vector3;

  private readonly scene: THREE.Scene;
  private readonly lights: EnvironmentFxLights;
  private readonly audio: ProceduralAsmrAudio;
  private readonly neonPuddles: THREE.Mesh[];
  private readonly fairyBulbMesh: THREE.InstancedMesh;
  private readonly fairyBulbPositions: readonly THREE.Vector3[];
  private readonly fairyBulbMat: THREE.MeshBasicMaterial;
  private readonly volumetricCones: THREE.Mesh[];
  private readonly acFanBlades: THREE.Group[];
  private readonly alleyWalkers: AlleyWalker3D[];
  private readonly flickerNeonMat: THREE.MeshBasicMaterial | null;
  private readonly clockHourHand: THREE.Group;
  private readonly clockMinuteHand: THREE.Group;
  private readonly eaveDripMesh: THREE.InstancedMesh;
  private readonly eaveDripPositions: THREE.Vector3[];
  private readonly decorMap: Record<string, THREE.Group>;
  private readonly catShelfPos: THREE.Vector3;
  private readonly catFloorPos: THREE.Vector3;

  private readonly rainData: Float32Array;
  private readonly rippleGeo: THREE.PlaneGeometry;
  private readonly rippleMat: THREE.MeshBasicMaterial;
  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly puddleRipples: PuddleRipple[] = [];
  private readonly tmpRippleColor = new THREE.Color();
  private readonly skyLanternGeo: THREE.CylinderGeometry;
  private readonly skyLanternMat: THREE.MeshBasicMaterial;
  private readonly skyLanternMesh: THREE.InstancedMesh;
  private readonly skyLanternData: Float32Array;
  private readonly targetHoodColor = new THREE.Color(0xffd796);
  private readonly targetNeonLColor = new THREE.Color(0x38bdf8);
  private readonly steamPool: PooledSpriteParticle[] = [];
  private readonly sparkPool: PooledSpriteParticle[] = [];
  private readonly tempObj = new THREE.Object3D();
  private readonly targetSkyColor = new THREE.Color(0x0b1222);
  private readonly targetKeyColor = new THREE.Color(0xffe1ad);
  private readonly targetLanternColor = new THREE.Color(0xf59e0b);
  private readonly targetNeonRColor = new THREE.Color(0xfb7185);
  private readonly targetAmbSkyColor = new THREE.Color(0x88b4e8);
  private readonly targetBulbColor = new THREE.Color(1.9, 1.55, 0.95);

  private steamCursor = 0;
  private sparkCursor = 0;
  private headlightSweepX = -22;
  private headlightDir = 1;
  private nextHeadlightSec = 7.5;
  private neonFlickerCooldown = 6.5;
  private neonFlickerTimer = 0;
  private catAtFloor = false;
  private catStateTimer = 11;
  private catHopT = 1;
  private lightningAlpha = 0;
  private nextLightningSec = 9;

  constructor(
    scene: THREE.Scene,
    world: AlleyEnvironment3D,
    pbr: BistroPBRBundle,
    lights: EnvironmentFxLights,
    decorMap: Record<string, THREE.Group>,
    audio: ProceduralAsmrAudio,
    catShelfPos: THREE.Vector3,
    catFloorPos: THREE.Vector3
  ) {
    this.scene = scene;
    this.lights = lights;
    this.audio = audio;
    this.neonPuddles = world.neonPuddles;
    this.fairyBulbMesh = world.fairyBulbMesh;
    this.fairyBulbPositions = world.fairyBulbPositions;
    this.fairyBulbMat = world.fairyBulbMat;
    this.volumetricCones = world.volumetricCones;
    this.acFanBlades = world.acFanBlades;
    this.alleyWalkers = world.alleyWalkers;
    this.flickerNeonMat = world.flickerNeonMat;
    this.clockHourHand = world.clockHourHand;
    this.clockMinuteHand = world.clockMinuteHand;
    this.eaveDripMesh = world.eaveDripMesh;
    this.eaveDripPositions = world.eaveDripPositions;
    this.decorMap = decorMap;
    this.catShelfPos = catShelfPos;
    this.catFloorPos = catFloorPos;
    this.catLivePos = catShelfPos.clone();

    // 1. Mưa xiên (InstancedMesh Zero-GC — khởi tạo ma trận ngay & tắt frustumCulled tránh mất mưa khi xoay góc)
    const rainGeo = new THREE.BoxGeometry(0.008, 0.5, 0.008);
    const rainMat = new THREE.MeshBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.36 });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, MAX_RAIN_DROPS);
    this.rainMesh.frustumCulled = false;
    this.rainData = new Float32Array(MAX_RAIN_DROPS * 4);
    for (let i = 0; i < MAX_RAIN_DROPS; i++) {
      const rx = (Math.random() - 0.5) * 32;
      const ry = Math.random() * 13;
      const rz = 7.4 + Math.random() * 10.5;
      this.rainData[i * 4] = rx;
      this.rainData[i * 4 + 1] = ry;
      this.rainData[i * 4 + 2] = rz;
      this.rainData[i * 4 + 3] = 12 + Math.random() * 5;
      this.tempObj.position.set(rx, ry, rz);
      this.tempObj.rotation.set(0, 0, -0.15);
      this.tempObj.scale.setScalar(1);
      this.tempObj.updateMatrix();
      this.rainMesh.setMatrixAt(i, this.tempObj.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rainMesh);

    // 2. Gợn sóng vũng nước trên mặt đường hẻm (gom 22 mesh thành 1 InstancedMesh)
    this.rippleGeo = new THREE.PlaneGeometry(0.62, 0.62);
    this.rippleGeo.userData['shared'] = true;
    this.rippleMat = new THREE.MeshBasicMaterial({
      map: pbr.rippleSpriteTex,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.rippleMesh = new THREE.InstancedMesh(this.rippleGeo, this.rippleMat, MAX_PUDDLE_RIPPLES);
    this.rippleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PUDDLE_RIPPLES; i++) {
      const rx = (Math.random() - 0.5) * 20;
      const rz = 8.3 + Math.random() * 6.5;
      this.puddleRipples.push({
        x: rx,
        z: rz,
        life: Math.random() * 1.1,
        maxLife: 0.8 + Math.random() * 0.5,
        maxScale: 0.7 + Math.random() * 0.7
      });
      this.tempObj.position.set(rx, -0.055, rz);
      this.tempObj.rotation.set(-Math.PI / 2, 0, 0);
      this.tempObj.scale.setScalar(0.2);
      this.tempObj.updateMatrix();
      this.rippleMesh.setMatrixAt(i, this.tempObj.matrix);
      this.rippleMesh.setColorAt(i, this.tmpRippleColor.setScalar(0.4));
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
    if (this.rippleMesh.instanceColor) this.rippleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.rippleMesh);

    // 2B. Đèn hoa đăng bay trên bầu trời đêm (chỉ hiện ở Đêm Hoa Đăng / chủ đề crimson_festival & máy >= balanced)
    const SKY_LANTERN_COUNT = 14;
    this.skyLanternGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.44, 8);
    this.skyLanternMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.05, 1.28, 0.52),
      toneMapped: false,
      transparent: true,
      opacity: 0.9
    });
    this.skyLanternMesh = new THREE.InstancedMesh(this.skyLanternGeo, this.skyLanternMat, SKY_LANTERN_COUNT);
    this.skyLanternMesh.frustumCulled = false;
    this.skyLanternMesh.visible = false;
    this.skyLanternData = new Float32Array(SKY_LANTERN_COUNT * 4);
    for (let i = 0; i < SKY_LANTERN_COUNT; i++) {
      const lx = (Math.random() - 0.5) * 34;
      const ly = 5.5 + Math.random() * 13;
      const lz = i % 2 === 0 ? -13.5 - Math.random() * 6 : 16.5 + Math.random() * 5.5;
      const lSpd = 0.42 + Math.random() * 0.35;
      this.skyLanternData[i * 4] = lx;
      this.skyLanternData[i * 4 + 1] = ly;
      this.skyLanternData[i * 4 + 2] = lz;
      this.skyLanternData[i * 4 + 3] = lSpd;
      this.tempObj.position.set(lx, ly, lz);
      this.tempObj.rotation.set(0, 0, 0);
      this.tempObj.scale.setScalar(1);
      this.tempObj.updateMatrix();
      this.skyLanternMesh.setMatrixAt(i, this.tempObj.matrix);
    }
    this.skyLanternMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skyLanternMesh);

    // 3. Hồ hơi khói mềm & tia lửa ấm (Zero-GC Sprite Pools)
    for (let i = 0; i < MAX_STEAM_SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: pbr.steamSpriteTex,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.steamPool.push({
        sprite,
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.35,
        endScale: 1.0,
        maxOpacity: 0.36,
        life: 0,
        maxLife: 1.4
      });
    }

    for (let i = 0; i < MAX_SPARK_SPRITES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: pbr.glowSpriteTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.sparkPool.push({
        sprite,
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.25,
        endScale: 0.04,
        maxOpacity: 0.9,
        life: 0,
        maxLife: 0.85
      });
    }
  }

  public applyPerformanceSettings(save: SaveDataV1): void {
    this.rainMesh.visible = save.weatherFx;
    this.rainMesh.count = !save.weatherFx
      ? 0
      : save.perfPreset === 'low'
      ? 55
      : save.perfPreset === 'balanced'
      ? 90
      : MAX_RAIN_DROPS;

    for (const p of this.neonPuddles) {
      p.visible = save.weatherFx && save.perfPreset !== 'low';
    }
    for (const c of this.volumetricCones) {
      c.visible = save.perfPreset !== 'low';
    }
    this.rippleMesh.visible = save.weatherFx && save.perfPreset !== 'low';
    this.eaveDripMesh.visible = save.weatherFx && save.perfPreset !== 'low';
  }

  public spawnSteamPuff(x: number, y: number, z: number, darkSmoke: boolean): void {
    const p = this.steamPool[this.steamCursor];
    if (!p) return;
    this.steamCursor = (this.steamCursor + 1) % this.steamPool.length;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.28;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.24;
    p.vx = (Math.random() - 0.5) * 0.14;
    p.vy = darkSmoke ? 0.95 + Math.random() * 0.35 : 0.62 + Math.random() * 0.28;
    p.vz = (Math.random() - 0.5) * 0.1;
    p.startScale = darkSmoke ? 0.38 : 0.32;
    p.endScale = darkSmoke ? 1.25 : 0.98;
    p.maxOpacity = darkSmoke ? 0.48 : 0.32;
    p.life = 0;
    p.maxLife = darkSmoke ? 1.35 : 1.55;
    p.sprite.material.color.setHex(darkSmoke ? 0x3b3533 : 0xfff5e8);
    p.sprite.position.set(p.x, p.y, p.z);
    p.sprite.scale.set(p.startScale, p.startScale, 1);
    p.sprite.material.opacity = 0;
    p.sprite.visible = true;
  }

  public spawnSparkBurst(x: number, y: number, z: number, count: number, colorHex: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.sparkPool[this.sparkCursor];
      if (!p) break;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 0.75 + Math.random() * 0.85;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * speed;
      p.vy = 1.25 + Math.random() * 1.1;
      p.vz = Math.sin(angle) * speed;
      p.startScale = 0.28;
      p.endScale = 0.04;
      p.maxOpacity = 0.92;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.28;
      p.sprite.material.color.setHex(colorHex);
      p.sprite.position.set(p.x, p.y, p.z);
      p.sprite.scale.set(p.startScale, p.startScale, 1);
      p.sprite.material.opacity = p.maxOpacity;
      p.sprite.visible = true;
    }
  }

  public update(args: EnvironmentFxUpdateArgs): void {
    const { dt, timeSec, progress01, save, isStorm, isPaused, panFromX } = args;
    const festival = Boolean(args.isFestivalGlow);
    const prog = Math.max(0, Math.min(1, progress01));

    // Chuyển màu bầu trời, sương mù & ánh đèn theo giờ ca đêm + Chủ Đề Quán (bistroTheme)
    if (prog < 0.4) {
      const k = prog / 0.4;
      this.targetSkyColor.setRGB(0.11 - k * 0.065, 0.082 - k * 0.016, 0.185 - k * 0.05);
      this.targetKeyColor.setRGB(1.0, 0.85 + k * 0.04, 0.66 + k * 0.04);
    } else if (prog < 0.78) {
      this.targetSkyColor.setRGB(0.045, 0.066, 0.135);
      this.targetKeyColor.setRGB(1.0, 0.89, 0.7);
    } else {
      const k = (prog - 0.78) / 0.22;
      this.targetSkyColor.setRGB(0.045 + k * 0.042, 0.066 + k * 0.062, 0.135 + k * 0.085);
      this.targetKeyColor.setRGB(0.95 + k * 0.03, 0.9 + k * 0.04, 0.78 + k * 0.12);
    }
    let targetFogDensity = 0.0185;
    let targetExposure = 1.12;
    if (save.bistroTheme === 'crimson_festival') {
      this.targetSkyColor.r = Math.min(1, this.targetSkyColor.r + 0.055);
      this.targetSkyColor.g = Math.max(0.03, this.targetSkyColor.g * 0.85);
      this.targetLanternColor.setHex(0xef4444);
      this.targetNeonLColor.setHex(0xfb7185);
      this.targetNeonRColor.setHex(0xf97316);
      this.targetHoodColor.setHex(0xffc985);
      this.targetAmbSkyColor.setHex(0xd49a7c);
      this.targetBulbColor.setRGB(2.15, 1.12, 0.78);
      targetFogDensity = 0.016;
      targetExposure = 1.17;
    } else if (save.bistroTheme === 'indigo_rain') {
      this.targetSkyColor.multiplyScalar(0.82);
      this.targetSkyColor.b = Math.min(1, this.targetSkyColor.b + 0.09);
      this.targetLanternColor.setHex(0x60a5fa);
      this.targetNeonLColor.setHex(0x38bdf8);
      this.targetNeonRColor.setHex(0xa855f7);
      this.targetHoodColor.setHex(0xdbeafe);
      this.targetAmbSkyColor.setHex(0x7c9ae8);
      this.targetBulbColor.setRGB(1.18, 1.58, 2.25);
      targetFogDensity = 0.0225;
      targetExposure = 1.06;
    } else {
      this.targetLanternColor.setHex(festival ? 0xfbbf24 : 0xf59e0b);
      this.targetNeonLColor.setHex(0x38bdf8);
      this.targetNeonRColor.setHex(0xfb7185);
      this.targetHoodColor.setHex(0xffd796);
      this.targetAmbSkyColor.setHex(0x88b4e8);
      this.targetBulbColor.setRGB(1.9, 1.55, 0.95);
    }
    const bgCol = this.scene.background as THREE.Color;
    const lerpRate = Math.min(1, dt * 1.8);
    bgCol.lerp(this.targetSkyColor, lerpRate);
    this.lights.keyLight.color.lerp(this.targetKeyColor, lerpRate);
    this.lights.hoodLight.color.lerp(this.targetHoodColor, lerpRate);
    this.lights.lanternLightL.color.lerp(this.targetLanternColor, lerpRate);
    this.lights.lanternLightR.color.lerp(this.targetLanternColor, lerpRate);
    this.lights.alleyNeonLightL.color.lerp(this.targetNeonLColor, lerpRate);
    this.lights.alleyNeonLightR.color.lerp(this.targetNeonRColor, lerpRate);
    this.lights.ambientLight.color.lerp(this.targetAmbSkyColor, lerpRate);
    this.fairyBulbMat.color.lerp(this.targetBulbColor, lerpRate);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(bgCol);
      this.scene.fog.density += (targetFogDensity - this.scene.fog.density) * lerpRate;
    }
    if (args.renderer) {
      args.renderer.toneMappingExposure += (targetExposure - args.renderer.toneMappingExposure) * lerpRate;
    }
    if (args.bloomPass && save.perfPreset !== 'low') {
      const baseBloom = save.perfPreset === 'high' ? 0.36 : 0.24;
      args.bloomPass.strength = baseBloom + (festival || save.bistroTheme === 'crimson_festival' ? 0.08 : 0);
    }

    // Đồng hồ treo tường 3D chạy kim giờ & kim phút thật
    const shiftMinutes = 17 * 60 + 30 + prog * 510 + (timeSec * 0.45) % 60;
    this.clockHourHand.rotation.z = -((shiftMinutes / 60) % 12) * ((Math.PI * 2) / 12);
    this.clockMinuteHand.rotation.z = -(shiftMinutes % 60) * ((Math.PI * 2) / 60);

    this.lights.grillLight.intensity = 2.4 + Math.sin(timeSec * 7.8) * 0.45;
    const lanternBase = festival ? 4.65 : 3.3;
    const lanternFreq = festival ? 2.8 : 2.0;
    const lanternAmp = festival ? 0.4 : 0.25;
    this.lights.lanternLightL.intensity = lanternBase + Math.sin(timeSec * lanternFreq) * lanternAmp;
    this.lights.lanternLightR.intensity = lanternBase + Math.sin(timeSec * lanternFreq + 1.3) * lanternAmp;

    const showSkyLanterns =
      (festival || save.bistroTheme === 'crimson_festival') &&
      save.perfPreset !== 'low' &&
      save.weatherFx;
    this.skyLanternMesh.visible = showSkyLanterns;
    if (showSkyLanterns) {
      const lCount = this.skyLanternData.length / 4;
      for (let i = 0; i < lCount; i++) {
        const b = i * 4;
        let lx = this.skyLanternData[b]!;
        let ly = this.skyLanternData[b + 1]!;
        const lz = this.skyLanternData[b + 2]!;
        const spd = this.skyLanternData[b + 3]!;
        ly += spd * dt;
        lx += Math.sin(timeSec * 0.65 + i * 1.7) * 0.18 * dt;
        if (ly > 19.5) {
          ly = 5.0;
          lx = (Math.random() - 0.5) * 34;
        }
        this.skyLanternData[b] = lx;
        this.skyLanternData[b + 1] = ly;
        this.tempObj.position.set(lx, ly, lz);
        this.tempObj.rotation.set(0, timeSec * 0.3 + i, Math.sin(timeSec * 1.1 + i) * 0.08);
        this.tempObj.scale.setScalar(0.85 + Math.sin(timeSec * 2.2 + i) * 0.12);
        this.tempObj.updateMatrix();
        this.skyLanternMesh.setMatrixAt(i, this.tempObj.matrix);
      }
      this.skyLanternMesh.instanceMatrix.needsUpdate = true;
    }

    if (save.perfPreset !== 'low') {
      const bulbBase = festival ? 1.05 : 0.9;
      const bulbAmp = festival ? 0.2 : 0.14;
      for (let i = 0; i < this.fairyBulbPositions.length; i++) {
        const bp = this.fairyBulbPositions[i]!;
        this.tempObj.position.copy(bp);
        this.tempObj.rotation.set(0, 0, 0);
        this.tempObj.scale.setScalar(bulbBase + Math.sin(timeSec * 2.8 + i * 0.85) * bulbAmp);
        this.tempObj.updateMatrix();
        this.fairyBulbMesh.setMatrixAt(i, this.tempObj.matrix);
      }
      this.fairyBulbMesh.instanceMatrix.needsUpdate = true;
      for (const ac of this.acFanBlades) {
        ac.rotation.x += dt * 6.0;
      }
      if (this.flickerNeonMat) {
        if (this.neonFlickerTimer > 0) {
          this.neonFlickerTimer = Math.max(0, this.neonFlickerTimer - dt);
          const dip = Math.sin(this.neonFlickerTimer * 42) > 0.15 ? 1.35 : 0.42;
          this.flickerNeonMat.color.setRGB(dip, dip, dip);
          if (this.lights.alleyNeonLightR.visible) {
            this.lights.alleyNeonLightR.intensity = dip > 1 ? 3.6 : 1.05;
          }
        } else {
          this.flickerNeonMat.color.setRGB(0.96, 0.96, 0.96);
          if (this.lights.alleyNeonLightR.visible) {
            this.lights.alleyNeonLightR.intensity = 3.6;
          }
          this.neonFlickerCooldown -= dt;
          if (this.neonFlickerCooldown <= 0) {
            this.neonFlickerTimer = 0.28;
            this.neonFlickerCooldown = 7 + Math.random() * 6;
          }
        }
      }

      if (this.lights.passingHeadlight.intensity > 0) {
        this.headlightSweepX += this.headlightDir * dt * 17.5;
        this.lights.passingHeadlight.position.x = this.headlightSweepX;
        if (Math.abs(this.headlightSweepX) > 25) {
          this.lights.passingHeadlight.intensity = 0;
          this.lights.passingHeadlight.visible = false;
        }
      } else if (!isPaused) {
        this.nextHeadlightSec -= dt;
        if (this.nextHeadlightSec <= 0) {
          this.headlightDir = Math.random() > 0.5 ? 1 : -1;
          this.headlightSweepX = -this.headlightDir * 24;
          this.lights.passingHeadlight.position.set(this.headlightSweepX, 1.25, 12.2);
          this.lights.passingHeadlight.visible = true;
          this.lights.passingHeadlight.intensity = 8.5;
          this.audio.playPassingScooter(this.headlightDir > 0 ? 1 : -1);
          this.nextHeadlightSec = 13 + Math.random() * 9;
        }
      }
    } else {
      this.lights.passingHeadlight.intensity = 0;
      this.lights.passingHeadlight.visible = false;
    }

    for (const w of this.alleyWalkers) {
      w.root.position.x += w.direction * w.speed * dt;
      w.body.position.y = Math.abs(Math.sin(timeSec * 5.2 + w.phase)) * 0.055;
      if (w.direction > 0 && w.root.position.x > 17.5) w.root.position.x = -17.5;
      if (w.direction < 0 && w.root.position.x < -17.5) w.root.position.x = 17.5;
    }

    this.audio.setWeather(isStorm);
    const windMult = (isStorm ? 2.1 : 1.0) + Math.sin(timeSec * 0.71) * 0.15;
    const lanterns = this.decorMap['lantern_silk'];
    const lanternSway = Math.sin(timeSec * (1.4 * windMult)) * (0.14 * windMult);
    this.lights.lanternLightL.position.x = -7.6 + lanternSway;
    this.lights.lanternLightR.position.x = 7.6 - lanternSway;
    if (lanterns && lanterns.visible) {
      lanterns.children.forEach((l, i) => {
        l.rotation.z = Math.sin(timeSec * (1.4 * windMult) + i * 1.6) * (0.075 * windMult);
      });
    }
    const noren = this.decorMap['noren_curtain'];
    if (noren && noren.visible) {
      noren.children.forEach((f, i) => {
        if (i > 0) f.rotation.x = Math.sin(timeSec * (1.8 * windMult) + i * 0.55) * (0.08 * windMult);
      });
    }
    const fan = this.decorMap['smart_fryer_timer'];
    if (fan && fan.visible) {
      const blades = fan.getObjectByName('fan-blades');
      if (blades) blades.rotation.x += dt * (7.5 + Math.sin(timeSec) * 0.2);
      if (!isPaused) this.audio.tickFan(dt, panFromX(fan.position.x));
    }
    const lucky = this.decorMap['lucky_cat_gold'];
    if (lucky && lucky.visible) {
      const paw = lucky.getObjectByName('lucky-paw');
      if (paw) paw.rotation.x = Math.sin(timeSec * 5.0) * 0.52;
    }
    const cat = this.decorMap['calico_cat'];
    if (cat && cat.visible) {
      const actor = cat.getObjectByName('cat-actor');
      if (actor) {
        this.catStateTimer -= dt;
        if (this.catStateTimer <= 0 && this.catHopT >= 1) {
          this.catAtFloor = !this.catAtFloor;
          if (this.catAtFloor && !isPaused) this.audio.playCatPurr(panFromX(this.catLivePos.x));
          this.catHopT = 0;
          this.catStateTimer = this.catAtFloor ? 12 : 14;
        }
        if (this.catHopT < 1) {
          this.catHopT = Math.min(1, this.catHopT + dt * 0.72);
          const fromPos = this.catAtFloor ? this.catShelfPos : this.catFloorPos;
          const toPos = this.catAtFloor ? this.catFloorPos : this.catShelfPos;
          const ease = this.catHopT * this.catHopT * (3 - 2 * this.catHopT);
          this.catLivePos.lerpVectors(fromPos, toPos, ease);
          this.catLivePos.y += Math.sin(this.catHopT * Math.PI) * 0.75;
          actor.rotation.y = Math.atan2(toPos.x - fromPos.x, toPos.z - fromPos.z) - Math.PI / 2;
        } else {
          this.catLivePos.copy(this.catAtFloor ? this.catFloorPos : this.catShelfPos);
          actor.rotation.y = this.catAtFloor ? -Math.PI / 2 : 0;
        }
        actor.position.copy(this.catLivePos);
        actor.scale.y = 1 + Math.sin(timeSec * 2.2) * 0.035;
        const tail = actor.getObjectByName('cat-tail');
        if (tail) tail.rotation.z = Math.sin(timeSec * 3.1) * 0.25;
        const catSh = actor.getObjectByName('cat-shadow');
        if (catSh) catSh.visible = this.catAtFloor && this.catHopT >= 0.98;
      }
    }

    if (save.weatherFx && this.rainMesh.count > 0) {
      const speedMult = isStorm ? 1.38 : 1.0;
      for (let i = 0; i < this.rainMesh.count; i++) {
        const base = i * 4;
        let x = this.rainData[base]!;
        let y = this.rainData[base + 1]!;
        const z = this.rainData[base + 2]!;
        const spd = this.rainData[base + 3]! * speedMult;
        y -= spd * dt;
        x -= 2.0 * dt;
        if (y < -0.06) {
          y = 12.5 + Math.random() * 2;
          x = (Math.random() - 0.5) * 32;
        }
        this.rainData[base] = x;
        this.rainData[base + 1] = y;
        this.tempObj.position.set(x, y, z);
        this.tempObj.rotation.set(0, 0, -0.15);
        this.tempObj.scale.setScalar(1);
        this.tempObj.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.tempObj.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;

      if (save.perfPreset !== 'low') {
        for (let i = 0; i < this.puddleRipples.length; i++) {
          const r = this.puddleRipples[i]!;
          r.life += dt;
          if (r.life >= r.maxLife) {
            r.life = 0;
            r.x = (Math.random() - 0.5) * 20;
            r.z = 8.3 + Math.random() * 6.5;
          }
          const t = r.life / r.maxLife;
          this.tempObj.position.set(r.x, -0.055, r.z);
          this.tempObj.rotation.set(-Math.PI / 2, 0, 0);
          this.tempObj.scale.setScalar(0.18 + t * r.maxScale);
          this.tempObj.updateMatrix();
          this.rippleMesh.setMatrixAt(i, this.tempObj.matrix);
          this.rippleMesh.setColorAt(i, this.tmpRippleColor.setScalar(Math.max(0, 1 - t)));
        }
        this.rippleMesh.instanceMatrix.needsUpdate = true;
        if (this.rippleMesh.instanceColor) this.rippleMesh.instanceColor.needsUpdate = true;

        for (let i = 0; i < this.eaveDripPositions.length; i++) {
          const p = this.eaveDripPositions[i]!;
          p.y -= dt * (3.6 + (i % 3) * 0.65);
          if (p.y < -0.02) {
            p.y = 3.04;
          }
          this.tempObj.position.copy(p);
          this.tempObj.rotation.set(0, 0, 0);
          this.tempObj.scale.set(0.75, 1.8, 0.75);
          this.tempObj.updateMatrix();
          this.eaveDripMesh.setMatrixAt(i, this.tempObj.matrix);
        }
        this.eaveDripMesh.instanceMatrix.needsUpdate = true;
      }

      if (isStorm && !isPaused && save.perfPreset !== 'low') {
        this.nextLightningSec -= dt;
        if (this.nextLightningSec <= 0) {
          this.lightningAlpha = 1.0;
          this.audio.playDistantThunder((Math.random() - 0.5) * 1.1);
          this.nextLightningSec = 8.5 + Math.random() * 6;
        }
      }
      if (this.lightningAlpha > 0) {
        this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.5);
        this.lights.ambientLight.intensity = 0.72 + this.lightningAlpha * 0.58;
      }
    }

    this.stepPool(this.steamPool, dt, timeSec, true);
    this.stepPool(this.sparkPool, dt, timeSec, false);
  }

  private stepPool(pool: PooledSpriteParticle[], dt: number, timeSec: number, drift: boolean): void {
    for (const p of pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += (p.vx + (drift ? Math.sin(timeSec * 2.4 + p.y) * 0.14 : 0)) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const scale = p.startScale + (p.endScale - p.startScale) * t;
      const alpha = t < 0.2 ? (t / 0.2) * p.maxOpacity : (1 - (t - 0.2) / 0.8) * p.maxOpacity;
      p.sprite.position.set(p.x, p.y, p.z);
      p.sprite.scale.set(scale, scale, 1);
      p.sprite.material.opacity = Math.max(0, alpha);
    }
  }

  public dispose(): void {
    this.scene.remove(this.rainMesh, this.rippleMesh, this.skyLanternMesh);
    this.rainMesh.geometry.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
    this.rainMesh.dispose();
    this.rippleGeo.dispose();
    this.rippleMat.dispose();
    this.rippleMesh.dispose();
    this.skyLanternGeo.dispose();
    this.skyLanternMat.dispose();
    this.skyLanternMesh.dispose();
    for (const p of this.steamPool) {
      this.scene.remove(p.sprite);
      p.sprite.material.dispose();
    }
    for (const p of this.sparkPool) {
      this.scene.remove(p.sprite);
      p.sprite.material.dispose();
    }
  }
}
