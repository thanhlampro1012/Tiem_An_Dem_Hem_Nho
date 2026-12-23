import * as THREE from 'three';
import type { StationId } from '../types/game.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

export type BeaconTone = 'amber' | 'green' | 'orange';

/**
 * Quản lý khay gỗ sơn mài, dụng cụ nấu ăn góc nhìn thứ nhất và vòng tròn highlight mục tiêu 3D.
 */
export class FirstPersonRig3D {
  public readonly trayGroup: THREE.Group;
  public readonly toolGroup: THREE.Group;
  public readonly targetBeacon: THREE.Mesh;

  private readonly ladleTool: THREE.Group;
  private readonly tongsTool: THREE.Group;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private trayLift = 0;
  private swingT = 0;

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene, pbr: BistroPBRBundle) {
    // 1. Khay gỗ sơn mài gắn tầm mắt góc nhìn thứ nhất (giữ 3 child đầu làm đế & viền, kéo gọn tránh cắm quầy)
    this.trayGroup = new THREE.Group();
    this.trayGroup.position.set(0, -0.68, -0.62);
    this.trayGroup.scale.setScalar(0.62);
    const fpBase = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.46), pbr.tableWoodMat);
    const fpRimF = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.075, 0.035), pbr.darkTimberMat);
    fpRimF.position.set(0, 0.02, 0.23);
    const fpRimB = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.075, 0.035), pbr.darkTimberMat);
    fpRimB.position.set(0, 0.02, -0.23);
    // 2 bàn tay nắm viền khay gắn lên fpBase để giữ đúng 3 child trực tiếp trong trayGroup
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.62 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.72 });
    for (const side of [-1, 1] as const) {
      const handGrip = new THREE.Group();
      handGrip.position.set(side * 0.37, 0.02, 0.06);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
      palm.scale.set(0.92, 0.82, 1.15);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.045, 0.022, 10), pbr.brassMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.02, -0.01, 0.06);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.056, 0.18, 10), sleeveMat);
      forearm.rotation.x = Math.PI / 2;
      forearm.position.set(side * 0.03, -0.02, 0.16);
      handGrip.add(palm, cuff, forearm);
      fpBase.add(handGrip);
    }
    this.trayGroup.add(fpBase, fpRimF, fpRimB);
    this.trayGroup.visible = false;
    camera.add(this.trayGroup);

    // 2. Dụng cụ trên tay góc nhìn thứ nhất (muôi gỗ/đồng & kẹp nướng)
    this.toolGroup = new THREE.Group();
    this.toolGroup.position.set(0.36, -0.38, -0.56);

    // Muôi gỗ/đồng (dùng cho bếp mì / chiên / quầy nước)
    this.ladleTool = new THREE.Group();
    const lHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.42, 8), pbr.darkTimberMat);
    lHandle.rotation.x = Math.PI * 0.32;
    lHandle.position.set(0, 0, -0.02);
    const lBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      pbr.brassMat
    );
    lBowl.position.set(0, 0.095, -0.2);
    lBowl.rotation.x = -0.35;
    this.ladleTool.add(lHandle, lBowl);
    this.ladleTool.visible = false;

    // Kẹp / chổi nướng (dùng cho vỉ nướng)
    this.tongsTool = new THREE.Group();
    const tArmL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.38), pbr.brushedSteelMat);
    tArmL.position.set(-0.022, 0.02, -0.1);
    tArmL.rotation.y = -0.08;
    const tArmR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.38), pbr.brushedSteelMat);
    tArmR.position.set(0.022, 0.02, -0.1);
    tArmR.rotation.y = 0.08;
    const tPivot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.048, 8), pbr.brassMat);
    tPivot.rotation.z = Math.PI / 2;
    tPivot.position.set(0, 0.02, 0.08);
    this.tongsTool.add(tArmL, tArmR, tPivot);
    this.tongsTool.visible = false;

    const handSleeve = new THREE.Group();
    handSleeve.position.set(0.03, -0.1, 0.14);
    const toolPalm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    toolPalm.scale.set(0.95, 0.88, 1.1);
    const wristRing = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.025, 10), pbr.brassMat);
    wristRing.rotation.x = Math.PI * 0.42;
    wristRing.position.set(0.015, -0.045, 0.07);
    const toolSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.26, 10), sleeveMat);
    toolSleeve.rotation.x = Math.PI * 0.42;
    toolSleeve.position.set(0.04, -0.095, 0.19);
    handSleeve.add(toolPalm, wristRing, toolSleeve);

    this.toolGroup.add(this.ladleTool, this.tongsTool, handSleeve);
    this.toolGroup.visible = false;
    camera.add(this.toolGroup);

    // 3. Vòng tròn highlight 3D mềm đặt ngay tại mục tiêu đang ngắm
    const beaconGeo = new THREE.RingGeometry(0.56, 0.72, 28);
    beaconGeo.userData['shared'] = true;
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.beaconMat.userData['shared'] = true;
    this.targetBeacon = new THREE.Mesh(beaconGeo, this.beaconMat);
    this.targetBeacon.rotation.x = -Math.PI / 2;
    this.targetBeacon.position.set(0, 0.04, 0);
    this.targetBeacon.visible = false;
    scene.add(this.targetBeacon);
  }

  public triggerSwing(): void {
    this.swingT = 1.0;
  }

  public update(
    dt: number,
    timeSec: number,
    firstPersonMode: boolean,
    hasHeldDishes: boolean,
    chefMoving: boolean,
    fpBobPhase: number,
    yawVel: number,
    traySwayZ: number,
    reducedMotion: boolean,
    focusedStation: StationId | null
  ): void {
    const targetLift = firstPersonMode && hasHeldDishes ? 1 : 0;
    this.trayLift += (targetLift - this.trayLift) * Math.min(1, dt * 11);
    if (this.trayLift < 0.015) {
      this.trayGroup.visible = false;
    } else {
      this.trayGroup.visible = firstPersonMode;
      const bobTray = reducedMotion ? 0 : chefMoving ? Math.abs(Math.sin(fpBobPhase)) * 0.024 : Math.sin(timeSec * 1.9) * 0.005;
      const yPos = -0.78 + this.trayLift * 0.34 - bobTray;
      this.trayGroup.position.set(yawVel, yPos, -0.78);
      this.trayGroup.rotation.set(traySwayZ * 0.6, 0, -yawVel * 0.9);
    }

    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt * 4.2);
    }
    const showTool = firstPersonMode && !hasHeldDishes && focusedStation !== null;
    this.toolGroup.visible = showTool;
    if (showTool) {
      this.ladleTool.visible = focusedStation !== 'grill';
      this.tongsTool.visible = focusedStation === 'grill';
      const swingArc = Math.sin(this.swingT * Math.PI);
      const idleBob = reducedMotion ? 0 : Math.sin(timeSec * 2.2) * 0.01;
      this.toolGroup.position.set(0.36 - swingArc * 0.08, -0.38 + idleBob + swingArc * 0.06, -0.56 - swingArc * 0.14);
      this.toolGroup.rotation.set(-swingArc * 0.58, swingArc * 0.22, -swingArc * 0.18);
    }
  }

  public updateBeacon(
    visible: boolean,
    x: number,
    y: number,
    z: number,
    tone: BeaconTone,
    timeSec: number,
    scaleBase = 1.0
  ): void {
    this.targetBeacon.visible = visible;
    if (!visible) return;
    this.targetBeacon.position.set(x, y + 0.045, z);
    const pulse = 1 + Math.sin(timeSec * 5.0) * 0.07;
    this.targetBeacon.scale.setScalar(scaleBase * pulse);
    const hex = tone === 'green' ? 0x4ade80 : tone === 'orange' ? 0xf97316 : 0xfbbf24;
    if (this.beaconMat.color.getHex() !== hex) {
      this.beaconMat.color.setHex(hex);
    }
    this.beaconMat.opacity = 0.52 + Math.sin(timeSec * 5.0) * 0.18;
  }

  public dispose(): void {
    this.targetBeacon.geometry.dispose();
    this.beaconMat.dispose();
  }
}
