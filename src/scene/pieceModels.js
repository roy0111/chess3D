import * as THREE from 'three';

/**
 * Generates a smooth, watertight 3D lofted organic mesh from an ordered list of
 * elliptical cross-sections along any 3D curve/axis.
 * Each section: { pos: [x, y, z], rx: number, ry: number, pitch?: number }
 *   where rx = half-width along local X, ry = half-thickness along local perpendicular.
 */
export function createLoftedMesh(sections, radialSegments = 20, capStart = true, capEnd = true) {
  const ringCount = sections.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const centers = sections.map((s) => new THREE.Vector3(...s.pos));
  const tangents = [];

  for (let i = 0; i < ringCount; i++) {
    let t;
    if (i === 0) {
      t = new THREE.Vector3().subVectors(centers[1], centers[0]);
    } else if (i === ringCount - 1) {
      t = new THREE.Vector3().subVectors(centers[i], centers[i - 1]);
    } else {
      t = new THREE.Vector3().subVectors(centers[i + 1], centers[i - 1]);
    }
    if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
    t.normalize();
    tangents.push(t);
  }

  // Construct orthonormal local frame per ring (X-aligned binormal, Y-aligned normal)
  const worldRight = new THREE.Vector3(1, 0, 0);
  const worldForward = new THREE.Vector3(0, 0, 1);
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i < ringCount; i++) {
    const c = centers[i];
    const t = tangents[i];
    const rx = sections[i].rx;
    const ry = sections[i].ry ?? rx;

    // Pick a reference vector not parallel to tangent t
    const ref = Math.abs(t.dot(worldRight)) < 0.9 ? worldRight : worldForward;
    // normal = normalize(t x ref), binormal = normalize(normal x t)
    // Right-handed basis: (binormal, normal, t) => binormal x normal = t
    normal.crossVectors(t, ref).normalize();
    binormal.crossVectors(normal, t).normalize();

    const vCoord = i / (ringCount - 1);
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      pt.copy(c)
        .addScaledVector(binormal, cosT * rx)
        .addScaledVector(normal, sinT * ry);

      positions.push(pt.x, pt.y, pt.z);
      uvs.push(j / radialSegments, vCoord);
    }
  }

  // Since binormal x normal = +t:
  // As theta increases at theta=0: d-a = +normal, b-a = +t.
  // (d - a) x (b - a) = normal x t = +binormal (OUTWARD!)
  const stride = radialSegments + 1;
  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (capStart) {
    const startCenterIdx = positions.length / 3;
    positions.push(centers[0].x, centers[0].y, centers[0].z);
    uvs.push(0.5, 0);
    // Outward normal is -t = normal x binormal => (center, j+1, j)
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }
  }

  if (capEnd) {
    const endCenterIdx = positions.length / 3;
    const last = centers[ringCount - 1];
    positions.push(last.x, last.y, last.z);
    uvs.push(0.5, 1);
    const base = (ringCount - 1) * stride;
    // Outward normal is +t = binormal x normal => (center, j, j+1)
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, base + j, base + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to build a fluted/pleated LatheGeometry (for royal robes, gowns, stone towers).
 */
export function createFlutedLathe(profile, segments = 48, fluteCount = 0, fluteDepth = 0) {
  const vecs = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(vecs, segments);

  if (fluteCount > 0 && fluteDepth > 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.05) {
        const angle = Math.atan2(z, x);
        // Apply flutes gently on body/skirt region
        const wave = Math.sin(angle * fluteCount) * fluteDepth;
        const scale = (r + wave) / r;
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

function createSteppedPedestal(radius = 0.38, height = 0.24) {
  const r = radius;
  const h = height;
  return createFlutedLathe(
    [
      [0.0, 0.0],
      [r, 0.0],
      [r * 1.02, h * 0.22],
      [r * 0.90, h * 0.36],
      [r * 0.92, h * 0.50],
      [r * 0.80, h * 0.68],
      [r * 0.84, h * 0.84],
      [r * 0.74, h],
      [0.0, h],
    ],
    40
  );
}

function addMesh(parent, geo, mat, pos = null, rot = null, scale = null) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) {
    if (typeof scale === 'number') m.scale.setScalar(scale);
    else m.scale.set(...scale);
  }
  parent.add(m);
  return m;
}

/**
 * 1. REAL SCULPTED 3D HORSE (Rearing Stallion Warhorse)
 * Faces -Z by default (White faces Black; Black is rotated PI around Y).
 */
export function buildRealHorseKnight(mats) {
  const g = new THREE.Group();

  // Royal stepped pedestal
  addMesh(g, createSteppedPedestal(0.38, 0.22), mats.main);
  addMesh(g, new THREE.TorusGeometry(0.31, 0.018, 10, 36), mats.accent, [0, 0.215, 0], [Math.PI / 2, 0, 0]);

  // Subtle sculpted turf/plinth mound under hooves
  const plinth = addMesh(g, new THREE.CylinderGeometry(0.28, 0.31, 0.06, 28), mats.main, [0, 0.25, 0]);
  plinth.scale.set(0.95, 1, 1.08);

  // Full muscular rearing horse torso (from hindquarters curving up to proud chest)
  const bodyGeo = createLoftedMesh(
    [
      { pos: [0, 0.56, 0.23], rx: 0.09, ry: 0.09 },
      { pos: [0, 0.61, 0.16], rx: 0.155, ry: 0.145 }, // Rounded croup / rump
      { pos: [0, 0.66, 0.07], rx: 0.142, ry: 0.138 }, // Barrel ribcage
      { pos: [0, 0.76, -0.02], rx: 0.15, ry: 0.145 }, // Deep chest
      { pos: [0, 0.88, -0.08], rx: 0.145, ry: 0.135 }, // Broad shoulders/pectorals
      { pos: [0, 0.96, -0.09], rx: 0.11, ry: 0.11 }, // Base of neck
    ],
    22
  );
  addMesh(g, bodyGeo, mats.main);

  // Powerful S-curved muscular Horse Neck rising up to the poll
  const neckGeo = createLoftedMesh(
    [
      { pos: [0, 0.87, -0.07], rx: 0.135, ry: 0.14 },
      { pos: [0, 1.00, -0.08], rx: 0.115, ry: 0.13 },
      { pos: [0, 1.14, -0.06], rx: 0.098, ry: 0.118 },
      { pos: [0, 1.27, -0.04], rx: 0.088, ry: 0.105 },
      { pos: [0, 1.37, -0.07], rx: 0.078, ry: 0.088 }, // Poll / top crest
    ],
    20
  );
  addMesh(g, neckGeo, mats.main);

  // Anatomical 3D Horse Head (cheek jowls -> nasal bridge -> rounded muzzle)
  const headGeo = createLoftedMesh(
    [
      { pos: [0, 1.38, -0.06], rx: 0.078, ry: 0.082 }, // Poll
      { pos: [0, 1.34, -0.13], rx: 0.084, ry: 0.092 }, // Wide cheeks & jaw jowls
      { pos: [0, 1.27, -0.20], rx: 0.066, ry: 0.076 }, // Forehead / eyes
      { pos: [0, 1.20, -0.27], rx: 0.052, ry: 0.058 }, // Tapered nasal bridge
      { pos: [0, 1.14, -0.33], rx: 0.052, ry: 0.054 }, // Nostril flare
      { pos: [0, 1.11, -0.36], rx: 0.036, ry: 0.036 }, // Rounded muzzle tip
    ],
    18
  );
  addMesh(g, headGeo, mats.main);

  // Sculpted lower chin / jaw contour
  addMesh(g, new THREE.SphereGeometry(0.062, 14, 14), mats.main, [0, 1.26, -0.14], null, [1.15, 0.95, 1.1]);
  // Nostrils (subtle paired sculptural ridges on sides of muzzle)
  addMesh(g, new THREE.SphereGeometry(0.02, 10, 10), mats.accent, [-0.038, 1.15, -0.32], null, [0.7, 0.85, 1.2]);
  addMesh(g, new THREE.SphereGeometry(0.02, 10, 10), mats.accent, [0.038, 1.15, -0.32], null, [0.7, 0.85, 1.2]);

  // Expressive Horse Eyes + subtle brow ridge
  addMesh(g, new THREE.SphereGeometry(0.021, 12, 12), mats.accent, [-0.068, 1.305, -0.175]);
  addMesh(g, new THREE.SphereGeometry(0.021, 12, 12), mats.accent, [0.068, 1.305, -0.175]);

  // Two pointed, alert forward-pricked Horse Ears
  const earGeo = new THREE.ConeGeometry(0.032, 0.145, 12);
  addMesh(g, earGeo, mats.main, [-0.052, 1.46, -0.075], [0.22, 0, 0.18], [0.82, 1.0, 1.05]);
  addMesh(g, earGeo, mats.main, [0.052, 1.46, -0.075], [0.22, 0, -0.18], [0.82, 1.0, 1.05]);

  // Flowing sculpted Mane sweeping down the arched crest of the neck
  const maneGeo = createLoftedMesh(
    [
      { pos: [0, 1.43, -0.06], rx: 0.022, ry: 0.035 },
      { pos: [0, 1.37, 0.02], rx: 0.034, ry: 0.062 },
      { pos: [0, 1.25, 0.05], rx: 0.036, ry: 0.068 },
      { pos: [0, 1.11, 0.04], rx: 0.034, ry: 0.064 },
      { pos: [0, 0.96, 0.02], rx: 0.03, ry: 0.052 },
      { pos: [0, 0.83, 0.03], rx: 0.018, ry: 0.028 },
    ],
    14
  );
  addMesh(g, maneGeo, mats.accent);

  // Subtle sculpted forelock tuft between ears
  addMesh(g, new THREE.ConeGeometry(0.026, 0.11, 10), mats.accent, [0, 1.40, -0.14], [-1.05, 0, 0]);

  // Royal Warhorse Bridle & Chest Armor Harness (adds unmistakable luxury detail!)
  const bridleRing = new THREE.TorusGeometry(0.056, 0.011, 8, 22);
  addMesh(g, bridleRing, mats.accent, [0, 1.17, -0.30], [0.92, 0, 0]);
  const chestStrap = new THREE.TorusGeometry(0.145, 0.015, 10, 28);
  addMesh(g, chestStrap, mats.accent, [0, 0.84, -0.06], [1.15, 0, 0]);
  // Chest medallion boss
  addMesh(g, new THREE.OctahedronGeometry(0.038, 1), mats.accent, [0, 0.80, -0.20]);

  // Grounded muscular Hind Legs (Left & Right) planted firmly on the pedestal
  for (const side of [-1, 1]) {
    const x = side * 0.115;
    const hindLeg = createLoftedMesh(
      [
        { pos: [x * 1.05, 0.62, 0.14], rx: 0.065, ry: 0.085 }, // Upper muscular thigh
        { pos: [x, 0.49, 0.10], rx: 0.046, ry: 0.056 }, // Stifle
        { pos: [x, 0.41, 0.17], rx: 0.034, ry: 0.042 }, // Hock joint
        { pos: [x, 0.30, 0.15], rx: 0.028, ry: 0.032 }, // Cannon & fetlock
        { pos: [x, 0.25, 0.13], rx: 0.038, ry: 0.042 }, // Hoof planted on base
      ],
      14
    );
    addMesh(g, hindLeg, mats.main);
    // Hoof accent rim
    addMesh(g, new THREE.CylinderGeometry(0.034, 0.042, 0.045, 12), mats.accent, [x, 0.265, 0.13]);
  }

  // Heroic Rearing Forelegs (bent gracefully at the knee in mid-air!)
  for (const side of [-1, 1]) {
    const x = side * 0.118;
    const foreLeg = createLoftedMesh(
      [
        { pos: [x, 0.83, -0.09], rx: 0.054, ry: 0.064 }, // Shoulder
        { pos: [x * 1.08, 0.75, -0.22], rx: 0.038, ry: 0.042 }, // Forearm
        { pos: [x * 1.08, 0.72, -0.27], rx: 0.034, ry: 0.036 }, // Bent knee
        { pos: [x * 1.02, 0.59, -0.22], rx: 0.027, ry: 0.029 }, // Tucked cannon
        { pos: [x * 1.0, 0.53, -0.17], rx: 0.035, ry: 0.038 }, // Tucked hoof
      ],
      14
    );
    addMesh(g, foreLeg, mats.main);
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.037, 0.042, 12), mats.accent, [x, 0.53, -0.17], [0.7, 0, 0]);
  }

  // Flowing sculpted Horse Tail cascading down to the plinth
  const tailGeo = createLoftedMesh(
    [
      { pos: [0, 0.61, 0.22], rx: 0.036, ry: 0.038 },
      { pos: [0, 0.57, 0.29], rx: 0.048, ry: 0.052 },
      { pos: [0, 0.45, 0.32], rx: 0.052, ry: 0.058 },
      { pos: [0, 0.33, 0.30], rx: 0.04, ry: 0.044 },
      { pos: [0, 0.25, 0.27], rx: 0.02, ry: 0.024 },
    ],
    14
  );
  addMesh(g, tailGeo, mats.accent);

  return g;
}

