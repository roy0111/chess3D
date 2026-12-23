import * as THREE from 'three';
import {
  buildRealHorseKnight,
  buildRealKing,
  buildRealQueen,
  buildRealBishop,
  buildRealRook,
  buildRealPawnWarrior,
} from './pieceModels.js';

export const TEAM_COLORS = [
  {
    id: 'pearl',
    name: 'Pearl White',
    swatch: '#eef4ff',
    mainHex: 0xeef4ff,
    accentHex: 0xffe4a8,
    ringEmissive: 0x60a5fa,
    metalness: 0.58,
    roughness: 0.18,
    isLight: true,
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    swatch: '#1e2640',
    mainHex: 0x1e253b,
    accentHex: 0x6b679e,
    ringEmissive: 0xa855f7,
    metalness: 0.82,
    roughness: 0.2,
    isLight: false,
  },
  {
    id: 'red',
    name: 'Crimson Red',
    swatch: '#ef4444',
    mainHex: 0xd92638,
    accentHex: 0xffd166,
    ringEmissive: 0xff3b5c,
    metalness: 0.68,
    roughness: 0.18,
    isLight: false,
  },
  {
    id: 'blue',
    name: 'Sapphire Blue',
    swatch: '#2563eb',
    mainHex: 0x2563eb,
    accentHex: 0x93e5ff,
    ringEmissive: 0x38bdf8,
    metalness: 0.68,
    roughness: 0.18,
    isLight: false,
  },
  {
    id: 'green',
    name: 'Emerald Green',
    swatch: '#10b981',
    mainHex: 0x10a36f,
    accentHex: 0xd9f99d,
    ringEmissive: 0x34d399,
    metalness: 0.66,
    roughness: 0.18,
    isLight: false,
  },
  {
    id: 'gold',
    name: 'Royal Gold',
    swatch: '#f59e0b',
    mainHex: 0xeab308,
    accentHex: 0xfff3c4,
    ringEmissive: 0xfbbf24,
    metalness: 0.78,
    roughness: 0.16,
    isLight: true,
  },
  {
    id: 'purple',
    name: 'Amethyst',
    swatch: '#9333ea',
    mainHex: 0x8b31e0,
    accentHex: 0xf5d0fe,
    ringEmissive: 0xc084fc,
    metalness: 0.7,
    roughness: 0.18,
    isLight: false,
  },
  {
    id: 'cyan',
    name: 'Cyber Cyan',
    swatch: '#06b6d4',
    mainHex: 0x06b6d4,
    accentHex: 0xe0f2fe,
    ringEmissive: 0x22d3ee,
    metalness: 0.66,
    roughness: 0.16,
    isLight: true,
  },
];

export function getTeamColorConfig(id) {
  return TEAM_COLORS.find((c) => c.id === id) || TEAM_COLORS[0];
}

function createCDGrooveTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 1.45) * 24 + Math.sin(y * 0.35) * 12;
    const v = Math.max(0, Math.min(255, Math.round(128 + wave)));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  return tex;
}

function createCDRingTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const slices = 180;
  for (let i = 0; i < slices; i++) {
    const a0 = (i / slices) * Math.PI * 2;
    const a1 = ((i + 1.5) / slices) * Math.PI * 2;
    const hue = ((i * 720) / slices) % 360;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, cx, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `hsla(${hue}, 95%, 64%, 0.92)`;
    ctx.fill();
  }

  for (let r = 80; r < cx; r += 3) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function enhanceWithCDShader(material, sharedUniforms, sideUniforms, sideKey) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCdTime = sharedUniforms.uTime;
    shader.uniforms.uCdStrength = sharedUniforms.uCdStrength;
    shader.uniforms.uIsLight = sideUniforms.uIsLight;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vCdWorldPos;
         varying vec3 vCdWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 cdWp = modelMatrix * vec4(transformed, 1.0);
         vCdWorldPos = cdWp.xyz;
         vCdWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uCdTime;
         uniform float uCdStrength;
         uniform float uIsLight;
         varying vec3 vCdWorldPos;
         varying vec3 vCdWorldNormal;

         vec3 cdSpectrum(float t) {
           return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
         }`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 cdV = normalize(cameraPosition - vCdWorldPos);
         vec3 cdN = normalize(vCdWorldNormal);
         float cdNdotV = clamp(abs(dot(cdN, cdV)), 0.0, 1.0);
         float cdFresnel = pow(1.0 - cdNdotV, 2.0);
         vec3 cdRefl = reflect(-cdV, cdN);
         float cdAngle = atan(cdRefl.z, cdRefl.x) * 0.48 + vCdWorldPos.y * 1.15;
         float cdBand = cdNdotV * 2.2 + cdAngle * 0.65 + uCdTime * 0.18;
         vec3 rainbow = cdSpectrum(cdBand);
         float groove = 0.88 + 0.12 * sin(vCdWorldPos.y * 120.0 + cdAngle * 6.0);
         float upMask = 0.38 + 0.62 * clamp(cdN.y * 0.5 + 0.5, 0.0, 1.0);
         float sheenMask = (0.12 + 0.86 * cdFresnel) * groove * upMask * uCdStrength;
         vec3 cdTint = mix(rainbow * 0.78, rainbow * 0.44 + vec3(0.08), uIsLight);
         outgoingLight += cdTint * sheenMask * (uIsLight > 0.5 ? 0.48 : 0.72);
         #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => `cd_team_${sideKey}`;
}

export class PieceFactory {
  constructor() {
    this.grooveTex = createCDGrooveTexture();
    this.cdRingTex = createCDRingTexture();
    this.sharedUniforms = {
      uTime: { value: 0 },
      uCdStrength: { value: 1.15 },
    };
    this.sideUniforms = {
      w: { uIsLight: { value: 1.0 } },
      b: { uIsLight: { value: 0.0 } },
    };
    this.teamColorIds = { w: 'pearl', b: 'obsidian' };

    this.materials = this._createMaterials();
    this.cdRingGeo = new THREE.RingGeometry(0.30, 0.38, 40);

    this.setTeamColor('w', 'pearl');
    this.setTeamColor('b', 'obsidian');
  }

  _createSideMaterialSet(sideKey) {
    const main = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffffff),
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      iridescence: 1.0,
      iridescenceIOR: 1.4,
      iridescenceThicknessRange: [150, 760],
      reflectivity: 1.0,
      bumpMap: this.grooveTex,
      bumpScale: 0.005,
      envMapIntensity: 1.35,
    });
    enhanceWithCDShader(main, this.sharedUniforms, this.sideUniforms[sideKey], `${sideKey}_main`);

    const accent = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffe8b6),
      metalness: 0.9,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 1.0,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [220, 820],
      envMapIntensity: 1.55,
    });
    enhanceWithCDShader(accent, this.sharedUniforms, this.sideUniforms[sideKey], `${sideKey}_accent`);

    const ring = new THREE.MeshStandardMaterial({
      map: this.cdRingTex,
      metalness: 0.85,
      roughness: 0.15,
      emissive: new THREE.Color(0x60a5fa),
      emissiveIntensity: 0.28,
    });

    return { main, accent, ring };
  }

  _createMaterials() {
    return {
      w: this._createSideMaterialSet('w'),
      b: this._createSideMaterialSet('b'),
    };
  }

  /**
   * Dynamically changes the metallic & CD iridescent team color of side 'w' or 'b'.
   */
  setTeamColor(side, colorId) {
    const cfg = getTeamColorConfig(colorId);
    this.teamColorIds[side] = cfg.id;
    const mats = this.materials[side];

    mats.main.color.setHex(cfg.mainHex);
    mats.main.metalness = cfg.metalness;
    mats.main.roughness = cfg.roughness;

    mats.accent.color.setHex(cfg.accentHex);
    mats.ring.emissive.setHex(cfg.ringEmissive);

    this.sideUniforms[side].uIsLight.value = cfg.isLight ? 1.0 : 0.0;
  }

  getTeamColorConfig(side) {
    return getTeamColorConfig(this.teamColorIds[side]);
  }

  setCDIntensity(intensity) {
    const val = Math.max(0, Math.min(1.6, intensity));
    this.sharedUniforms.uCdStrength.value = val;
    const irid = Math.min(1.0, val * 0.95);
    ['w', 'b'].forEach((c) => {
      this.materials[c].main.iridescence = irid;
      this.materials[c].accent.iridescence = irid;
      this.materials[c].ring.emissiveIntensity = 0.1 + val * 0.24;
    });
  }

  update(dt) {
    this.sharedUniforms.uTime.value += dt;
  }

  createPiece(type, color) {
    const group = new THREE.Group();
    const mats = this.materials[color];

    const ringRadiusScale = type === 'p' ? 0.9 : type === 'k' || type === 'q' ? 1.12 : 1.02;
    const cdDisc = new THREE.Mesh(this.cdRingGeo, mats.ring);
    cdDisc.rotation.x = -Math.PI / 2;
    cdDisc.position.y = 0.008;
    cdDisc.scale.setScalar(ringRadiusScale);
    cdDisc.userData.isCDDisc = true;
    group.add(cdDisc);

    let figure;
    switch (type) {
      case 'n':
        figure = buildRealHorseKnight(mats);
        break;
      case 'k':
        figure = buildRealKing(mats);
        break;
      case 'q':
        figure = buildRealQueen(mats);
        break;
      case 'b':
        figure = buildRealBishop(mats);
        break;
      case 'r':
        figure = buildRealRook(mats);
        break;
      case 'p':
      default:
        figure = buildRealPawnWarrior(mats);
        break;
    }

    if (color === 'b') {
      figure.rotation.y = Math.PI;
    }

    group.add(figure);
    group.userData = {
      isPiece: true,
      type,
      color,
    };

    return group;
  }
}
