import * as THREE from 'three';

export const BACKGROUND_LAYOUTS = [
  {
    id: 'cd-studio',
    name: 'Prismatic CD Studio',
    subtitle: 'Bright holographic silver CD stage with luminous pastel sky',
    previewGradient: 'linear-gradient(135deg, #c7d2fe 0%, #818cf8 40%, #f472b6 75%, #38bdf8 100%)',
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon Arena',
    subtitle: 'Vivid electric synthwave horizon grid & glowing monoliths',
    previewGradient: 'linear-gradient(135deg, #312e81 0%, #9333ea 50%, #22d3ee 100%)',
  },
  {
    id: 'royal-marble',
    name: 'Royal Marble Hall',
    subtitle: 'Sunlit ivory palace colonnade in bright golden light',
    previewGradient: 'linear-gradient(135deg, #fef3c7 0%, #f59e0b 52%, #b45309 100%)',
  },
  {
    id: 'cosmic-nebula',
    name: 'Cosmic Nebula',
    subtitle: 'Luminous violet-teal nebula sky, ringed planet & crystals',
    previewGradient: 'linear-gradient(135deg, #312e81 0%, #7c3aed 48%, #14b8a6 100%)',
  },
  {
    id: 'zen-garden',
    name: 'Zen Dawn Pond',
    subtitle: 'Serene sunlit turquoise pond, warm lanterns & fireflies',
    previewGradient: 'linear-gradient(135deg, #bae6fd 0%, #0d9488 55%, #fbbf24 100%)',
  },
];

function createGradientSkyDome(topHex, midHex, bottomHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.52, midHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // fog: false ensures the sky gradient is 100% crisp and never washed out!
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false });
  return new THREE.Mesh(new THREE.SphereGeometry(95, 32, 24), mat);
}

function createGiantCDFloorTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Bright metallic silver-pearl Compact Disc surface so the whole stage shines!
  const baseGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
  baseGrad.addColorStop(0, '#cbd5e1');
  baseGrad.addColorStop(0.55, '#94a3b8');
  baseGrad.addColorStop(1, '#475569');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const slices = 240;
  for (let i = 0; i < slices; i++) {
    const a0 = (i / slices) * Math.PI * 2;
    const a1 = ((i + 1.5) / slices) * Math.PI * 2;
    const hue = ((i * 1080) / slices) % 360;
    const radGrad = ctx.createRadialGradient(cx, cy, 120, cx, cy, 500);
    radGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
    radGrad.addColorStop(0.28, `hsla(${hue}, 92%, 68%, 0.56)`);
    radGrad.addColorStop(0.72, `hsla(${(hue + 50) % 360}, 90%, 62%, 0.42)`);
    radGrad.addColorStop(1, 'rgba(148,163,184,0.1)');
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 500, a0, a1);
    ctx.closePath();
    ctx.fillStyle = radGrad;
    ctx.fill();
  }

  // Crisp concentric CD optical tracks
  for (let r = 130; r < 500; r += 6) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 18 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.12)';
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

  ctx.fillStyle = '#1b1145';
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#f472b6';
  ctx.shadowBlur = 12;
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

function createMarbleFloorTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e7dcc8';
  ctx.fillRect(0, 0, size, size);

  // Subtle cream/beige checkerboard marble tiles
  const half = size / 2;
  ctx.fillStyle = '#d4c3a3';
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * size, Math.random() * size);
    ctx.lineTo(Math.random() * size, Math.random() * size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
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

    const panelGeo = new THREE.PlaneGeometry(12, 7);
    const placements = [
      { pos: [0, 9, 0], rot: [Math.PI / 2, 0, 0], color: palette.panelTop },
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

  _addBaseLights({ ambientColor, groundColor, ambientInt, keyColor, keyInt, keyPos, rimAColor, rimAInt, rimBColor, rimBInt }) {
    const hemi = new THREE.HemisphereLight(ambientColor, groundColor || 0x475569, ambientInt);
    this.lightGroup.add(hemi);

    const key = new THREE.DirectionalLight(keyColor, keyInt);
    key.position.set(...keyPos);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 42;
    key.shadow.camera.left = -12.5;
    key.shadow.camera.right = 12.5;
    key.shadow.camera.top = 12.5;
    key.shadow.camera.bottom = -12.5;
    key.shadow.bias = -0.0005;
    this.lightGroup.add(key);

    // Gentle front fill so silhouettes & background props read clearly
    const fill = new THREE.DirectionalLight(ambientColor, 0.72);
    fill.position.set(-9, 8, -10);
    this.lightGroup.add(fill);

    const rimA = new THREE.PointLight(rimAColor, rimAInt, 46);
    rimA.position.set(-10, 7.5, -9);
    this.lightGroup.add(rimA);

    const rimB = new THREE.PointLight(rimBColor, rimBInt, 46);
    rimB.position.set(10, 6.8, 9.5);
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
    // Light, airy, luminous silver-lavender fog so the entire CD floor & rings shine clearly!
    this.scene.fog = new THREE.FogExp2(0x6366a8, 0.0075);
    this.envGroup.add(createGradientSkyDome('#a5b4fc', '#6366f1', '#312e81'));

    this._buildStudioEnvMap({
      bg: 0x6366a8,
      panelTop: 0xffffff,
      panelA: 0x7dd3fc,
      panelB: 0xf9a8d4,
      panelC: 0xc4b5fd,
      panelD: 0xfef08a,
    });

    this._addBaseLights({
      ambientColor: 0xf8fafc,
      groundColor: 0x64748b,
      ambientInt: 1.55,
      keyColor: 0xffffff,
      keyInt: 2.35,
      keyPos: [8, 16, 10],
      rimAColor: 0x38bdf8,
      rimAInt: 55,
      rimBColor: 0xf472b6,
      rimBInt: 50,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xf1f5f9,
      darkTile: 0x3b4870,
      frame: 0x263154,
      trim: 0x7dd3fc,
      trimEmissive: 0x38bdf8,
      tray: 0x222c4a,
    });

    // Giant spinning luminous silver holographic Compact Disc stage floor
    const cdFloor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 72),
      new THREE.MeshStandardMaterial({
        map: createGiantCDFloorTexture(),
        metalness: 0.45,
        roughness: 0.25,
      })
    );
    cdFloor.rotation.x = -Math.PI / 2;
    cdFloor.position.y = -0.82;
    cdFloor.receiveShadow = true;
    this.envGroup.add(cdFloor);
    this.animatedObjects.push({ obj: cdFloor, type: 'spinZ', speed: 0.14 });

    // Bright floating holographic prism rings orbiting the stage
    const ringColors = [0x7dd3fc, 0xf0abfc, 0x6ee7b7];
    for (let i = 0; i < 3; i++) {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(12.2 + i * 2.5, 0.08, 14, 96),
        new THREE.MeshBasicMaterial({
          color: ringColors[i],
          transparent: true,
          opacity: 0.72 - i * 0.1,
        })
      );
      torus.rotation.x = Math.PI / 2 + (i - 1) * 0.12;
      torus.position.y = -0.25 + i * 0.65;
      this.envGroup.add(torus);
      this.animatedObjects.push({ obj: torus, type: 'wobble', speed: 0.5 + i * 0.25, baseY: torus.position.y });
    }
  }

  _buildCyberNeon() {
    this.scene.fog = new THREE.FogExp2(0x2e1065, 0.008);
    this.envGroup.add(createGradientSkyDome('#312e81', '#6d28d9', '#ec4899'));

    this._buildStudioEnvMap({
      bg: 0x3b1768,
      panelTop: 0xa5f3fc,
      panelA: 0xf0abfc,
      panelB: 0x38bdf8,
      panelC: 0xe879f9,
      panelD: 0x67e8f9,
    });

    this._addBaseLights({
      ambientColor: 0xe9d5ff,
      groundColor: 0x4c1d95,
      ambientInt: 1.45,
      keyColor: 0xf8fafc,
      keyInt: 2.2,
      keyPos: [7, 15, 9],
      rimAColor: 0x22d3ee,
      rimAInt: 65,
      rimBColor: 0xf472b6,
      rimBInt: 65,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xcffafe,
      darkTile: 0x371b66,
      frame: 0x1e1142,
      trim: 0x38bdf8,
      trimEmissive: 0x06b6d4,
      tray: 0x24144d,
    });

    const gridFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 130),
      new THREE.MeshStandardMaterial({
        map: createCyberGridTexture(),
        roughness: 0.3,
        metalness: 0.45,
        emissive: new THREE.Color(0x4c1d95),
        emissiveIntensity: 0.65,
      })
    );
    gridFloor.rotation.x = -Math.PI / 2;
    gridFloor.position.y = -0.82;
    gridFloor.receiveShadow = true;
    this.envGroup.add(gridFloor);

    // Bright neon monolith pillars surrounding the arena
    const pillarGeo = new THREE.BoxGeometry(0.8, 12, 0.8);
    const stripGeo = new THREE.BoxGeometry(0.22, 11.4, 0.86);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x311863, metalness: 0.65, roughness: 0.25 });
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = 17.5;
      const g = new THREE.Group();
      const body = new THREE.Mesh(pillarGeo, pillarMat);
      const strip = new THREE.Mesh(
        stripGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x38bdf8 : 0xf472b6 })
      );
      g.add(body, strip);
      g.position.set(Math.cos(a) * dist, 4.2, Math.sin(a) * dist);
      g.lookAt(0, 4.2, 0);
      this.envGroup.add(g);
    }

    // Bright synthwave horizon sun
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(11, 48),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.85, fog: false })
    );
    sun.position.set(0, 9, -40);
    this.envGroup.add(sun);
  }

  _buildRoyalMarble() {
    this.scene.fog = new THREE.FogExp2(0xd6c3a5, 0.0065);
    this.envGroup.add(createGradientSkyDome('#fffbeb', '#fde68a', '#d9b991'));

    this._buildStudioEnvMap({
      bg: 0xe5d3b3,
      panelTop: 0xffffff,
      panelA: 0xfef3c7,
      panelB: 0xffedd5,
      panelC: 0xfffbeb,
      panelD: 0xe0f2fe,
    });

    this._addBaseLights({
      ambientColor: 0xfffbeb,
      groundColor: 0xb08d63,
      ambientInt: 1.7,
      keyColor: 0xfff8e7,
      keyInt: 2.4,
      keyPos: [9, 16, 8],
      rimAColor: 0xfbbf24,
      rimAInt: 45,
      rimBColor: 0xfff7ed,
      rimBInt: 42,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xfaf3e3,
      darkTile: 0x5c4330,
      frame: 0x453021,
      trim: 0xfbbf24,
      trimEmissive: 0xd97706,
      tray: 0x3e2b1d,
    });

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(34, 64),
      new THREE.MeshStandardMaterial({
        map: createMarbleFloorTexture(),
        metalness: 0.22,
        roughness: 0.22,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.82;
    floor.receiveShadow = true;
    this.envGroup.add(floor);

    const inlay = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 12.0, 64),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 })
    );
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = -0.8;
    this.envGroup.add(inlay);

    const colMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.3, metalness: 0.1 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.82 });
    const shaftGeo = new THREE.CylinderGeometry(0.74, 0.86, 13.5, 20);
    const capGeo = new THREE.BoxGeometry(2.0, 0.6, 2.0);

    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const dist = 18.8;
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, colMat);
      shaft.position.y = 5.9;
      const base = new THREE.Mesh(capGeo, capMat);
      base.position.y = -0.5;
      const top = new THREE.Mesh(capGeo, capMat);
      top.position.y = 12.6;
      g.add(shaft, base, top);
      g.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      this.envGroup.add(g);
    }
  }

  _buildCosmicNebula() {
    this.scene.fog = new THREE.FogExp2(0x1e1b4b, 0.0055);
    this.envGroup.add(createGradientSkyDome('#1e1b4b', '#4c1d95', '#0f766e'));

    this._buildStudioEnvMap({
      bg: 0x312e81,
      panelTop: 0xbfdbfe,
      panelA: 0xa5b4fc,
      panelB: 0x5eead4,
      panelC: 0xd8b4fe,
      panelD: 0x7dd3fc,
    });

    this._addBaseLights({
      ambientColor: 0xe0e7ff,
      groundColor: 0x312e81,
      ambientInt: 1.45,
      keyColor: 0xffffff,
      keyInt: 2.35,
      keyPos: [9, 15, 9],
      rimAColor: 0x2dd4bf,
      rimAInt: 60,
      rimBColor: 0xa855f7,
      rimBInt: 58,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xe2e8f0,
      darkTile: 0x2b3668,
      frame: 0x1b2347,
      trim: 0x5eead4,
      trimEmissive: 0x14b8a6,
      tray: 0x1e264d,
    });

    // Luminous starfield
    const starCount = 1300;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const palette = [new THREE.Color(0xffffff), new THREE.Color(0xbae6fd), new THREE.Color(0xf5d0fe), new THREE.Color(0x99f6e4)];
    for (let i = 0; i < starCount; i++) {
      const r = 24 + Math.random() * 52;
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
      new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.95, fog: false })
    );
    this.envGroup.add(stars);
    this.animatedObjects.push({ obj: stars, type: 'spinY', speed: 0.025 });

    // Glowing cosmic energy ring beneath the floating board
    const energyFloor = new THREE.Mesh(
      new THREE.RingGeometry(10.2, 16.5, 64),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, side: THREE.DoubleSide, transparent: true, opacity: 0.24 })
    );
    energyFloor.rotation.x = -Math.PI / 2;
    energyFloor.position.y = -0.9;
    this.envGroup.add(energyFloor);

    const planetGroup = new THREE.Group();
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(5.0, 32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x818cf8,
        emissive: 0x4338ca,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.3,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.6, 10.2, 64),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        fog: false,
      })
    );
    ring.rotation.x = Math.PI / 2.4;
    ring.rotation.y = 0.3;
    planetGroup.add(planet, ring);
    planetGroup.position.set(-18, 10, -26);
    this.envGroup.add(planetGroup);
    this.animatedObjects.push({ obj: planetGroup, type: 'spinY', speed: 0.08 });

    const crystalGeo = new THREE.OctahedronGeometry(0.85, 0);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      emissive: 0x0e7490,
      emissiveIntensity: 0.35,
      metalness: 0.75,
      roughness: 0.14,
      iridescence: 1.0,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dist = 14.5 + (i % 3) * 2.6;
      const c = new THREE.Mesh(crystalGeo, crystalMat);
      c.position.set(Math.cos(a) * dist, -0.2 + (i % 4) * 1.4, Math.sin(a) * dist);
      c.scale.setScalar(0.75 + (i % 3) * 0.45);
      this.envGroup.add(c);
      this.animatedObjects.push({ obj: c, type: 'floatSpin', speed: 0.7 + i * 0.08, baseY: c.position.y });
    }
  }

  _buildZenGarden() {
    this.scene.fog = new THREE.FogExp2(0x1e6073, 0.007);
    this.envGroup.add(createGradientSkyDome('#7dd3fc', '#0e7490', '#f59e0b'));

    this._buildStudioEnvMap({
      bg: 0x155e75,
      panelTop: 0xf0f9ff,
      panelA: 0xfef08a,
      panelB: 0x6ee7b7,
      panelC: 0x7dd3fc,
      panelD: 0xfde68a,
    });

    this._addBaseLights({
      ambientColor: 0xecfeff,
      groundColor: 0x155e75,
      ambientInt: 1.55,
      keyColor: 0xfffbeb,
      keyInt: 2.3,
      keyPos: [8, 15, 10],
      rimAColor: 0xfbbf24,
      rimAInt: 52,
      rimBColor: 0x34d399,
      rimBInt: 48,
    });

    this.board3D.applyThemePalette({
      lightTile: 0xecfdf5,
      darkTile: 0x1f555c,
      frame: 0x133c42,
      trim: 0xfbbf24,
      trimEmissive: 0xd97706,
      tray: 0x16444a,
    });

    // Bright shimmering turquoise dawn pond
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(42, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0x0e7490,
        metalness: 0.52,
        roughness: 0.12,
        clearcoat: 1.0,
      })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.position.y = -0.82;
    pond.receiveShadow = true;
    this.envGroup.add(pond);

    // Floating warm paper lanterns
    const lanternBodyGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16);
    const lanternCapGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 16);
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.5 });

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const dist = 13.4 + (i % 2) * 3.6;
      const g = new THREE.Group();
      const body = new THREE.Mesh(lanternBodyGeo, lanternMat);
      body.position.y = 0.48;
      const cap = new THREE.Mesh(lanternCapGeo, capMat);
      cap.position.y = 0.96;
      const base = new THREE.Mesh(lanternCapGeo, capMat);
      base.position.y = 0.04;
      g.add(body, cap, base);
      g.position.set(Math.cos(a) * dist, -0.78, Math.sin(a) * dist);
      this.envGroup.add(g);
      this.animatedObjects.push({ obj: g, type: 'wobble', speed: 0.9 + i * 0.12, baseY: -0.78 });
    }

    const ffCount = 110;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 7 + Math.random() * 15;
      ffPos[i * 3] = Math.cos(a) * r;
      ffPos[i * 3 + 1] = 0.5 + Math.random() * 5.8;
      ffPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({ color: 0xfef08a, size: 0.28, transparent: true, opacity: 0.92 })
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