/**
 * 2. REAL SCULPTED ROYAL KING (Armored Monarch with Crown, Beard, Cape & Great Sword)
 */
export function buildRealKing(mats) {
  const g = new THREE.Group();

  // Grand stepped imperial pedestal
  addMesh(g, createSteppedPedestal(0.41, 0.25), mats.main);
  addMesh(g, new THREE.TorusGeometry(0.34, 0.02, 10, 36), mats.accent, [0, 0.245, 0], [Math.PI / 2, 0, 0]);

  // Fluted Imperial Robe & Lower Tunic (y = 0.25..1.18)
  const robeGeo = createFlutedLathe(
    [
      [0.0, 0.24],
      [0.31, 0.25],
      [0.27, 0.48],
      [0.22, 0.72],
      [0.19, 0.88], // Belt waist
      [0.23, 1.04], // Armored chest
      [0.24, 1.15], // Broad shoulders
      [0.13, 1.22], // Collar
      [0.0, 1.22],
    ],
    44,
    12,
    0.012
  );
  addMesh(g, robeGeo, mats.main);

  // Royal Belt & Breastplate Sash
  addMesh(g, new THREE.TorusGeometry(0.196, 0.024, 10, 32), mats.accent, [0, 0.87, 0], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(0.08, 0.07, 0.05), mats.accent, [0, 0.87, -0.20]);

  // Sculpted Royal Armored Pauldrons (Shoulders)
  addMesh(g, new THREE.SphereGeometry(0.105, 16, 14), mats.accent, [-0.22, 1.13, 0], null, [1.05, 0.82, 1.1]);
  addMesh(g, new THREE.SphereGeometry(0.105, 16, 14), mats.accent, [0.22, 1.13, 0], null, [1.05, 0.82, 1.1]);

  // Flowing Imperial Cape draped over the back
  const capeGeo = createLoftedMesh(
    [
      { pos: [0, 1.16, 0.14], rx: 0.23, ry: 0.05 },
      { pos: [0, 0.92, 0.20], rx: 0.26, ry: 0.06 },
      { pos: [0, 0.60, 0.24], rx: 0.29, ry: 0.065 },
      { pos: [0, 0.30, 0.27], rx: 0.31, ry: 0.05 },
    ],
    18
  );
  addMesh(g, capeGeo, mats.main);

  // Sculpted Arms meeting in front to clasp the Great Sword hilt
  for (const side of [-1, 1]) {
    const arm = createLoftedMesh(
      [
        { pos: [side * 0.22, 1.10, -0.02], rx: 0.056, ry: 0.058 },
        { pos: [side * 0.21, 0.96, -0.14], rx: 0.048, ry: 0.05 },
        { pos: [side * 0.07, 0.93, -0.25], rx: 0.044, ry: 0.044 },
      ],
      12
    );
    addMesh(g, arm, mats.main);
  }

  // Royal Great Sword planted vertically in front of the King
  addMesh(g, new THREE.BoxGeometry(0.055, 0.62, 0.024), mats.accent, [0, 0.56, -0.26]); // Blade
  addMesh(g, new THREE.BoxGeometry(0.24, 0.036, 0.046), mats.accent, [0, 0.88, -0.26]); // Crossguard
  addMesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.13, 12), mats.main, [0, 0.96, -0.26]); // Hilt
  addMesh(g, new THREE.SphereGeometry(0.038, 12, 12), mats.accent, [0, 1.035, -0.26]); // Pommel gem

  // Sculpted Neck & Regal King Head (y = 1.22..1.55)
  addMesh(g, new THREE.CylinderGeometry(0.072, 0.085, 0.10, 16), mats.main, [0, 1.25, -0.01]);
  // Cranium / face
  addMesh(g, new THREE.SphereGeometry(0.132, 22, 20), mats.main, [0, 1.40, -0.015], null, [0.92, 1.08, 0.98]);
  // Sculpted Nose bridge & Brow
  addMesh(g, new THREE.ConeGeometry(0.022, 0.065, 8), mats.main, [0, 1.39, -0.145], [-0.25, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(0.11, 0.022, 0.035), mats.main, [0, 1.43, -0.125]);
  // Full Sculpted Royal Beard & Mustache
  const beardGeo = createLoftedMesh(
    [
      { pos: [0, 1.36, -0.09], rx: 0.105, ry: 0.075 },
      { pos: [0, 1.29, -0.12], rx: 0.092, ry: 0.065 },
      { pos: [0, 1.21, -0.125], rx: 0.062, ry: 0.045 },
      { pos: [0, 1.15, -0.11], rx: 0.026, ry: 0.022 },
    ],
    14
  );
  addMesh(g, beardGeo, mats.accent);
  // Flowing royal hair framing back of head
  addMesh(g, new THREE.SphereGeometry(0.138, 16, 14), mats.accent, [0, 1.37, 0.03], null, [1.0, 1.12, 0.85]);

  // GRAND IMPERIAL CROWN with Arches, Orb & 3D Cross (y = 1.50..1.98)
  const crownBand = createFlutedLathe(
    [
      [0.122, 1.48],
      [0.135, 1.50],
      [0.165, 1.60],
      [0.155, 1.63],
      [0.115, 1.61],
    ],
    32
  );
  addMesh(g, crownBand, mats.accent);

  // 8 Imperial Crown Fleur-de-lis Spires
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 0.15;
    const pz = Math.sin(a) * 0.15;
    addMesh(g, new THREE.ConeGeometry(0.028, 0.10, 8), mats.accent, [px, 1.66, pz], [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18]);
    addMesh(g, new THREE.SphereGeometry(0.02, 10, 10), mats.accent, [px * 1.06, 1.71, pz * 1.06]);
  }

  // Velvet/Metal Crown Dome + 2 Imperial Crossed Arches + Orb & Royal Cross
  addMesh(g, new THREE.SphereGeometry(0.13, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.main, [0, 1.59, 0]);
  const archGeo = new THREE.TorusGeometry(0.145, 0.016, 8, 24, Math.PI);
  addMesh(g, archGeo, mats.accent, [0, 1.60, 0]);
  addMesh(g, archGeo, mats.accent, [0, 1.60, 0], [0, Math.PI / 2, 0]);

  // Sovereign Orb & Tall Beveled 3D Cross
  addMesh(g, new THREE.SphereGeometry(0.044, 14, 14), mats.accent, [0, 1.76, 0]);
  addMesh(g, new THREE.BoxGeometry(0.042, 0.21, 0.042), mats.accent, [0, 1.88, 0]);
  addMesh(g, new THREE.BoxGeometry(0.155, 0.042, 0.042), mats.accent, [0, 1.90, 0]);

  return g;
}

