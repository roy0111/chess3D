import * as THREE from 'three';

export const BACKGROUND_LAYOUTS = [
  {
    id: 'cd-studio',
    name: 'Prismatic CD Studio',
    subtitle: 'Spinning holographic CD stage with dual studio rim lights',
    previewGradient: 'linear-gradient(135deg, #0b1026 0%, #312e81 45%, #ec4899 75%, #22d3ee 100%)',
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon Arena',
    subtitle: 'Synthwave horizon grid with glowing monolith pillars',
    previewGradient: 'linear-gradient(135deg, #070214 0%, #581c87 55%, #06b6d4 100%)',
  },
  {
    id: 'royal-marble',
    name: 'Royal Marble Hall',
    subtitle: 'Grand palace colonnade in warm golden chandelier light',
    previewGradient: 'linear-gradient(135deg, #2d1f16 0%, #92663a 55%, #f5e2c4 100%)',
  },
  {
    id: 'cosmic-nebula',
    name: 'Cosmic Nebula',
    subtitle: 'Deep space starfield with ringed planet and floating crystals',
    previewGradient: 'linear-gradient(135deg, #030712 0%, #1e1b4b 45%, #0f766e 100%)',
  },
  {
    id: 'zen-garden',
    name: 'Zen Twilight Pond',
    subtitle: 'Moonlit water ripples, glowing paper lanterns & fireflies',
    previewGradient: 'linear-gradient(135deg, #04151f 0%, #114b5f 55%, #f59e0b 100%)',
  },
];

function createGradientSkyDome(topHex, midHex, bottomHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, midHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false });
  return new THREE.Mesh(new THREE.SphereGeometry(85, 32, 24), mat);
}

function createGiantCDFloorTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#090d1b';
  ctx.fillRect(0, 0, size, size);

  // Rainbow diffraction rays radiating from center like a giant Compact Disc
  const slices = 240;
  for (let i = 0; i < slices; i++) {
    const a0 = (i / slices) * Math.PI * 2;
    const a1 = ((i + 1.4) / slices) * Math.PI * 2;
    const hue = ((i * 1080) / slices) % 360;
    const radGrad = ctx.createRadialGradient(cx, cy, 130, cx, cy, 480);
    radGrad.addColorStop(0, 'rgba(10,14,30,0)');
    radGrad.addColorStop(0.25, `hsla(${hue}, 92%, 58%, 0.34)`);
    radGrad.addColorStop(0.68, `hsla(${(hue + 50) % 360}, 90%, 55%, 0.22)`);
    radGrad.addColorStop(1, 'rgba(9,13,27,0)');
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 480, a0, a1);
    ctx.closePath();
    ctx.fillStyle = radGrad;
    ctx.fill();
  }

  // Concentric CD data tracks
  for (let r = 140; r < 490; r += 6) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 18 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(130,200,255,0.06)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCyberGridTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#070312';
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  ctx.strokeStyle = '#d946ef';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 10;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export class EnvironmentManager {
  constructor(scene, renderer, board3D) {
    this.scene = scene;
    this.renderer = renderer;
    this.board3D = board3D;
    this.envGroup = new THREE.Group();
    this.lightGroup = new THREE.Group();
    this.scene.add(this.envGroup);
    this.scene.add(this.lightGroup);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.currentEnvRT = null;

    this.animatedObjects = [];
    this.currentLayoutId = null;
  }

  _buildStudioEnvMap(palette) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(palette.bg);

    // Colorful emissive studio panels so CD pieces reflect rich rainbow/metallic highlights
    const panelGeo = new THREE.PlaneGeometry(10, 6);
    const placements = [
      { pos: [0, 8, 0], rot: [Math.PI / 2, 0, 0], color: palette.panelTop },
      { pos: [10, 4, 6], rot: [0, -Math.PI / 2.6, 0], color: palette.panelA },
      { pos: [-10, 4, -6], rot: [0, Math.PI / 2.6, 0], color: palette.panelB },
      { pos: [0, 4, -11], rot: [0, 0, 0], color: palette.panelC },
      { pos: [0, 4, 11], rot: [0, Math.PI, 0], color: palette.panelD },
    ];
    for (const p of placements) {
      const m = new THREE.Mesh(
        panelGeo,
        new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
      );
      m.position.set(...p.pos);
      m.rotation.set(...p.rot);
      envScene.add(m);
    }

    if (this.currentEnvRT) {
      this.currentEnvRT.dispose();
    }
    this.currentEnvRT = this.pmrem.fromScene(envScene, 0.035);
    this.scene.environment = this.currentEnvRT.texture;
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  _addBaseLights({ ambientColor, ambientInt, keyColor, keyInt, keyPos, rimAColor, rimAInt, rimBColor, rimBInt }) {
    const hemi = new THREE.HemisphereLight(ambientColor, 0x0c0e1a, ambientInt);
    this.lightGroup.add(hemi);

    const key = new THREE.DirectionalLight(keyColor, keyInt);
    key.position.set(...keyPos);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 35;
    key.shadow.camera.left = -12.5;
    key.shadow.camera.right = 12.5;
    key.shadow.camera.top = 12.5;
    key.shadow.camera.bottom = -12.5;
    key.shadow.bias = -0.0005;
    this.lightGroup.add(key);

    const rimA = new THREE.PointLight(rimAColor, rimAInt, 32);
    rimA.position.set(-8.5, 6.5, -7);
    this.lightGroup.add(rimA);

    const rimB = new THREE.PointLight(rimBColor, rimBInt, 32);
    rimB.position.set(8.5, 5.8, 7.5);
    this.lightGroup.add(rimB);
  }

  setLayout(layoutId) {
    if (this.currentLayoutId === layoutId) return;
    this.currentLayoutId = layoutId;

    this._clearGroup(this.envGroup);
    this._clearGroup(this.lightGroup);
    this.animatedObjects = [];

    switch (layoutId) {
      case 'cyber-neon':
        this._buildCyberNeon();
        break;
      case 'royal-marble':
        this._buildRoyalMarble();
        break;
      case 'cosmic-nebula':
        this._buildCosmicNebula();
        break;
      case 'zen-garden':
        this._buildZenGarden();
        break;
      case 'cd-studio':
      default:
        this._buildCDStudio();
        break;
    }
  }

  _buildCDStudio() {
    this.scene.fog = new THREE.FogExp2(0x090d1c, 0.02);
    this.envGroup.add(createGradientSkyDome('#070b18', '#141b38', '#090d1c'));

    this._buildStudioEnvMap({
      bg: 0x10162d,
      panelTop: 0xffffff,
      panelA: 0x38bdf8,
      panelB: 0xf472b6,
      panelC: 0xa855f7,
      panelD: 0xfde047,
    });

    this._addBaseLights({
      ambientColor: 0xdbeafe,
      ambientInt: 1.0,
      keyColor: 0xffffff,
      keyInt: 2.3,
      keyPos: [7, 14, 9],
      rimAColor: 0x38bdf8,
      rimAInt: 45,
      rimBColor: 0xf472b6,
      rimBInt: 42,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xdce4f7,
      darkTile: 0x202944,
      frame: 0x101526,
      trim: 0x7dd3fc,
      trimEmissive: 0x2563eb,
      tray: 0x0f1526,
    });

    // Giant spinning holographic Compact Disc stage floor
    const cdFloor = new THREE.Mesh(
      new THREE.CircleGeometry(23, 72),
      new THREE.MeshStandardMaterial({
        map: createGiantCDFloorTexture(),
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    cdFloor.rotation.x = -Math.PI / 2;
    cdFloor.position.y = -0.82;
    cdFloor.receiveShadow = true;
    this.envGroup.add(cdFloor);
    this.animatedObjects.push({ obj: cdFloor, type: 'spinZ', speed: 0.14 });

    // Floating holographic prism rings orbiting around the stage
    const ringColors = [0x38bdf8, 0xe879f9, 0x34d399];
    for (let i = 0; i < 3; i++) {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(12.2 + i * 2.4, 0.055, 12, 96),
        new THREE.MeshBasicMaterial({
          color: ringColors[i],
          transparent: true,
          opacity: 0.45 - i * 0.08,
        })
      );
      torus.rotation.x = Math.PI / 2 + (i - 1) * 0.1;
      torus.position.y = -0.35 + i * 0.55;
      this.envGroup.add(torus);
      this.animatedObjects.push({ obj: torus, type: 'wobble', speed: 0.5 + i * 0.25, baseY: torus.position.y });
    }
  }

  _buildCyberNeon() {
    this.scene.fog = new THREE.FogExp2(0x090218, 0.022);
    this.envGroup.add(createGradientSkyDome('#05010d', '#1e063d', '#0b041f'));

    this._buildStudioEnvMap({
      bg: 0x15062b,
      panelTop: 0x67e8f9,
      panelA: 0xe879f9,
      panelB: 0x22d3ee,
      panelC: 0xc026d3,
      panelD: 0x38bdf8,
    });

    this._addBaseLights({
      ambientColor: 0xc084fc,
      ambientInt: 0.95,
      keyColor: 0xf0f9ff,
      keyInt: 2.1,
      keyPos: [6, 14, 8],
      rimAColor: 0x06b6d4,
      rimAInt: 55,
      rimBColor: 0xd946ef,
      rimBInt: 55,
    });

    this.board3D.applyThemePalette({
      lightTile: 0x99f6e4,
      darkTile: 0x1b0b33,
      frame: 0x0b0518,
      trim: 0x22d3ee,
      trimEmissive: 0x0891b2,
      tray: 0x100720,
    });

    // Infinite neon cyber grid floor
    const gridFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({
        map: createCyberGridTexture(),
        roughness: 0.35,
        metalness: 0.6,
        emissive: new THREE.Color(0x2e1065),
        emissiveIntensity: 0.45,
      })
    );
    gridFloor.rotation.x = -Math.PI / 2;
    gridFloor.position.y = -0.8;
    gridFloor.receiveShadow = true;
    this.envGroup.add(gridFloor);

    // Neon monolith pillars ringing the arena
    const pillarGeo = new THREE.BoxGeometry(0.65, 11, 0.65);
    const stripGeo = new THREE.BoxGeometry(0.14, 10.5, 0.72);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x120826, metalness: 0.85, roughness: 0.25 });
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = 17.5;
      const g = new THREE.Group();
      const body = new THREE.Mesh(pillarGeo, pillarMat);
      const strip = new THREE.Mesh(
        stripGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x22d3ee : 0xe879f9 })
      );
      g.add(body, strip);
      g.position.set(Math.cos(a) * dist, 3.8, Math.sin(a) * dist);
      g.lookAt(0, 3.8, 0);
      this.envGroup.add(g);
    }

    // Glowing synthwave sun disc on horizon
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.55 })
    );
    sun.position.set(0, 7.5, -36);
    this.envGroup.add(sun);
  }

  _buildRoyalMarble() {
    this.scene.fog = new THREE.FogExp2(0x1f1712, 0.016);
    this.envGroup.add(createGradientSkyDome('#2c1d13', '#523826', '#1e1510'));

    this._buildStudioEnvMap({
      bg: 0x38281c,
      panelTop: 0xfffbeb,
      panelA: 0xfde68a,
      panelB: 0xfed7aa,
      panelC: 0xfff7ed,
      panelD: 0xe0f2fe,
    });

    this._addBaseLights({
      ambientColor: 0xfff3d6,
      ambientInt: 1.15,
      keyColor: 0xfff8e7,
      keyInt: 2.5,
      keyPos: [8, 15, 7],
      rimAColor: 0xf59e0b,
      rimAInt: 40,
      rimBColor: 0xfef3c7,
      rimBInt: 35,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xf5ebd8,
      darkTile: 0x3b2c22,
      frame: 0x261a12,
      trim: 0xfbbf24,
      trimEmissive: 0x92400e,
      tray: 0x241911,
    });

    // Polished royal marble hall floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 64),
      new THREE.MeshStandardMaterial({
        color: 0x31241c,
        metalness: 0.35,
        roughness: 0.18,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.78;
    floor.receiveShadow = true;
    this.envGroup.add(floor);

    // Decorative brass floor inlay ring
    const inlay = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.9, 64),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 })
    );
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = -0.76;
    this.envGroup.add(inlay);

    // Classical palace columns around the hall
    const colMat = new THREE.MeshStandardMaterial({ color: 0xdfd3c3, roughness: 0.35, metalness: 0.15 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
    const shaftGeo = new THREE.CylinderGeometry(0.68, 0.78, 13, 18);
    const capGeo = new THREE.BoxGeometry(1.85, 0.55, 1.85);

    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const dist = 18.8;
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, colMat);
      shaft.position.y = 5.7;
      const base = new THREE.Mesh(capGeo, capMat);
      base.position.y = -0.5;
      const top = new THREE.Mesh(capGeo, capMat);
      top.position.y = 12.2;
      g.add(shaft, base, top);
      g.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      this.envGroup.add(g);
    }
  }

  _buildCosmicNebula() {
    this.scene.fog = new THREE.FogExp2(0x030510, 0.014);
    this.envGroup.add(createGradientSkyDome('#02030a', '#0f1035', '#061a24'));

    this._buildStudioEnvMap({
      bg: 0x080c24,
      panelTop: 0x93c5fd,
      panelA: 0x818cf8,
      panelB: 0x2dd4bf,
      panelC: 0xc084fc,
      panelD: 0x38bdf8,
    });

    this._addBaseLights({
      ambientColor: 0xa5b4fc,
      ambientInt: 1.0,
      keyColor: 0xf8fafc,
      keyInt: 2.35,
      keyPos: [9, 14, 8],
      rimAColor: 0x2dd4bf,
      rimAInt: 52,
      rimBColor: 0x818cf8,
      rimBInt: 48,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xcbd5e1,
      darkTile: 0x161c36,
      frame: 0x0a0e1f,
      trim: 0x2dd4bf,
      trimEmissive: 0x0f766e,
      tray: 0x0c1124,
    });

    // 1,200 3D twinkling star particles
    const starCount = 1200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const palette = [new THREE.Color(0xffffff), new THREE.Color(0x93c5fd), new THREE.Color(0xf0abfc), new THREE.Color(0x5eead4)];
    for (let i = 0; i < starCount; i++) {
      const r = 22 + Math.random() * 48;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 0.24, vertexColors: true, transparent: true, opacity: 0.9 })
    );
    this.envGroup.add(stars);
    this.animatedObjects.push({ obj: stars, type: 'spinY', speed: 0.025 });

    // Ringed cosmic planet floating in background
    const planetGroup = new THREE.Group();
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x4f46e5,
        emissive: 0x1e1b4b,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 8.6, 64),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      })
    );
    ring.rotation.x = Math.PI / 2.4;
    ring.rotation.y = 0.3;
    planetGroup.add(planet, ring);
    planetGroup.position.set(-16, 9, -24);
    this.envGroup.add(planetGroup);
    this.animatedObjects.push({ obj: planetGroup, type: 'spinY', speed: 0.08 });

    // Orbiting prismatic crystal asteroids
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      metalness: 0.85,
      roughness: 0.15,
      iridescence: 1.0,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dist = 14.5 + (i % 3) * 2.6;
      const c = new THREE.Mesh(crystalGeo, crystalMat);
      c.position.set(Math.cos(a) * dist, -0.4 + (i % 4) * 1.4, Math.sin(a) * dist);
      c.scale.setScalar(0.6 + (i % 3) * 0.45);
      this.envGroup.add(c);
      this.animatedObjects.push({ obj: c, type: 'floatSpin', speed: 0.7 + i * 0.08, baseY: c.position.y });
    }
  }

  _buildZenGarden() {
    this.scene.fog = new THREE.FogExp2(0x061a23, 0.02);
    this.envGroup.add(createGradientSkyDome('#030f17', '#0e3645', '#061a23'));

    this._buildStudioEnvMap({
      bg: 0x0b2936,
      panelTop: 0xe0f2fe,
      panelA: 0xfde68a,
      panelB: 0x34d399,
      panelC: 0x38bdf8,
      panelD: 0xfbbf24,
    });

    this._addBaseLights({
      ambientColor: 0xa7f3d0,
      ambientInt: 1.0,
      keyColor: 0xecfeff,
      keyInt: 2.1,
      keyPos: [7, 13, 9],
      rimAColor: 0xf59e0b,
      rimAInt: 45,
      rimBColor: 0x10b981,
      rimBInt: 38,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xd1fae5,
      darkTile: 0x133337,
      frame: 0x0b1f22,
      trim: 0xfbbf24,
      trimEmissive: 0xb45309,
      tray: 0x0e2629,
    });

    // Calm moonlit reflective pond surface
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(36, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0x082732,
        metalness: 0.75,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.position.y = -0.78;
    pond.receiveShadow = true;
    this.envGroup.add(pond);

    // Floating warm paper lanterns around the pond
    const lanternBodyGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.75, 16);
    const lanternCapGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 });

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const dist = 13.4 + (i % 2) * 3.6;
      const g = new THREE.Group();
      const body = new THREE.Mesh(lanternBodyGeo, lanternMat);
      body.position.y = 0.4;
      const cap = new THREE.Mesh(lanternCapGeo, capMat);
      cap.position.y = 0.8;
      const base = new THREE.Mesh(lanternCapGeo, capMat);
      base.position.y = 0.02;
      g.add(body, cap, base);
      g.position.set(Math.cos(a) * dist, -0.75, Math.sin(a) * dist);
      this.envGroup.add(g);
      this.animatedObjects.push({ obj: g, type: 'wobble', speed: 0.9 + i * 0.12, baseY: -0.75 });
    }

    // Drifting golden fireflies
    const ffCount = 90;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 14;
      ffPos[i * 3] = Math.cos(a) * r;
      ffPos[i * 3 + 1] = 0.4 + Math.random() * 5.5;
      ffPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({ color: 0xfde047, size: 0.22, transparent: true, opacity: 0.85 })
    );
    this.envGroup.add(fireflies);
    this.animatedObjects.push({ obj: fireflies, type: 'spinY', speed: 0.06 });
  }

  update(time, dt) {
    for (const item of this.animatedObjects) {
      if (item.type === 'spinZ') {
        item.obj.rotation.z += dt * item.speed;
      } else if (item.type === 'spinY') {
        item.obj.rotation.y += dt * item.speed;
      } else if (item.type === 'wobble') {
        item.obj.position.y = item.baseY + Math.sin(time * item.speed) * 0.12;
      } else if (item.type === 'floatSpin') {
        item.obj.position.y = item.baseY + Math.sin(time * item.speed) * 0.35;
        item.obj.rotation.x += dt * item.speed * 0.6;
        item.obj.rotation.y += dt * item.speed * 0.9;
      }
    }
  }
}

