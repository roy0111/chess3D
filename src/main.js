import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { ChessGameEngine, PIECE_INFO } from './game/chessEngine.js';
import { computeBestAIMove } from './game/aiEngine.js';
import { PieceFactory, TEAM_COLORS, getTeamColorConfig } from './scene/pieceFactory.js';
import { Board3D, squareToWorld } from './scene/boardBuilder.js';
import { EnvironmentManager, BACKGROUND_LAYOUTS } from './scene/environments.js';
import { CrushFXManager } from './scene/crushEffects.js';
import { SoundManager, SOUND_PACKS } from './audio/soundManager.js';

class Chess3DApp {
  constructor() {
    this.engine = new ChessGameEngine();
    this.sound = new SoundManager();

    this.settings = {
      mode: 'ai', // 'ai' | 'human'
      difficulty: 'medium', // 'easy' | 'medium' | 'hard'
      playerColor: 'w', // 'w' | 'b' (when mode === 'ai')
      autoFlip: false,
      bgLayout: 'cd-studio',
      teamWhiteColor: 'pearl',
      teamBlackColor: 'obsidian',
      soundEnabled: true,
      volume: 0.72,
      soundPack: 'cinematic',
      cdIntensity: 1.15,
      crushFx: true,
      camShake: true,
    };

    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.isAnimating = false;
    this.isAIThinking = false;
    this.pendingPromotion = null;
    this.aiToken = 0;

    // 3D piece tracking: square -> THREE.Group
    this.pieceBaseScale = 1.16;
    this.pieceMap = new Map();
    this.trayMeshes = { w: [], b: [] };
    this.activeAnimations = [];
    this.hoveredSquare = null;
    this.hoverKind = null;
    this.isPointerDragging = false;

    // Smooth camera lerp target
    this.cameraGoal = null;
    this.cameraOrientation = 'w'; // 'w' or 'b'

    this._initScene();
    this._initUI();
    this._rebuildBoardMeshes();
    this._applySettingsToSystems();
    this._updateHUD();
    this._bindCanvasInput();

    this.clock = new THREE.Clock();
    this._animate();
  }

  _initScene() {
    const container = document.getElementById('canvas-container');
    this.container = container;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 200);
    this.camera.position.set(0, 9.2, 10.6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0, 0.48, 0);
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 27.0;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;

    this.board3D = new Board3D();
    this.scene.add(this.board3D.group);

    // Dynamic spotlight that glides over the hovered player piece to supercharge CD sheen
    this.hoverLight = new THREE.PointLight(0x38bdf8, 0, 7.5);
    this.hoverLight.position.set(0, 2.8, 0);
    this.scene.add(this.hoverLight);
    this.hoverLightTargetPos = new THREE.Vector3(0, 2.8, 0);

    this.piecesGroup = new THREE.Group();
    this.trayGroup = new THREE.Group();
    this.scene.add(this.piecesGroup);
    this.scene.add(this.trayGroup);