/**
 * 3. REAL SCULPTED ROYAL QUEEN (Graceful Monarch with Gown, Flowing Hair, Scepter & Ornate Tiara)
 */
export function buildRealQueen(mats) {
  const g = new THREE.Group();

  // Elegant stepped circular pedestal
  addMesh(g, createSteppedPedestal(0.39, 0.24), mats.main);
  addMesh(g, new THREE.TorusGeometry(0.32, 0.018, 10, 36), mats.accent, [0, 0.235, 0], [Math.PI / 2, 0, 0]);

  // Sweeping Fluted Royal Gown with cinched waist & poised bodice (y = 0.24..1.16)
  const gownGeo = createFlutedLathe(
    [
      [0.0, 0.23],
      [0.32, 0.24],
      [0.27, 0.44],
      [0.21, 0.66],
      [0.145, 0.84], // Graceful cinched waist
      [0.175, 0.98], // Regal bodice
      [0.18, 1.09], // Collarbone / shoulders
      [0.095, 1.16], // Slender neck base
      [0.0, 1.16],
    ],
    48,
    14,
    0.014
  );
  addMesh(g, gownGeo, mats.main);

  // Jeweled Royal Waist Sash & Solid Sculpted High Royal Back Collar
  addMesh(g, new THREE.TorusGeometry(0.152, 0.02, 10, 32), mats.accent, [0, 0.84, 0], [Math.PI / 2, 0, 0]);
  const collarFan = createLoftedMesh(
    [
      { pos: [0, 1.07, 0.09], rx: 0.145, ry: 0.026 },
      { pos: [0, 1.19, 0.13], rx: 0.195, ry: 0.028 },
      { pos: [0, 1.32, 0.15], rx: 0.165, ry: 0.02 },
    ],
    16
  );
  addMesh(g, collarFan, mats.accent);

  // Graceful Sleeves & Arms (right hand holds Royal Scepter, left hand poised on waist)
  const rightArm = createLoftedMesh(
    [
      { pos: [0.17, 1.08, -0.01], rx: 0.044, ry: 0.046 },
      { pos: [0.22, 0.94, -0.06], rx: 0.036, ry: 0.038 },
      { pos: [0.22, 0.98, -0.17], rx: 0.034, ry: 0.034 },
    ],
    12
  );
  addMesh(g, rightArm, mats.main);

  const leftArm = createLoftedMesh(
    [
      { pos: [-0.17, 1.08, -0.01], rx: 0.044, ry: 0.046 },
      { pos: [-0.22, 0.93, -0.04], rx: 0.036, ry: 0.038 },
      { pos: [-0.13, 0.85, -0.13], rx: 0.032, ry: 0.032 },
    ],
    12
  );
  addMesh(g, leftArm, mats.main);

  // Royal Queen's Scepter held upright in right hand
  addMesh(g, new THREE.CylinderGeometry(0.016, 0.013, 1.18, 12), mats.accent, [0.23, 0.86, -0.18]);
  addMesh(g, new THREE.OctahedronGeometry(0.065, 1), mats.accent, [0.23, 1.48, -0.18]);
  addMesh(g, new THREE.TorusGeometry(0.078, 0.012, 8, 24), mats.accent, [0.23, 1.48, -0.18]);

  // Slender Sculpted Neck & Refined Queen Head (y = 1.15..1.48)
  addMesh(g, new THREE.CylinderGeometry(0.056, 0.068, 0.12, 16), mats.main, [0, 1.21, -0.01]);
  addMesh(g, new THREE.SphereGeometry(0.118, 22, 20), mats.main, [0, 1.35, -0.015], null, [0.88, 1.08, 0.95]);
  // Delicate sculpted nose
  addMesh(g, new THREE.ConeGeometry(0.016, 0.05, 8), mats.main, [0, 1.345, -0.125], [-0.25, 0, 0]);

  // Flowing Sculpted Royal Hair cascading gracefully down her back
  const hairBack = createLoftedMesh(
    [
      { pos: [0, 1.41, 0.03], rx: 0.115, ry: 0.085 },
      { pos: [0, 1.28, 0.08], rx: 0.125, ry: 0.075 },
      { pos: [0, 1.10, 0.11], rx: 0.115, ry: 0.06 },
      { pos: [0, 0.92, 0.12], rx: 0.08, ry: 0.04 },
    ],
    16
  );
  addMesh(g, hairBack, mats.accent);
  // Sculpted side hair waves framing cheeks
  addMesh(g, new THREE.SphereGeometry(0.062, 14, 14), mats.accent, [-0.085, 1.34, 0.02], null, [0.7, 1.4, 0.9]);
  addMesh(g, new THREE.SphereGeometry(0.062, 14, 14), mats.accent, [0.085, 1.34, 0.02], null, [0.7, 1.4, 0.9]);

  // ORNATE QUEEN TIARA / CORONET CROWN (y = 1.44..1.80)
  const tiaraBase = createFlutedLathe(
    [
      [0.105, 1.43],
      [0.125, 1.46],
      [0.158, 1.56],
      [0.146, 1.58],
      [0.10, 1.55],
    ],
    32
  );
  addMesh(g, tiaraBase, mats.accent);

  // 8 Rising Jeweled Crown Spires (taller in front for true Queen Tiara silhouette!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const isFront = i === 0;
    const spireH = isFront ? 0.18 : i === 1 || i === 7 ? 0.14 : 0.11;
    const px = Math.cos(a) * 0.142;
    const pz = Math.sin(a) * 0.142;
    addMesh(
      g,
      new THREE.ConeGeometry(0.024, spireH, 10),
      mats.accent,
      [px, 1.56 + spireH * 0.45, pz],
      [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2]
    );
    addMesh(
      g,
      new THREE.SphereGeometry(isFront ? 0.028 : 0.02, 10, 10),
      mats.accent,
      [px * 1.07, 1.56 + spireH * 0.95, pz * 1.07]
    );
  }
  // Central Royal Crown Jewel Dome
  addMesh(g, new THREE.SphereGeometry(0.075, 16, 14), mats.main, [0, 1.54, 0]);
  addMesh(g, new THREE.OctahedronGeometry(0.048, 0), mats.accent, [0, 1.65, 0]);

  return g;
}

