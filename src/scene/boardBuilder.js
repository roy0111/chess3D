import * as THREE from 'three';
import { squareToCoords, coordsToSquare } from '../game/chessEngine.js';

// Generous, commanding 3D square scale
export const SQUARE_SIZE = 1.28;

export function squareToWorld(square) {
  const { file, rank } = squareToCoords(square);
  const x = (file - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rank) * SQUARE_SIZE;
  return new THREE.Vector3(x, 0, z);
}

function createTileTexture(baseHex, veinHex, grainStrength = 0.14) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = veinHex;
  ctx.globalAlpha = grainStrength;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 90;
      y += (Math.random() - 0.5) * 90;
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 0.8 + Math.random() * 2.2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabelPlane(text, color = '#d9e3ff') {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.font = '800 36px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 32, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export class Board3D {
  constructor() {
    this.group = new THREE.Group();
    this.tiles = new Map();
    this.tileMeshes = [];
    this.markerGroup = new THREE.Group();
    this.group.add(this.markerGroup);

    this.lightMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9e1f2,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      map: createTileTexture('#dce3f5', '#ffffff', 0.18),
    });

    this.darkMat = new THREE.MeshPhysicalMaterial({
      color: 0x252d44,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12,
      map: createTileTexture('#1e263c', '#5b72b5', 0.16),
    });

    this.frameMat = new THREE.MeshPhysicalMaterial({
      color: 0x131724,
      roughness: 0.25,
      metalness: 0.72,
      clearcoat: 0.8,
      iridescence: 0.45,
      iridescenceThicknessRange: [180, 560],
    });

    this.trimMat = new THREE.MeshPhysicalMaterial({
      color: 0x74a4ff,
      roughness: 0.18,
      metalness: 0.9,
      iridescence: 0.9,
      emissive: new THREE.Color(0x1e40af),
      emissiveIntensity: 0.35,
    });

    this.trayMat = new THREE.MeshPhysicalMaterial({
      color: 0x111623,
      roughness: 0.32,
      metalness: 0.65,
      clearcoat: 0.5,
    });

    this._buildBoard();
    this._buildCaptureTrays();
    this._buildMarkers();
  }

  _buildBoard() {
    const boardSpan = SQUARE_SIZE * 8; // 10.24
    const halfSpan = boardSpan / 2; // 5.12
    const tileGeo = new THREE.BoxGeometry(SQUARE_SIZE * 0.988, 0.22, SQUARE_SIZE * 0.988);

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const sq = coordsToSquare(file, rank);
        const isDark = (file + rank) % 2 === 0;
        const mesh = new THREE.Mesh(tileGeo, isDark ? this.darkMat : this.lightMat);
        const pos = squareToWorld(sq);
        mesh.position.set(pos.x, -0.11, pos.z);
        mesh.receiveShadow = true;
        mesh.userData = { isTile: true, square: sq };
        this.group.add(mesh);
        this.tiles.set(sq, mesh);
        this.tileMeshes.push(mesh);
      }
    }

    // Grand recessed beveled outer frame
    const outerSize = boardSpan + 1.5; // 11.74
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(outerSize, 0.48, outerSize), this.frameMat);
    outerFrame.position.y = -0.36;
    outerFrame.receiveShadow = true;
    outerFrame.castShadow = true;
    this.group.add(outerFrame);

    // Lower stepped architectural plinth
    const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(outerSize + 0.56, 0.24, outerSize + 0.56), this.frameMat);
    lowerBase.position.y = -0.68;
    lowerBase.receiveShadow = true;
    lowerBase.castShadow = true;
    this.group.add(lowerBase);

    // Metallic iridescent inner trim strips surrounding the 8x8 grid
    const barLong = new THREE.BoxGeometry(boardSpan + 0.22, 0.07, 0.1);
    const barSide = new THREE.BoxGeometry(0.1, 0.07, boardSpan + 0.22);
    const edgeOffset = halfSpan + 0.07;

    const north = new THREE.Mesh(barLong, this.trimMat);
    north.position.set(0, -0.01, -edgeOffset);
    const south = new THREE.Mesh(barLong, this.trimMat);
    south.position.set(0, -0.01, edgeOffset);
    const west = new THREE.Mesh(barSide, this.trimMat);
    west.position.set(-edgeOffset, -0.01, 0);
    const east = new THREE.Mesh(barSide, this.trimMat);
    east.position.set(edgeOffset, -0.01, 0);
    this.group.add(north, south, west, east);

    // Crisp File (A-H) & Rank (1-8) inlaid board coordinates
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const labelOffset = halfSpan + 0.44;
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * SQUARE_SIZE;
      const lblSouth = createLabelPlane(files[i]);
      lblSouth.position.set(x, -0.115, labelOffset);
      this.group.add(lblSouth);

      const lblNorth = createLabelPlane(files[i]);
      lblNorth.position.set(x, -0.115, -labelOffset);
      lblNorth.rotation.z = Math.PI;
      this.group.add(lblNorth);

      const z = (3.5 - i) * SQUARE_SIZE;
      const lblWest = createLabelPlane(String(i + 1));
      lblWest.position.set(-labelOffset, -0.115, z);
      this.group.add(lblWest);

      const lblEast = createLabelPlane(String(i + 1));
      lblEast.position.set(labelOffset, -0.115, z);
      lblEast.rotation.z = Math.PI;
      this.group.add(lblEast);
    }
  }

  _buildCaptureTrays() {
    const trayX = SQUARE_SIZE * 4 + 2.15; // 7.27
    const trayLen = SQUARE_SIZE * 8 + 0.5;
    const trayGeo = new THREE.BoxGeometry(1.9, 0.28, trayLen);
    const leftTray = new THREE.Mesh(trayGeo, this.trayMat);
    leftTray.position.set(-trayX, -0.48, 0);
    leftTray.receiveShadow = true;
    leftTray.castShadow = true;

    const rightTray = new THREE.Mesh(trayGeo, this.trayMat);
    rightTray.position.set(trayX, -0.48, 0);
    rightTray.receiveShadow = true;
    rightTray.castShadow = true;

    const edgeGeo = new THREE.BoxGeometry(1.96, 0.045, trayLen + 0.08);
    const leftEdge = new THREE.Mesh(edgeGeo, this.trimMat);
    leftEdge.position.set(-trayX, -0.33, 0);
    const rightEdge = new THREE.Mesh(edgeGeo, this.trimMat);
    rightEdge.position.set(trayX, -0.33, 0);

    this.group.add(leftTray, rightTray, leftEdge, rightEdge);
  }

  getTraySlotPosition(victimColor, index) {
    const trayX = SQUARE_SIZE * 4 + 2.15;
    const isRight = victimColor === 'b';
    const baseX = isRight ? trayX : -trayX;
    const col = index % 2;
    const row = Math.floor(index / 2);
    const xOffset = (col === 0 ? -0.44 : 0.44) * (isRight ? 1 : -1);
    const zPos = -4.3 + row * 1.18;
    return new THREE.Vector3(baseX + xOffset, -0.31, zPos);
  }

  _buildMarkers() {
    const s = SQUARE_SIZE;

    this.selectedMesh = new THREE.Mesh(
      new THREE.RingGeometry(s * 0.37, s * 0.48, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    this.selectedMesh.rotation.x = -Math.PI / 2;
    this.selectedMesh.position.y = 0.016;
    this.selectedMesh.visible = false;
    this.markerGroup.add(this.selectedMesh);

    this.checkMesh = new THREE.Mesh(
      new THREE.RingGeometry(s * 0.32, s * 0.49, 36),
      new THREE.MeshBasicMaterial({ color: 0xff2a55, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    this.checkMesh.rotation.x = -Math.PI / 2;
    this.checkMesh.position.y = 0.02;
    this.checkMesh.visible = false;
    this.markerGroup.add(this.checkMesh);

    // 3D Player Hover Aura Assembly (Glowing outer ring + inner disc + rising light veil)
    this.hoverGroup = new THREE.Group();
    this.hoverGroup.visible = false;

    this.hoverRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(s * 0.39, s * 0.47, 40),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    this.hoverRingOuter.rotation.x = -Math.PI / 2;
    this.hoverRingOuter.position.y = 0.024;

    this.hoverDisc = new THREE.Mesh(
      new THREE.CircleGeometry(s * 0.4, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    this.hoverDisc.rotation.x = -Math.PI / 2;
    this.hoverDisc.position.y = 0.018;

    this.hoverAuraCone = new THREE.Mesh(
      new THREE.CylinderGeometry(s * 0.3, s * 0.44, 1.35, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.hoverAuraCone.position.y = 0.68;

    this.hoverGroup.add(this.hoverRingOuter, this.hoverDisc, this.hoverAuraCone);
    this.markerGroup.add(this.hoverGroup);

    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const lastGeo = new THREE.PlaneGeometry(s * 0.95, s * 0.95);
    this.lastFromMesh = new THREE.Mesh(lastGeo, lastMoveMat);
    this.lastFromMesh.rotation.x = -Math.PI / 2;
    this.lastFromMesh.position.y = 0.008;
    this.lastFromMesh.visible = false;

    this.lastToMesh = new THREE.Mesh(lastGeo, lastMoveMat);
    this.lastToMesh.rotation.x = -Math.PI / 2;
    this.lastToMesh.position.y = 0.008;
    this.lastToMesh.visible = false;

    this.markerGroup.add(this.lastFromMesh, this.lastToMesh);

    this.moveDots = [];
    this.captureRings = [];
  }

  /**
   * Positions & colors the 3D hover aura under a hovered player piece.
   * @param {string|null} square
   * @param {'friendly'|'crush'|'inspect'} kind
   */
  setHoverTarget(square, kind = 'friendly') {
    if (!square) {
      this.hoverGroup.visible = false;
      return;
    }
    const pos = squareToWorld(square);
    this.hoverGroup.position.set(pos.x, 0, pos.z);
    this.hoverGroup.visible = true;

    const colorHex = kind === 'crush' ? 0xff2a6d : kind === 'inspect' ? 0xc084fc : 0x38bdf8;
    this.hoverRingOuter.material.color.setHex(colorHex);
    this.hoverDisc.material.color.setHex(colorHex);
    this.hoverAuraCone.material.color.setHex(colorHex);
    this.hoverAuraCone.material.opacity = kind === 'crush' ? 0.24 : kind === 'friendly' ? 0.17 : 0.11;
    this._hoverKind = kind;
  }

  applyThemePalette(palette) {
    this.lightMat.color.setHex(palette.lightTile);
    this.darkMat.color.setHex(palette.darkTile);
    this.frameMat.color.setHex(palette.frame);
    this.trimMat.color.setHex(palette.trim);
    this.trimMat.emissive.setHex(palette.trimEmissive);
    this.trayMat.color.setHex(palette.tray);
  }

  clearMoveIndicators() {
    this.selectedMesh.visible = false;
    for (const m of this.moveDots) {
      this.markerGroup.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const m of this.captureRings) {
      this.markerGroup.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.moveDots = [];
    this.captureRings = [];
  }

  showLegalMoves(selectedSquare, legalMoves) {
    this.clearMoveIndicators();
    if (!selectedSquare) return;

    const s = SQUARE_SIZE;
    const selPos = squareToWorld(selectedSquare);
    this.selectedMesh.position.set(selPos.x, 0.016, selPos.z);
    this.selectedMesh.visible = true;

    for (const move of legalMoves) {
      const pos = squareToWorld(move.to);
      const isCrush = Boolean(move.captured);
      if (isCrush) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(s * 0.36, s * 0.48, 36),
          new THREE.MeshBasicMaterial({
            color: 0xff3b6b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 0.022, pos.z);
        ring.userData = { isMoveMarker: true, targetSquare: move.to };
        this.markerGroup.add(ring);
        this.captureRings.push(ring);
      } else {
        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(s * 0.165, 28),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.8,
          })
        );
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(pos.x, 0.016, pos.z);
        dot.userData = { isMoveMarker: true, targetSquare: move.to };
        this.markerGroup.add(dot);
        this.moveDots.push(dot);
      }
    }
  }

  setLastMove(from, to) {
    if (!from || !to) {
      this.lastFromMesh.visible = false;
      this.lastToMesh.visible = false;
      return;
    }
    const pf = squareToWorld(from);
    const pt = squareToWorld(to);
    this.lastFromMesh.position.set(pf.x, 0.008, pf.z);
    this.lastToMesh.position.set(pt.x, 0.008, pt.z);
    this.lastFromMesh.visible = true;
    this.lastToMesh.visible = true;
  }

  setCheckSquare(square) {
    if (!square) {
      this.checkMesh.visible = false;
      return;
    }
    const p = squareToWorld(square);
    this.checkMesh.position.set(p.x, 0.024, p.z);
    this.checkMesh.visible = true;
  }

  update(time) {
    const pulse = 1 + Math.sin(time * 5.2) * 0.065;
    if (this.selectedMesh.visible) {
      this.selectedMesh.scale.setScalar(1 + Math.sin(time * 4.0) * 0.04);
    }
    if (this.checkMesh.visible) {
      this.checkMesh.scale.setScalar(1 + Math.sin(time * 8.5) * 0.11);
      this.checkMesh.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(time * 8.5));
    }
    if (this.hoverGroup.visible) {
      const speed = this._hoverKind === 'crush' ? 9.5 : 5.5;
      const hPulse = 1 + Math.sin(time * speed) * 0.06;
      this.hoverRingOuter.scale.setScalar(hPulse);
      this.hoverAuraCone.rotation.y = time * 1.4;
      this.hoverAuraCone.scale.set(1 + Math.sin(time * speed) * 0.04, 1 + Math.sin(time * speed * 0.7) * 0.08, 1 + Math.sin(time * speed) * 0.04);
    }
    for (const ring of this.captureRings) {
      ring.scale.setScalar(pulse);
    }
    for (const dot of this.moveDots) {
      dot.position.y = 0.017 + Math.sin(time * 3.8 + dot.position.x) * 0.006;
    }
  }
}
