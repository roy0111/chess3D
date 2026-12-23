import * as THREE from 'three';
import {
  buildRealHorseKnight,
  buildRealKing,
  buildRealQueen,
  buildRealBishop,
  buildRealRook,
  buildRealPawnWarrior,
} from './pieceModels.js';

/**
 * Procedural micro-groove bump texture resembling fine Compact Disc (CD) optical tracks.
 */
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

/**
 * Radial rainbow Compact Disc texture for the holographic CD base discs.
 */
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

/**
 * Contour-preserving Compact Disc rainbow diffraction shader.
 * Uses Fresnel grazing angles + directional specular reflection bands so sculptural
 * details (horse muscles, faces, armor, crowns) stay razor-sharp while gleaming like a CD!
 */
function enhanceWithCDShader(material, sharedUniforms, isWhite) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCdTime = sharedUniforms.uTime;
    shader.uniforms.uCdStrength = sharedUniforms.uCdStrength;
    shader.uniforms.uIsWhite = { value: isWhite ? 1.0 : 0.0 };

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
         uniform float uIsWhite;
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
         float cdFresnel = pow(1.0 - cdNdotV, 2.05);
         vec3 cdRefl = reflect(-cdV, cdN);
         float cdAngle = atan(cdRefl.z, cdRefl.x) * 0.48 + vCdWorldPos.y * 1.15;
         float cdBand = cdNdotV * 2.2 + cdAngle * 0.65 + uCdTime * 0.18;
         vec3 rainbow = cdSpectrum(cdBand);
         float groove = 0.88 + 0.12 * sin(vCdWorldPos.y * 120.0 + cdAngle * 6.0);
         // Keep sculptural crevices deep while lighting edges & specular curves with CD prism flare
         float upMask = 0.35 + 0.65 * clamp(cdN.y * 0.5 + 0.5, 0.0, 1.0);
         float sheenMask = (0.14 + 0.92 * cdFresnel) * groove * upMask * uCdStrength;
         vec3 cdTint = mix(rainbow * 0.85, rainbow * 0.48 + vec3(0.08), uIsWhite);
         outgoingLight += cdTint * sheenMask * (uIsWhite > 0.5 ? 0.52 : 0.84);
         #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => `cd_sculpt_${isWhite ? 'w' : 'b'}`;
}

export class PieceFactory {
  constructor() {
    this.grooveTex = createCDGrooveTexture();
    this.cdRingTex = createCDRingTexture();
    this.sharedUniforms = {
      uTime: { value: 0 },
      uCdStrength: { value: 1.15 },
    };

    this.materials = this._createMaterials();
    this.cdRingGeo = new THREE.RingGeometry(0.30, 0.38, 40);
  }

  _createMaterials() {
    // White Players: Sculpted Pearl-Platinum Chrome with vivid CD iridescence
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xeef4ff),
      metalness: 0.65,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      iridescence: 1.0,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [150, 740],
      reflectivity: 1.0,
      bumpMap: this.grooveTex,
      bumpScale: 0.005,
      envMapIntensity: 1.3,
    });
    enhanceWithCDShader(whiteMat, this.sharedUniforms, true);

    // White Accents (Crowns, Swords, Bridle, Mane, Shield): Champagne Silver-Gold CD Chrome
    const whiteAccent = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffe8b6),
      metalness: 0.92,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 1.0,
      iridescenceIOR: 1.48,
      iridescenceThicknessRange: [220, 780],
      envMapIntensity: 1.55,
    });
    enhanceWithCDShader(whiteAccent, this.sharedUniforms, true);

    // Black Players: Deep Obsidian Mirror-Titanium with electric CD iridescence
    const blackMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x161b2c),
      metalness: 0.85,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 1.0,
      iridescenceIOR: 1.46,
      iridescenceThicknessRange: [180, 820],
      reflectivity: 1.0,
      bumpMap: this.grooveTex,
      bumpScale: 0.006,
      envMapIntensity: 1.5,
    });
    enhanceWithCDShader(blackMat, this.sharedUniforms, false);

    // Black Accents (Crowns, Swords, Bridle, Mane, Shield): Royal Violet-Titanium CD Chrome
    const blackAccent = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x4c4876),
      metalness: 0.95,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 1.0,
      iridescenceIOR: 1.55,
      iridescenceThicknessRange: [240, 860],
      envMapIntensity: 1.75,
    });
    enhanceWithCDShader(blackAccent, this.sharedUniforms, false);

    // Holographic CD collar disc material at the base of every piece
    const cdRingMatWhite = new THREE.MeshStandardMaterial({
      map: this.cdRingTex,
      metalness: 0.85,
      roughness: 0.15,
      emissive: new THREE.Color(0x4fd1ff),
      emissiveIntensity: 0.24,
    });

    const cdRingMatBlack = new THREE.MeshStandardMaterial({
      map: this.cdRingTex,
      metalness: 0.9,
      roughness: 0.12,
      emissive: new THREE.Color(0x9b5cff),
      emissiveIntensity: 0.34,
    });

    return {
      w: { main: whiteMat, accent: whiteAccent, ring: cdRingMatWhite },
      b: { main: blackMat, accent: blackAccent, ring: cdRingMatBlack },
    };
  }

  setCDIntensity(intensity) {
    const val = Math.max(0, Math.min(1.6, intensity));
    this.sharedUniforms.uCdStrength.value = val;
    const irid = Math.min(1.0, val * 0.95);
    ['w', 'b'].forEach((c) => {
      this.materials[c].main.iridescence = irid;
      this.materials[c].accent.iridescence = irid;
      this.materials[c].ring.emissiveIntensity = 0.08 + val * 0.25;
    });
  }

  update(dt) {
    this.sharedUniforms.uTime.value += dt;
  }

  /**
   * Builds a richly sculpted 3D chess figurine (Real Horse, King, Queen, Bishop, Rook, Warrior Pawn)
   * with Compact Disc holographic sheen and properly oriented facing the opponent.
   * @param {'p'|'n'|'b'|'r'|'q'|'k'} type
   * @param {'w'|'b'} color
   * @returns {THREE.Group}
   */
  createPiece(type, color) {
    const group = new THREE.Group();
    const mats = this.materials[color];

    // Holographic CD base halo disc on every piece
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

    // All models are sculpted facing -Z (White faces Black); rotate Black 180 deg to face White!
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