/**
 * 4. REAL SCULPTED BISHOP (High Cleric with Flowing Vestments, Split Mitre & Curved Crozier Staff)
 */
export function buildRealBishop(mats) {
  const g = new THREE.Group();

  addMesh(g, createSteppedPedestal(0.36, 0.23), mats.main);
  addMesh(g, new THREE.TorusGeometry(0.295, 0.017, 10, 32), mats.accent, [0, 0.225, 0], [Math.PI / 2, 0, 0]);

  // Tall Pleated Cleric Robe & Shoulder Capelet
  const robeGeo = createFlutedLathe(
    [
      [0.0, 0.22],
      [0.29, 0.23],
      [0.24, 0.48],
      [0.19, 0.74],
      [0.23, 0.88], // Shoulder mantle flare
      [0.20, 1.02],
      [0.11, 1.09],
      [0.0, 1.09],
    ],
    40,
    10,
    0.012
  );
  addMesh(g, robeGeo, mats.main);

  // Ceremonial Stole Sash down front of robe
  addMesh(g, new THREE.BoxGeometry(0.07, 0.68, 0.03), mats.accent, [0, 0.62, -0.215], [0.1, 0, 0]);

  // Sculpted Cleric Head
  addMesh(g, new THREE.SphereGeometry(0.11, 18, 16), mats.main, [0, 1.18, -0.01], null, [0.9, 1.04, 0.95]);
  addMesh(g, new THREE.ConeGeometry(0.018, 0.048, 8), mats.main, [0, 1.175, -0.115], [-0.25, 0, 0]);

  // Iconic Split Twin-Peak Bishop's Mitre Hat (Front & Back peaks with true cleft!)
  addMesh(g, new THREE.TorusGeometry(0.115, 0.02, 10, 28), mats.accent, [0, 1.27, -0.01], [Math.PI / 2, 0, 0]);
  const peakGeo = new THREE.ConeGeometry(0.105, 0.34, 16);
  // Front tall peak tilted slightly forward
  addMesh(g, peakGeo, mats.main, [0, 1.44, -0.055], [-0.14, 0, 0], [1.0, 1.0, 0.68]);
  // Back peak tilted slightly backward (creating an unmistakable bishop's mitre notch!)
  addMesh(g, peakGeo, mats.main, [0, 1.43, 0.045], [0.18, 0, 0], [0.98, 0.96, 0.65]);
  // Gold embroidered cross strip on front of mitre
  addMesh(g, new THREE.BoxGeometry(0.024, 0.16, 0.022), mats.accent, [0, 1.41, -0.125], [-0.14, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(0.095, 0.024, 0.022), mats.accent, [0, 1.43, -0.122], [-0.14, 0, 0]);
  // Top mitre finial orb
  addMesh(g, new THREE.SphereGeometry(0.028, 12, 12), mats.accent, [0, 1.615, -0.075]);

  // Tall Curved Bishop's Crozier Staff held beside right side
  addMesh(g, new THREE.CylinderGeometry(0.017, 0.014, 1.18, 12), mats.accent, [0.22, 0.82, -0.10]);
  // Spiral crook at top of staff
  const crook = new THREE.TorusGeometry(0.075, 0.017, 10, 24, Math.PI * 1.45);
  addMesh(g, crook, mats.accent, [0.22, 1.45, -0.175], [0, Math.PI / 2, 0.25]);
  addMesh(g, new THREE.SphereGeometry(0.026, 10, 10), mats.accent, [0.22, 1.43, -0.205]);

  return g;
}

/**
 * 5. REAL SCULPTED FORTRESS ROOK (Medieval Stone Castle Keep with Gatehouse, Arch & Battlements)
 */
export function buildRealRook(mats) {
  const g = new THREE.Group();

  // Heavy fortress stone base
  addMesh(g, createSteppedPedestal(0.38, 0.24), mats.main);

  // Tapered masonry fortress tower shaft with horizontal fortification bands
  const towerGeo = createFlutedLathe(
    [
      [0.0, 0.22],
      [0.30, 0.24],
      [0.275, 0.42],
      [0.29, 0.44], // Stone masonry band 1
      [0.265, 0.46],
      [0.245, 0.72],
      [0.262, 0.74], // Stone masonry band 2
      [0.238, 0.76],
      [0.235, 0.94],
      [0.295, 1.04], // Flared machicolation overhang
      [0.305, 1.14],
      [0.22, 1.14],
      [0.21, 1.04],
      [0.0, 1.04],
    ],
    36
  );
  addMesh(g, towerGeo, mats.main);

  // Decorative castle masonry rings
  addMesh(g, new THREE.TorusGeometry(0.285, 0.016, 10, 32), mats.accent, [0, 0.44, 0], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.298, 0.018, 10, 32), mats.accent, [0, 1.05, 0], [Math.PI / 2, 0, 0]);

  // Castle Gatehouse Portcullis Archway on front (-Z)
  addMesh(g, new THREE.BoxGeometry(0.14, 0.26, 0.06), mats.accent, [0, 0.38, -0.255]);
  addMesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 14), mats.accent, [0, 0.51, -0.255], [Math.PI / 2, 0, 0]);

  // Defensive Arrow-Slit Windows around the upper fortress walls
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const wx = Math.cos(a) * 0.242;
    const wz = Math.sin(a) * 0.242;
    addMesh(g, new THREE.BoxGeometry(0.032, 0.16, 0.032), mats.accent, [wx, 0.85, wz], [0, -a, 0]);
  }

  // 8 Heavy Crenellated Castle Battlements (Merlons) around the top parapet
  const merlonGeo = new THREE.BoxGeometry(0.115, 0.16, 0.095);
  const count = 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    addMesh(
      g,
      merlonGeo,
      mats.accent,
      [Math.cos(a) * 0.258, 1.21, Math.sin(a) * 0.258],
      [0, -a, 0]
    );
  }

  // Inner turret cupola dome
  addMesh(g, new THREE.SphereGeometry(0.14, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.main, [0, 1.05, 0]);
  addMesh(g, new THREE.ConeGeometry(0.045, 0.15, 10), mats.accent, [0, 1.24, 0]);

  return g;
}

