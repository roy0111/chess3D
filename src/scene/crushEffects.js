import * as THREE from 'three';

/**
 * Manages dramatic 3D Crush visual effects when a piece captures another:
 * - Shattering 3D CD-iridescent shards with gravity and board bounce
 * - Expanding glowing shockwave ring
 * - Vertical impact flash column
 * - Brief damped camera shake
 */
export class CrushFXManager {
  constructor(scene) {
    this.scene = scene;
    this.shards = [];
    this.rings = [];
    this.flashes = [];
    this.shakeIntensity = 0;
    this.enabled = true;
    this.cameraShakeEnabled = true;

    this.shardGeos = [
      new THREE.TetrahedronGeometry(0.11, 0),
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.BoxGeometry(0.12, 0.06, 0.09),
    ];
  }

  /**
   * Triggers a full 3D shatter & shockwave explosion at `worldPos`.
   * @param {THREE.Vector3} worldPos
   * @param {'w'|'b'} victimColor
   * @param {number} victimValue - 1..9 scales explosion intensity
   */
  triggerCrush(worldPos, victimColor, victimValue = 3, customHex = null) {
    if (!this.enabled) return;

    const shardCount = 18 + Math.min(18, victimValue * 2);
    const customColor = customHex !== null ? new THREE.Color(customHex) : null;
    const baseHSL = { h: victimColor === 'w' ? 0.56 : 0.82, s: 0.9, l: 0.6 };
    if (customColor) customColor.getHSL(baseHSL);

    for (let i = 0; i < shardCount; i++) {
      const geo = this.shardGeos[i % this.shardGeos.length];
      const hue = (baseHSL.h + (i / shardCount) * 0.35) % 1.0;
      const col = new THREE.Color().setHSL(hue, Math.max(0.75, baseHSL.s), Math.max(0.5, Math.min(0.76, baseHSL.l + 0.1)));

      const mat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.45,
        metalness: 0.9,
        roughness: 0.12,
        iridescence: 1.0,
        transparent: true,
        opacity: 1.0,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.35,
        0.35 + Math.random() * 0.75,
        worldPos.z + (Math.random() - 0.5) * 0.35
      );
      mesh.scale.setScalar(0.65 + Math.random() * 0.85);
      mesh.castShadow = true;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 3.8 + victimValue * 0.14;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.6 + Math.random() * 4.2,
        Math.sin(angle) * speed
      );

      const rotVel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );

      this.scene.add(mesh);
      this.shards.push({
        mesh,
        vel,
        rotVel,
        age: 0,
        maxAge: 1.15 + Math.random() * 0.55,
      });
    }

    // Expanding shockwave ring
    const ringGeo = new THREE.RingGeometry(0.18, 0.32, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: customHex !== null ? customHex : victimColor === 'w' ? 0x38bdf8 : 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(worldPos.x, 0.04, worldPos.z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, age: 0, maxAge: 0.65 });

    // Vertical prismatic impact burst beam
    const flashGeo = new THREE.CylinderGeometry(0.08, 0.42, 2.2, 20, 1, true);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.set(worldPos.x, 1.1, worldPos.z);
    this.scene.add(flash);
    this.flashes.push({ mesh: flash, age: 0, maxAge: 0.35 });

    if (this.cameraShakeEnabled) {
      this.shakeIntensity = Math.min(0.32, 0.12 + victimValue * 0.022);
    }
  }

  getCameraShakeOffset() {
    if (this.shakeIntensity <= 0.001) return new THREE.Vector3(0, 0, 0);
    return new THREE.Vector3(
      (Math.random() - 0.5) * this.shakeIntensity,
      (Math.random() - 0.5) * this.shakeIntensity * 0.7,
      (Math.random() - 0.5) * this.shakeIntensity
    );
  }

  update(dt) {
    // Decay camera shake
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.95);
    }

    // Update flying CD shards with gravity & bounce
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.shards.splice(i, 1);
        continue;
      }

      s.vel.y -= 13.5 * dt; // Gravity
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;

      // Bounce off board surface
      if (s.mesh.position.y < 0.05 && Math.abs(s.mesh.position.x) < 6.4 && Math.abs(s.mesh.position.z) < 6.4) {
        s.mesh.position.y = 0.05;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.74;
        s.vel.z *= 0.74;
      }

      const lifeT = s.age / s.maxAge;
      if (lifeT > 0.55) {
        const fade = 1 - (lifeT - 0.55) / 0.45;
        s.mesh.material.opacity = fade;
        s.mesh.scale.multiplyScalar(0.985);
      }
    }

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = 1 + t * 5.2;
      r.mesh.scale.setScalar(scale);
      r.mesh.material.opacity = (1 - t) * 0.9;
    }

    // Update impact flash pillars
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += dt;
      if (f.age >= f.maxAge) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      const t = f.age / f.maxAge;
      f.mesh.scale.set(1 + t * 1.4, 1 + t * 0.5, 1 + t * 1.4);
      f.mesh.material.opacity = (1 - t) * 0.65;
    }
  }
}