    this.pieceFactory = new PieceFactory();
    this.envManager = new EnvironmentManager(this.scene, this.renderer, this.board3D);
    this.crushFX = new CrushFXManager(this.scene);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initUI() {
    // Quick top bar buttons
    document.getElementById('btn-settings').addEventListener('click', () => this._openModal('settings-modal'));
    document.getElementById('btn-close-settings').addEventListener('click', () => this._closeModal('settings-modal'));
    document.getElementById('btn-done-settings').addEventListener('click', () => this._closeModal('settings-modal'));

    document.getElementById('btn-reset').addEventListener('click', () => this.startNewGame());
    document.getElementById('btn-undo').addEventListener('click', () => this.undoMove());
    document.getElementById('btn-flip').addEventListener('click', () => this.flipCamera());

    document.getElementById('btn-mode-quick').addEventListener('click', () => {
      this.settings.mode = this.settings.mode === 'ai' ? 'human' : 'ai';
      this._syncSettingsUI();
      this._updateHUD();
      if (this.settings.mode === 'ai' && this.engine.turn() !== this.settings.playerColor) {
        this._maybeTriggerAIMove();
      }
    });

    document.getElementById('btn-bg-quick').addEventListener('click', () => {
      const idx = BACKGROUND_LAYOUTS.findIndex((b) => b.id === this.settings.bgLayout);
      const next = BACKGROUND_LAYOUTS[(idx + 1) % BACKGROUND_LAYOUTS.length];
      this.settings.bgLayout = next.id;
      this._applySettingsToSystems();
      this._syncSettingsUI();
    });

    document.getElementById('btn-teams-quick').addEventListener('click', () => {
      this._openModal('settings-modal');
      document.getElementById('section-team-colors')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Side panel collapse & tabs
    const sidePanel = document.getElementById('side-panel');
    const toggleBtn = document.getElementById('btn-toggle-panel');
    toggleBtn.addEventListener('click', () => {
      sidePanel.classList.toggle('collapsed');
      toggleBtn.textContent = sidePanel.classList.contains('collapsed') ? '‹' : '›';
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.panel-content').forEach((c) => {
          c.classList.toggle('active', c.id === `tab-${tab}`);
        });
      });
    });

    // Copy Crush Record
    document.getElementById('btn-copy-crushes').addEventListener('click', () => {
      const records = this.engine.crushRecords;
      if (records.length === 0) return;
      const lines = [
        'PRISM CD CHESS 3D — OFFICIAL CRUSH RECORD',
        '=========================================',
        ...records.map(
          (r) =>
            `#${r.id} (Move ${r.moveNumber}, ${r.timestamp}): ${r.attacker.color === 'w' ? 'White' : 'Black'} ${r.attacker.name} CRUSHED ${r.victim.color === 'w' ? 'White' : 'Black'} ${r.victim.name} on ${r.capturedSquare} (${r.san}, ${r.crushType}, +${r.victim.value} pts)`
        ),
      ];
      navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
      const btn = document.getElementById('btn-copy-crushes');
      btn.textContent = 'Copied!';
      setTimeout(() => (btn.textContent = 'Copy Log'), 1400);
    });

    // Populate Team Color Swatches (White/Team 1 & Black/Team 2)
    this._buildTeamColorSwatches('team-w-swatches', 'w');
    this._buildTeamColorSwatches('team-b-swatches', 'b');

    // Populate Background Layout cards
    const bgGrid = document.getElementById('bg-layout-grid');
    BACKGROUND_LAYOUTS.forEach((layout) => {
      const card = document.createElement('button');
      card.className = 'layout-card';
      card.dataset.layout = layout.id;
      card.innerHTML = `
        <div class="layout-swatch" style="background: ${layout.previewGradient}"></div>
        <div class="layout-info">
          <strong>${layout.name}</strong>
          <small>${layout.subtitle}</small>
        </div>
      `;
      card.addEventListener('click', () => {
        this.settings.bgLayout = layout.id;
        this._applySettingsToSystems();
        this._syncSettingsUI();
      });
      bgGrid.appendChild(card);
    });

    // Populate Sound Pack cards
    const packGrid = document.getElementById('sound-pack-grid');
    SOUND_PACKS.forEach((pack) => {
      const card = document.createElement('button');
      card.className = 'sound-pack-card';
      card.dataset.pack = pack.id;
      card.innerHTML = `<strong>${pack.name}</strong><small>${pack.desc}</small>`;
      card.addEventListener('click', () => {
        this.settings.soundPack = pack.id;
        this._applySettingsToSystems();
        this._syncSettingsUI();
        this.sound.playMove();
      });
      packGrid.appendChild(card);
    });

    // Segmented settings controls
    this._bindSegControl('setting-mode', (val) => {
      this.settings.mode = val;
      this._syncSettingsUI();
      this._updateHUD();
      if (val === 'ai') this._maybeTriggerAIMove();
    });

    this._bindSegControl('setting-difficulty', (val) => {
      this.settings.difficulty = val;
      this._updateHUD();
    });

    this._bindSegControl('setting-player-color', (val) => {
      if (this.settings.playerColor !== val) {
        this.settings.playerColor = val;
        this._setCameraSide(val);
        this._updateHUD();
        this._maybeTriggerAIMove();
      }
    });

    // Toggles & sliders
    document.getElementById('setting-auto-flip').addEventListener('change', (e) => {
      this.settings.autoFlip = e.target.checked;
    });

    document.getElementById('setting-sound-enabled').addEventListener('change', (e) => {
      this.settings.soundEnabled = e.target.checked;
      this._applySettingsToSystems();
    });

    document.getElementById('setting-volume').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.settings.volume = v / 100;
      document.getElementById('vol-readout').textContent = `${v}%`;
      this._applySettingsToSystems();
    });

    document.getElementById('setting-cd-intensity').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.settings.cdIntensity = v / 100;
      document.getElementById('cd-readout').textContent = `${v}%`;
      this._applySettingsToSystems();
    });

    document.getElementById('setting-crush-fx').addEventListener('change', (e) => {
      this.settings.crushFx = e.target.checked;
      this._applySettingsToSystems();
    });

    document.getElementById('setting-cam-shake').addEventListener('change', (e) => {
      this.settings.camShake = e.target.checked;
      this._applySettingsToSystems();
    });

    // Sound test buttons
    document.getElementById('btn-test-move').addEventListener('click', () => this.sound.playMove());
    document.getElementById('btn-test-crush').addEventListener('click', () => this.sound.playCrush());
    document.getElementById('btn-test-check').addEventListener('click', () => this.sound.playCheck());

    // Promotion modal choices
    document.querySelectorAll('.promo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.pendingPromotion) return;
        const { from, to } = this.pendingPromotion;
        const promoPiece = btn.dataset.piece;
        this.pendingPromotion = null;
        this._closeModal('promotion-modal');
        this._executeMove(from, to, promoPiece);
      });
    });

    // Game over buttons
    document.getElementById('btn-review-board').addEventListener('click', () => this._closeModal('gameover-modal'));
    document.getElementById('btn-play-again').addEventListener('click', () => {
      this._closeModal('gameover-modal');
      this.startNewGame();
    });

    // Close modals by clicking backdrop (except promotion)
    document.getElementById('settings-modal').addEventListener('click', (e) => {
      if (e.target.id === 'settings-modal') this._closeModal('settings-modal');
    });

    this._syncSettingsUI();
  }

  _buildTeamColorSwatches(containerId, side) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    TEAM_COLORS.forEach((col) => {
      const btn = document.createElement('button');
      btn.className = 'color-swatch-btn';
      btn.dataset.colorId = col.id;
      btn.innerHTML = `<span class="swatch-dot" style="background:${col.swatch}"></span><span>${col.name.replace('Pearl ', '').replace('Crimson ', '').replace('Sapphire ', '').replace('Emerald ', '').replace('Royal ', '').replace('Cyber ', '')}</span>`;
      btn.title = col.name;
      btn.addEventListener('click', () => {
        if (side === 'w') this.settings.teamWhiteColor = col.id;
        else this.settings.teamBlackColor = col.id;
        this._applySettingsToSystems();
        this._updateHUD();
        this.sound.playSelect();
      });
      grid.appendChild(btn);
    });
  }

  _bindSegControl(id, onChange) {
    const group = document.getElementById(id);
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        group.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        onChange(btn.dataset.value);
      });
    });
  }

  _syncSettingsUI() {
    document.querySelectorAll('#setting-mode .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === this.settings.mode);
    });
    document.getElementById('ai-options-group').classList.toggle('hidden', this.settings.mode !== 'ai');

    document.querySelectorAll('#setting-difficulty .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === this.settings.difficulty);
    });
    document.querySelectorAll('#setting-player-color .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === this.settings.playerColor);
    });
    document.querySelectorAll('#team-w-swatches .color-swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.colorId === this.settings.teamWhiteColor);
    });
    document.querySelectorAll('#team-b-swatches .color-swatch-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.colorId === this.settings.teamBlackColor);
    });
    const wCfg = getTeamColorConfig(this.settings.teamWhiteColor);
    const bCfg = getTeamColorConfig(this.settings.teamBlackColor);
    const wLbl = document.getElementById('team-w-color-name');
    const bLbl = document.getElementById('team-b-color-name');
    if (wLbl) wLbl.textContent = wCfg.name;
    if (bLbl) bLbl.textContent = bCfg.name;

    document.querySelectorAll('.layout-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.layout === this.settings.bgLayout);
    });
    document.querySelectorAll('.sound-pack-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.pack === this.settings.soundPack);
    });

    const layoutMeta = BACKGROUND_LAYOUTS.find((l) => l.id === this.settings.bgLayout);
    if (layoutMeta) {
      document.getElementById('bg-indicator').textContent = `Stage: ${layoutMeta.name}`;
    }

    const diffLabel = this.settings.difficulty.charAt(0).toUpperCase() + this.settings.difficulty.slice(1);
    document.getElementById('mode-badge').textContent =
      this.settings.mode === 'ai' ? `Human vs AI · ${diffLabel}` : 'Human vs Human · Local 2P';
    document.getElementById('mode-quick-label').textContent =
      this.settings.mode === 'ai' ? '🤖 vs AI' : '👥 2P Human';
  }

  _applySettingsToSystems() {
    this.envManager.setLayout(this.settings.bgLayout);
    this.pieceFactory.setTeamColor('w', this.settings.teamWhiteColor);
    this.pieceFactory.setTeamColor('b', this.settings.teamBlackColor);
    this.pieceFactory.setCDIntensity(this.settings.cdIntensity);
    this.sound.enabled = this.settings.soundEnabled;
    this.sound.volume = this.settings.volume;
    this.sound.pack = this.settings.soundPack;
    this.crushFX.enabled = this.settings.crushFx;
    this.crushFX.cameraShakeEnabled = this.settings.camShake;
  }

  _openModal(id) {
    const el = document.getElementById(id);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  }

  _closeModal(id) {
    const el = document.getElementById(id);
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  _bindCanvasInput() {
    let downX = 0;
    let downY = 0;
    let pointerDown = false;
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      pointerDown = true;
      this.isPointerDragging = false;
    });

    dom.addEventListener('pointermove', (e) => {
      if (pointerDown && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
        this.isPointerDragging = true;
        this._clearHover();
        return;
      }
      this._handlePointerHover(e);
    });

    dom.addEventListener('pointerleave', () => {
      pointerDown = false;
      this.isPointerDragging = false;
      this._clearHover();
    });

    dom.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      pointerDown = false;
      this.isPointerDragging = false;
      if (dist > 6) return; // User orbited/dragged camera
      this._handleBoardClick(e);
    });
  }

  _clearHover() {
    if (this.hoveredSquare !== null) {
      this.hoveredSquare = null;
      this.hoverKind = null;
      this.board3D.setHoverTarget(null);
      this.renderer.domElement.style.cursor = 'grab';
      const tip = document.getElementById('hover-tooltip');
      if (tip) tip.classList.remove('visible', 'crush', 'inspect');
    }
  }

  _handlePointerHover(event) {
    if (this.isAnimating || this.pendingPromotion || this.isPointerDragging) {
      this._clearHover();
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pickTargets = [
      ...this.piecesGroup.children,
      ...this.board3D.moveDots,
      ...this.board3D.captureRings,
      ...this.board3D.tileMeshes,
    ];
    const hits = this.raycaster.intersectObjects(pickTargets, true);
    if (hits.length === 0) {
      this._clearHover();
      return;
    }

    let square = null;
    let overMoveMarker = false;
    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData?.isMoveMarker) {
          square = obj.userData.targetSquare;
          overMoveMarker = true;
          break;
        }
        if (obj.userData?.isPiece && obj.userData.square) {
          square = obj.userData.square;
          break;
        }
        if (obj.userData?.isTile) {
          square = obj.userData.square;
          break;
        }
        obj = obj.parent;
      }
      if (square) break;
    }

    const piece = square ? this.engine.getPiece(square) : null;
    if (!piece) {
      this._clearHover();
      if (overMoveMarker || (this.selectedSquare && this.legalMovesForSelected.some((m) => m.to === square))) {
        this.renderer.domElement.style.cursor = 'pointer';
      }
      return;
    }

    const status = this.engine.getGameStatus();
    const isHumanTurn =
      !status.over &&
      !this.isAIThinking &&
      (this.settings.mode === 'human' || this.engine.turn() === this.settings.playerColor);

    const isCrushTarget =
      isHumanTurn &&
      Boolean(this.selectedSquare) &&
      this.legalMovesForSelected.some((m) => m.to === square && m.captured);

    const isFriendlyPlayable = isHumanTurn && piece.color === this.engine.turn();
    const kind = isCrushTarget ? 'crush' : isFriendlyPlayable ? 'friendly' : 'inspect';

    const changed = this.hoveredSquare !== square || this.hoverKind !== kind;
    this.hoveredSquare = square;
    this.hoverKind = kind;

    this.renderer.domElement.style.cursor = kind === 'friendly' || kind === 'crush' ? 'pointer' : 'grab';

    if (changed) {
      this.board3D.setHoverTarget(square, kind);
      const wp = squareToWorld(square);
      this.hoverLightTargetPos.set(wp.x, 2.75, wp.z);
      this.hoverLight.color.setHex(kind === 'crush' ? 0xff2a6d : kind === 'inspect' ? 0xc084fc : 0x38bdf8);

      if (kind === 'friendly' || kind === 'crush') {
        this.sound.playHover();
      }

      this._updateHoverTooltip(square, piece, kind);
    }
  }

  _updateHoverTooltip(square, piece, kind) {
    const tip = document.getElementById('hover-tooltip');
    if (!tip) return;
    const meta = PIECE_INFO[piece.type];
    const sideLabel = piece.color === 'w' ? 'White' : 'Black';
    const sqUpper = square.toUpperCase();

    tip.classList.remove('crush', 'inspect');
    if (kind === 'crush') {
      tip.classList.add('crush');
      tip.innerHTML = `<span class="ht-symbol">💥</span><span>CRUSH TARGET: ${meta[piece.color]} ${sideLabel} ${meta.name} (${sqUpper})</span><span class="ht-sub">+${meta.value} pts · Click to Crush</span>`;
    } else if (kind === 'friendly') {
      const legalCount = this.engine.getLegalMoves(square).length;
      const hint = legalCount > 0 ? `${legalCount} legal move${legalCount === 1 ? '' : 's'}` : 'No legal moves';
      tip.innerHTML = `<span class="ht-symbol">${meta[piece.color]}</span><span>${sideLabel} ${meta.name} · ${sqUpper}</span><span class="ht-sub">${hint}</span>`;
    } else {
      tip.classList.add('inspect');
      tip.innerHTML = `<span class="ht-symbol">${meta[piece.color]}</span><span>${sideLabel} ${meta.name} · ${sqUpper}</span><span class="ht-sub">Value: ${meta.value || 'Royal'}</span>`;
    }
    tip.classList.add('visible');
  }

  _handleBoardClick(event) {
    if (this.isAnimating || this.isAIThinking || this.pendingPromotion) return;
    const status = this.engine.getGameStatus();
    if (status.over) return;

    // In AI mode, only allow input on human player's turn
    if (this.settings.mode === 'ai' && this.engine.turn() !== this.settings.playerColor) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Raycast pieces, move markers, and board tiles
    const pickTargets = [
      ...this.piecesGroup.children,
      ...this.board3D.moveDots,
      ...this.board3D.captureRings,
      ...this.board3D.tileMeshes,
    ];
    const hits = this.raycaster.intersectObjects(pickTargets, true);
    if (hits.length === 0) {
      this._clearSelection();
      return;
    }

    let clickedSquare = null;
    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData?.isMoveMarker) {
          clickedSquare = obj.userData.targetSquare;
          break;
        }
        if (obj.userData?.isPiece && obj.userData.square) {
          clickedSquare = obj.userData.square;
          break;
        }
        if (obj.userData?.isTile) {
          clickedSquare = obj.userData.square;
          break;
        }
        obj = obj.parent;
      }
      if (clickedSquare) break;
    }

    if (!clickedSquare) return;

    // Check if clicking a legal destination for currently selected piece
    if (this.selectedSquare) {
      const matchingMove = this.legalMovesForSelected.find((m) => m.to === clickedSquare);
      if (matchingMove) {
        if (this.engine.needsPromotion(this.selectedSquare, clickedSquare)) {
          this.pendingPromotion = { from: this.selectedSquare, to: clickedSquare };
          this._openModal('promotion-modal');
          return;
        }
        this._executeMove(this.selectedSquare, clickedSquare);
        return;
      }
    }

    // Otherwise try selecting a friendly piece on clickedSquare
    const piece = this.engine.getPiece(clickedSquare);
    if (piece && piece.color === this.engine.turn()) {
      const legal = this.engine.getLegalMoves(clickedSquare);
      this.selectedSquare = clickedSquare;
      this.legalMovesForSelected = legal;
      this.board3D.showLegalMoves(clickedSquare, legal);
      this.sound.playSelect();
    } else {
      if (this.selectedSquare) this.sound.playIllegal();
      this._clearSelection();
    }
  }

  _clearSelection() {
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.board3D.clearMoveIndicators();
  }

  _rebuildBoardMeshes() {
    // Clear active pieces on board
    while (this.piecesGroup.children.length > 0) {
      this.piecesGroup.remove(this.piecesGroup.children[0]);
    }
    this.pieceMap.clear();

    // Clear 3D capture trays
    while (this.trayGroup.children.length > 0) {
      this.trayGroup.remove(this.trayGroup.children[0]);
    }
    this.trayMeshes = { w: [], b: [] };

    const board = this.engine.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f];
        if (!cell) continue;
        const mesh = this.pieceFactory.createPiece(cell.type, cell.color);
        const pos = squareToWorld(cell.square);
        mesh.position.copy(pos);
        mesh.scale.setScalar(this.pieceBaseScale);
        mesh.userData.square = cell.square;
        this.piecesGroup.add(mesh);
        this.pieceMap.set(cell.square, mesh);
      }
    }

    // Re-populate capture trays from current crushRecords (for Undo sync)
    for (const rec of this.engine.crushRecords) {
      this._addCrushedTrophyToTray(rec.victim.type, rec.victim.color);
    }

    // Sync last move & check markers
    const lastRec = this.engine.moveRecords[this.engine.moveRecords.length - 1];
    if (lastRec) {
      this.board3D.setLastMove(lastRec.move.from, lastRec.move.to);
    } else {
      this.board3D.setLastMove(null, null);
    }
    const status = this.engine.getGameStatus();
    this.board3D.setCheckSquare(status.kingInCheckSquare);
  }

  _addCrushedTrophyToTray(pieceType, victimColor) {
    const list = this.trayMeshes[victimColor];
    const slotPos = this.board3D.getTraySlotPosition(victimColor, list.length);
    const trophy = this.pieceFactory.createPiece(pieceType, victimColor);
    trophy.scale.setScalar(0.74);
    trophy.position.copy(slotPos);
    trophy.rotation.y = (Math.random() - 0.5) * 0.5;
    this.trayGroup.add(trophy);
    list.push(trophy);
  }

  _executeMove(from, to, promotion = 'q') {
    this._clearSelection();
    this._clearHover();
    const record = this.engine.makeMove(from, to, promotion);
    if (!record) return;

    const { move, crushRecord } = record;
    const movingMesh = this.pieceMap.get(from);
    if (!movingMesh) {
      this._rebuildBoardMeshes();
      this._afterMoveComplete(record);
      return;
    }

    this.isAnimating = true;
    this.pieceMap.delete(from);

    // Locate victim mesh if this move crushes an enemy piece
    let victimMesh = null;
    let victimPos = null;
    if (crushRecord) {
      victimMesh = this.pieceMap.get(crushRecord.capturedSquare) || null;
      victimPos = squareToWorld(crushRecord.capturedSquare);
      this.pieceMap.delete(crushRecord.capturedSquare);
    }

    // Handle castling rook movement concurrently
    let rookAnim = null;
    if (move.flags.includes('k') || move.flags.includes('q')) {
      const rank = move.color === 'w' ? '1' : '8';
      const rookFrom = move.flags.includes('k') ? `h${rank}` : `a${rank}`;
      const rookTo = move.flags.includes('k') ? `f${rank}` : `d${rank}`;
      const rookMesh = this.pieceMap.get(rookFrom);
      if (rookMesh) {
        this.pieceMap.delete(rookFrom);
        this.pieceMap.set(rookTo, rookMesh);
        rookMesh.userData.square = rookTo;
        rookAnim = {
          mesh: rookMesh,
          start: rookMesh.position.clone(),
          end: squareToWorld(rookTo),
          arcHeight: 0.45,
          elapsed: 0,
          duration: 0.42,
        };
      }
    }

    const startPos = squareToWorld(from);
    movingMesh.position.copy(startPos);
    movingMesh.scale.setScalar(this.pieceBaseScale);
    const endPos = squareToWorld(to);
    const isKnight = move.piece === 'n';
    const isCrush = Boolean(crushRecord);

    this.pieceMap.set(to, movingMesh);
    movingMesh.userData.square = to;

    let crushTriggered = false;
    const mainAnim = {
      mesh: movingMesh,
      start: startPos,
      end: endPos,
      arcHeight: isKnight ? 1.95 : isCrush ? 1.05 : 0.32,
      elapsed: 0,
      duration: isCrush ? 0.44 : 0.34,
      onProgress: (t) => {
        // Trigger visceral 3D crush impact right as attacker slams onto victim
        if (isCrush && !crushTriggered && t >= 0.76) {
          crushTriggered = true;
          if (victimMesh) {
            this.piecesGroup.remove(victimMesh);
          }
          const victimTeamCfg = this.pieceFactory.getTeamColorConfig(crushRecord.victim.color);
          this.crushFX.triggerCrush(victimPos, crushRecord.victim.color, crushRecord.victim.value, victimTeamCfg.mainHex);
          this.sound.playCrush();
          this._addCrushedTrophyToTray(crushRecord.victim.type, crushRecord.victim.color);
          this._showCrushToast(crushRecord);
        }
        // Squash victim slightly right before shattering
        if (isCrush && !crushTriggered && victimMesh && t > 0.56) {
          const sq = 1 - ((t - 0.56) / 0.2) * 0.48;
          const bs = this.pieceBaseScale;
          victimMesh.scale.set(bs * (1 + (1 - sq) * 0.35), bs * Math.max(0.3, sq), bs * (1 + (1 - sq) * 0.35));
        }
      },
      onDone: () => {
        // If pawn promoted, swap 3D piece mesh to promoted piece!
        if (move.promotion) {
          this.piecesGroup.remove(movingMesh);
          const promotedMesh = this.pieceFactory.createPiece(move.promotion, move.color);
          promotedMesh.position.copy(endPos);
          promotedMesh.scale.setScalar(this.pieceBaseScale);
          promotedMesh.userData.square = to;
          this.piecesGroup.add(promotedMesh);
          this.pieceMap.set(to, promotedMesh);
          this.sound.playPromotion();
        } else if (!isCrush) {
          if (rookAnim) this.sound.playCastle();
          else this.sound.playMove();
        }

        this.isAnimating = false;
        this._afterMoveComplete(record);
      },
    };

    this.activeAnimations.push(mainAnim);
    if (rookAnim) this.activeAnimations.push(rookAnim);
  }

  _afterMoveComplete(record) {
    this.board3D.setLastMove(record.move.from, record.move.to);
    const status = this.engine.getGameStatus();
    this.board3D.setCheckSquare(status.kingInCheckSquare);

    this._updateHUD();

    if (status.over) {
      const isWin =
        status.state === 'checkmate' &&
        (this.settings.mode === 'human' || status.winner === this.settings.playerColor);
      setTimeout(() => this.sound.playGameOver(isWin), 260);
      this._showGameOverModal(status);
      return;
    }

    if (status.inCheck) {
      setTimeout(() => this.sound.playCheck(), 140);
    }

    if (this.settings.mode === 'human' && this.settings.autoFlip) {
      this._setCameraSide(this.engine.turn());
    }

    this._maybeTriggerAIMove();
  }

  async _maybeTriggerAIMove() {
    if (this.settings.mode !== 'ai') return;
    if (this.engine.getGameStatus().over) return;
    if (this.engine.turn() === this.settings.playerColor) return;

    const myToken = ++this.aiToken;
    this.isAIThinking = true;
    this._updateHUD();

    const bestMove = await computeBestAIMove(this.engine.fen(), this.settings.difficulty);
    if (myToken !== this.aiToken) return; // Cancelled by reset/undo

    this.isAIThinking = false;
    if (bestMove) {
      this._executeMove(bestMove.from, bestMove.to, bestMove.promotion || 'q');
    } else {
      this._updateHUD();
    }
  }

  undoMove() {
    if (this.isAnimating) return;
    this.aiToken++;
    this.isAIThinking = false;
    this._clearSelection();

    // In AI mode, undo both AI's reply and human's move so it's human's turn again
    if (this.settings.mode === 'ai' && this.engine.moveRecords.length >= 2 && this.engine.turn() === this.settings.playerColor) {
      this.engine.undo();
      this.engine.undo();
    } else {
      this.engine.undo();
    }

    this._rebuildBoardMeshes();
    this._updateHUD();
    this.sound.playSelect();
  }

  startNewGame() {
    this.aiToken++;
    this.isAnimating = false;
    this.isAIThinking = false;
    this.activeAnimations = [];
    this.pendingPromotion = null;
    this._closeModal('promotion-modal');
    this._closeModal('gameover-modal');
    this._clearSelection();

    this.engine.reset();
    this._rebuildBoardMeshes();
    this._updateHUD();

    if (this.settings.mode === 'ai') {
      this._setCameraSide(this.settings.playerColor);
      this._maybeTriggerAIMove();
    } else {
      this._setCameraSide('w');
    }
  }

  flipCamera() {
    const next = this.cameraOrientation === 'w' ? 'b' : 'w';
    this._setCameraSide(next);
  }

  _setCameraSide(color) {
    this.cameraOrientation = color;
    this.cameraGoal = color === 'w' ? new THREE.Vector3(0, 9.2, 10.6) : new THREE.Vector3(0, 9.2, -10.6);
  }

  _showCrushToast(rec) {
    const toast = document.getElementById('crush-toast');
    const body = document.getElementById('crush-toast-body');
    const atkSide = rec.attacker.color === 'w' ? 'White' : 'Black';
    const vicSide = rec.victim.color === 'w' ? 'White' : 'Black';
    body.innerHTML = `${rec.attacker.symbol} <b>${atkSide} ${rec.attacker.name}</b> crushed ${rec.victim.symbol} <b>${vicSide} ${rec.victim.name}</b> on ${rec.capturedSquare.toUpperCase()} <span style="color:#fde047">(+${rec.victim.value})</span>`;
    toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  _showGameOverModal(status) {
    const stats = this.engine.getCrushStats();
    document.getElementById('gameover-title').textContent = status.title;
    document.getElementById('gameover-subtitle').textContent = status.subtitle;
    document.getElementById('gameover-summary').innerHTML = `
      <div>Total Moves Played: <strong>${this.engine.moveRecords.length}</strong></div>
      <div>Total Pieces Crushed: <strong>${stats.total}</strong></div>
      <div>White Crushes: <strong>${stats.whiteCrushes.length}</strong> (${stats.whiteScore} pts) · Black Crushes: <strong>${stats.blackCrushes.length}</strong> (${stats.blackScore} pts)</div>
    `;
    this._openModal('gameover-modal');
  }

  _updateHUD() {
    const status = this.engine.getGameStatus();
    const turn = this.engine.turn();
    const pill = document.getElementById('status-pill');
    const dot = document.getElementById('turn-dot');
    const titleEl = document.getElementById('status-title');
    const subEl = document.getElementById('status-subtitle');

    dot.className = `turn-dot ${turn === 'w' ? 'white' : 'black'}`;
    const activeTeamCfg = this.pieceFactory.getTeamColorConfig(turn);
    dot.style.background = activeTeamCfg.swatch;
    dot.style.boxShadow = `0 0 12px ${activeTeamCfg.swatch}`;

    // Update Crush Record team chips with active chosen colors
    const wCfg = this.pieceFactory.getTeamColorConfig('w');
    const bCfg = this.pieceFactory.getTeamColorConfig('b');
    const chipW = document.getElementById('chip-team-w');
    const chipB = document.getElementById('chip-team-b');
    if (chipW) {
      chipW.textContent = wCfg.name;
      chipW.style.background = wCfg.swatch;
      chipW.style.color = wCfg.isLight ? '#0f172a' : '#ffffff';
    }
    if (chipB) {
      chipB.textContent = bCfg.name;
      chipB.style.background = bCfg.swatch;
      chipB.style.color = bCfg.isLight ? '#0f172a' : '#ffffff';
    }
    pill.classList.toggle('in-check', Boolean(status.inCheck));
    pill.classList.toggle('thinking', this.isAIThinking);

    if (this.isAIThinking) {
      titleEl.textContent = 'AI Opponent Thinking…';
      subEl.textContent = `Calculating tactical response (${this.settings.difficulty})`;
    } else {
      titleEl.textContent = status.title;
      subEl.textContent = status.subtitle;
    }

    this._renderCrushRecord();
    this._renderMoveHistory();
    this._syncSettingsUI();
  }

  _renderCrushRecord() {
    const stats = this.engine.getCrushStats();
    document.getElementById('crush-total-count').textContent = String(stats.total);
    document.getElementById('white-crush-count').textContent = String(stats.whiteCrushes.length);
    document.getElementById('white-crush-pts').textContent = String(stats.whiteScore);
    document.getElementById('black-crush-count').textContent = String(stats.blackCrushes.length);
    document.getElementById('black-crush-pts').textContent = String(stats.blackScore);

    document.getElementById('white-adv').textContent = stats.advantage > 0 ? `+${stats.advantage}` : '';
    document.getElementById('black-adv').textContent = stats.advantage < 0 ? `+${Math.abs(stats.advantage)}` : '';

    document.getElementById('white-captured-icons').textContent = stats.whiteCrushes
      .map((c) => c.victim.symbol)
      .join(' ');
    document.getElementById('black-captured-icons').textContent = stats.blackCrushes
      .map((c) => c.victim.symbol)
      .join(' ');

    const listEl = document.getElementById('crush-log-list');
    if (this.engine.crushRecords.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No pieces crushed yet.<br />Capture an enemy piece to record a crush!</div>`;
      return;
    }

    // Newest crush at top
    const reversed = [...this.engine.crushRecords].reverse();
    listEl.innerHTML = reversed
      .map((r) => {
        const atkSide = r.attacker.color === 'w' ? 'W' : 'B';
        const vicSide = r.victim.color === 'w' ? 'W' : 'B';
        const badge = r.isCheckmate
          ? '<span class="crush-tag">MATE CRUSH</span>'
          : r.isCheck
          ? '<span class="crush-tag">CHECK</span>'
          : '';
        return `
          <div class="crush-item">
            <div class="crush-item-top">
              <div class="crush-vs">
                <span>${r.attacker.symbol} ${atkSide} ${r.attacker.name}</span>
                <span class="crush-arrow">crushed</span>
                <span>${r.victim.symbol} ${vicSide} ${r.victim.name}</span>
              </div>
              <span class="crush-pts">+${r.victim.value}</span>
            </div>
            <div class="crush-item-meta">
              <span>#${r.id} · Move ${r.moveNumber} · <b>${r.san}</b> (${r.crushType})</span>
              <span>${badge || r.timestamp}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  _renderMoveHistory() {
    const records = this.engine.moveRecords;
    document.getElementById('moves-total-count').textContent = String(records.length);
    const listEl = document.getElementById('moves-list');
    if (records.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Make the opening move to begin the match.</div>`;
      return;
    }

    const rows = [];
    for (let i = 0; i < records.length; i += 2) {
      const w = records[i];
      const b = records[i + 1];
      rows.push(`
        <div class="move-row">
          <span class="move-num">${w.moveNumber}.</span>
          <span class="move-cell ${w.crushRecord ? 'capture' : ''}">${w.move.san}</span>
          <span class="move-cell ${b?.crushRecord ? 'capture' : ''}">${b ? b.move.san : ''}</span>
        </div>
      `);
    }
    listEl.innerHTML = rows.join('');
    listEl.scrollTop = listEl.scrollHeight;
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // Update piece animations
    for (let i = this.activeAnimations.length - 1; i >= 0; i--) {
      const anim = this.activeAnimations[i];
      anim.elapsed += dt;
      const rawT = Math.min(1, anim.elapsed / anim.duration);
      // Smooth cubic ease-in-out
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      anim.mesh.position.lerpVectors(anim.start, anim.end, t);
      anim.mesh.position.y += Math.sin(rawT * Math.PI) * anim.arcHeight;

      if (anim.onProgress) anim.onProgress(rawT);

      if (rawT >= 1) {
        anim.mesh.position.copy(anim.end);
        this.activeAnimations.splice(i, 1);
        if (anim.onDone) anim.onDone();
      }
    }

    // Smooth 3D hover levitation, scale spring, CD base disc spin, and dynamic spotlight
    const animatingSet = new Set(this.activeAnimations.map((a) => a.mesh));
    const lerpRate = Math.min(1, dt * 12);
    for (const [sq, mesh] of this.pieceMap.entries()) {
      if (animatingSet.has(mesh)) continue;
      const isHovered = sq === this.hoveredSquare;
      const isSelected = sq === this.selectedSquare;

      let targetY = 0;
      let targetScale = this.pieceBaseScale;
      if (isHovered) {
        if (this.hoverKind === 'friendly') {
          targetY = 0.3 + Math.sin(elapsed * 5.8) * 0.045;
          targetScale = this.pieceBaseScale * 1.095;
        } else if (this.hoverKind === 'crush') {
          targetY = 0.2 + Math.sin(elapsed * 11.5) * 0.035;
          targetScale = this.pieceBaseScale * 1.08;
        } else {
          targetY = 0.16 + Math.sin(elapsed * 4.5) * 0.025;
          targetScale = this.pieceBaseScale * 1.05;
        }
      } else if (isSelected) {
        targetY = 0.18 + Math.sin(elapsed * 4.2) * 0.03;
        targetScale = this.pieceBaseScale * 1.06;
      }

      mesh.position.y += (targetY - mesh.position.y) * lerpRate;
      const nextScale = mesh.scale.x + (targetScale - mesh.scale.x) * lerpRate;
      mesh.scale.setScalar(nextScale);

      // Spin the piece's holographic CD base disc when hovered or selected
      if (isHovered || isSelected) {
        for (const child of mesh.children) {
          if (child.userData?.isCDDisc) {
            child.rotation.z += dt * (isHovered ? 3.4 : 1.6);
          }
        }
      }
    }

    // Smoothly glide & fade dynamic hover spotlight
    const targetLightInt = this.hoveredSquare ? (this.hoverKind === 'crush' ? 38 : 28) : 0;
    this.hoverLight.intensity += (targetLightInt - this.hoverLight.intensity) * Math.min(1, dt * 10);
    this.hoverLight.position.lerp(this.hoverLightTargetPos, Math.min(1, dt * 14));

    // Smooth camera side-flip interpolation
    if (this.cameraGoal) {
      this.camera.position.lerp(this.cameraGoal, Math.min(1, dt * 5.2));
      if (this.camera.position.distanceTo(this.cameraGoal) < 0.06) {
        this.camera.position.copy(this.cameraGoal);
        this.cameraGoal = null;
      }
    }

    this.controls.update();

    // Update visual effects, CD shader time, board markers & 3D background stage
    this.pieceFactory.update(dt);
    this.board3D.update(elapsed);
    this.envManager.update(elapsed, dt);
    this.crushFX.update(dt);

    // Apply brief damped camera shake on crush
    const shake = this.crushFX.getCameraShakeOffset();
    if (shake.lengthSq() > 0) {
      this.camera.position.add(shake);
      this.renderer.render(this.scene, this.camera);
      this.camera.position.sub(shake);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__chessApp = new Chess3DApp();
});