/**
 * 6. REAL SCULPTED PAWN WARRIOR (Armored Royal Foot-Soldier with Visor Helmet, Shield & Spear)
 */
export function buildRealPawnWarrior(mats) {
  const g = new THREE.Group();

  // Compact stepped circular base
  addMesh(g, createSteppedPedestal(0.33, 0.21), mats.main);
  addMesh(g, new THREE.TorusGeometry(0.265, 0.015, 10, 28), mats.accent, [0, 0.205, 0], [Math.PI / 2, 0, 0]);

  // Armored Foot-Soldier Tunic & Cuirass Breastplate (y = 0.21..0.78)
  const bodyGeo = createFlutedLathe(
    [
      [0.0, 0.20],
      [0.24, 0.21],
      [0.20, 0.42],
      [0.165, 0.54], // Waist belt
      [0.195, 0.68], // Armored chest
      [0.185, 0.76], // Shoulders
      [0.095, 0.81],
      [0.0, 0.81],
    ],
    34,
    8,
    0.008
  );
  addMesh(g, bodyGeo, mats.main);

  // Armored Belt & Shoulder Pauldrons
  addMesh(g, new THREE.TorusGeometry(0.172, 0.018, 10, 28), mats.accent, [0, 0.54, 0], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.SphereGeometry(0.075, 14, 12), mats.accent, [-0.175, 0.74, 0], null, [1.0, 0.85, 1.05]);
  addMesh(g, new THREE.SphereGeometry(0.075, 14, 12), mats.accent, [0.175, 0.74, 0], null, [1.0, 0.85, 1.05]);

  // Knightly Visor Helmet with Plume Crest (y = 0.81..1.14)
  addMesh(g, new THREE.SphereGeometry(0.125, 20, 18), mats.main, [0, 0.93, 0], null, [0.95, 1.08, 1.02]);
  // Solid Sculpted Armored Visor Plate over front of helmet
  addMesh(g, new THREE.BoxGeometry(0.175, 0.068, 0.09), mats.accent, [0, 0.92, -0.095], [0.18, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.118, 0.016, 8, 24), mats.accent, [0, 0.87, 0], [Math.PI / 2, 0, 0]);
  // Sweeping Helmet Plume Crest along top ridge
  const crestGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 18, Math.PI * 0.85);
  addMesh(g, crestGeo, mats.accent, [0, 0.96, 0.01], [0, Math.PI / 2, 0.25]);

  // Heater Shield held proudly on left front (-X, -Z)
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.11, 0.14);
  shieldShape.lineTo(0.11, 0.14);
  shieldShape.lineTo(0.11, -0.02);
  shieldShape.quadraticCurveTo(0.09, -0.14, 0.0, -0.20);
  shieldShape.quadraticCurveTo(-0.09, -0.14, -0.11, -0.02);
  shieldShape.closePath();

  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  shieldGeo.center();
  const shield = addMesh(g, shieldGeo, mats.accent, [-0.14, 0.56, -0.17], [0.06, 0.45, 0]);
  // Central shield emblem boss
  addMesh(g, new THREE.SphereGeometry(0.032, 10, 10), mats.main, [-0.16, 0.57, -0.195]);
  void shield;

  // Vertical Halberd / Spear held upright on right side (+X)
  addMesh(g, new THREE.CylinderGeometry(0.015, 0.014, 0.92, 10), mats.accent, [0.20, 0.67, -0.10]);
  addMesh(g, new THREE.ConeGeometry(0.036, 0.15, 6), mats.accent, [0.20, 1.17, -0.10], null, [0.65, 1.0, 1.1]);

  return g;
}
