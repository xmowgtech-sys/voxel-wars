import { GameSettings } from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  fov: 82,
  renderDistance: 128,
  dynamicFov: true,
  smoothLighting: true,
  fpsCounter: true,
  texturePack: 'default',
  sensitivity: 1.0,
  autoSprint: true,
  crosshairColor: '#ffffff',
  crosshairSize: 14,
  showCps: true,
  showKeystrokes: false,
  motionBlur: false,
  motionBlurStrength: 55,
  hud: {
    showBotRoles: false,
    showScoreboard: true,
    showKillFeed: true,
    showChat: true,
    hudScale: 1.0,
  },
  mobileControls: 'auto',
  mobileLayout: {
    jump: { x: 86, y: 74, size: 64 },
    sneak: { x: 86, y: 56, size: 54 },
    attack: { x: 74, y: 68, size: 64 },
    place: { x: 74, y: 84, size: 60 },
    shop: { x: 14, y: 52, size: 48 },
    drop: { x: 14, y: 40, size: 46 },
  },
  keybinds: {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jump: 'Space',
    sneak: 'ShiftLeft',
    sprint: 'ControlLeft',
    inventory: 'KeyE',
    drop: 'KeyQ',
  },
  audio: {
    master: 0.75,
    sfx: 0.85,
    hits: 0.9,
    bedBreak: 1.0,
    voice: 0.95,
    voiceEnabled: true,
  },
};

const SETTINGS_KEY = 'voxelwars_settings_v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      showCps:
        parsed.showCps !== undefined
          ? Boolean(parsed.showCps)
          : DEFAULT_SETTINGS.showCps,
      motionBlur:
        parsed.motionBlur !== undefined
          ? Boolean(parsed.motionBlur)
          : DEFAULT_SETTINGS.motionBlur,
      motionBlurStrength:
        typeof parsed.motionBlurStrength === 'number'
          ? Math.max(0, Math.min(100, parsed.motionBlurStrength))
          : DEFAULT_SETTINGS.motionBlurStrength,
      hud: { ...DEFAULT_SETTINGS.hud, ...(parsed.hud || {}) },
      mobileLayout: { ...DEFAULT_SETTINGS.mobileLayout, ...(parsed.mobileLayout || {}) },
      keybinds: { ...DEFAULT_SETTINGS.keybinds, ...(parsed.keybinds || {}) },
      audio: { ...DEFAULT_SETTINGS.audio, ...(parsed.audio || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)')?.matches === true
  );
}

export class InputHub {
  public keysHeld = new Set<string>();
  public justPressed = new Set<string>();
  public mouseLeftHeld = false;
  public mouseRightHeld = false;
  public mouseLeftJustPressed = false;
  public mouseRightJustPressed = false;
  public leftClickCount = 0;
  public rightClickCount = 0;
  public lookDeltaX = 0;
  public lookDeltaY = 0;
  public scrollSlotDelta = 0;
  public selectedHotbarSlot: number | null = null;

  // Mobile touch states
  public mobileMoveX = 0;
  public mobileMoveY = 0;
  public mobileSprintLock = false;
  public mobileSneakToggle = false;
  public mobileJumpHeld = false;
  public mobileAttackHeld = false;
  public mobilePlaceHeld = false;
  public mobileAttackJustPressed = false;
  public mobilePlaceJustPressed = false;

  // CPS sliding window timestamps
  private lmbTimestamps: number[] = [];
  private rmbTimestamps: number[] = [];

  private canvas: HTMLElement | null = null;
  private isPlayingCb: () => boolean = () => false;
  private isOverlayOpenCb: () => boolean = () => false;

  public pointerLocked = false;
  private pointerLockGraceUntil = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  attach(
    canvas: HTMLElement,
    isPlaying: () => boolean,
    isOverlayOpen: () => boolean,
  ) {
    this.canvas = canvas;
    this.isPlayingCb = isPlaying;
    this.isOverlayOpenCb = isOverlayOpen;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu, { capture: true });
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.canvas?.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu, { capture: true });
    window.removeEventListener('wheel', this.onWheel);
  }

  requestPointerLock() {
    if (this.canvas && document.pointerLockElement !== this.canvas) {
      const userActive =
        typeof navigator !== 'undefined' && 'userActivation' in navigator
          ? (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? true
          : true;
      if (!userActive) return;
      try {
        this.pointerLockGraceUntil = performance.now() + 80;
        const res = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Fallback drag-look works if browser blocks pointer lock
      }
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
  }

  clearAll() {
    this.keysHeld.clear();
    this.justPressed.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.mouseLeftJustPressed = false;
    this.mouseRightJustPressed = false;
    this.leftClickCount = 0;
    this.rightClickCount = 0;
    this.isDraggingLook = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileJumpHeld = false;
    this.mobileAttackHeld = false;
    this.mobilePlaceHeld = false;
  }

  private lastLmbDownTime = 0;
  private lastRmbDownTime = 0;

  recordLmbClick(count = 1) {
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      this.lmbTimestamps.push(now);
    }
    this.leftClickCount += count;
    this.mouseLeftJustPressed = true;
  }

  recordRmbClick(count = 1) {
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      this.rmbTimestamps.push(now);
    }
    this.rightClickCount += count;
    this.mouseRightJustPressed = true;
  }

  /**
   * Simulates or triggers a 1.8.9 drag-click / butterfly-click burst (registering high CPS and immediate block/hit edges).
   */
  triggerDragClickBurst(button: 'left' | 'right', clicks = 4) {
    const n = Math.max(1, Math.min(12, Math.floor(clicks)));
    if (button === 'left') {
      this.recordLmbClick(n);
    } else {
      this.recordRmbClick(n);
    }
  }

  getCps(): { lmb: number; rmb: number } {
    const cutoff = performance.now() - 1000;
    this.lmbTimestamps = this.lmbTimestamps.filter((t) => t >= cutoff);
    this.rmbTimestamps = this.rmbTimestamps.filter((t) => t >= cutoff);
    return { lmb: this.lmbTimestamps.length, rmb: this.rmbTimestamps.length };
  }

  consumeFrameEdges() {
    this.justPressed.clear();
    this.mouseLeftJustPressed = false;
    this.mouseRightJustPressed = false;
    this.leftClickCount = 0;
    this.rightClickCount = 0;
    this.mobileAttackJustPressed = false;
    this.mobilePlaceJustPressed = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.scrollSlotDelta = 0;
    this.selectedHotbarSlot = null;
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.pointerLockGraceUntil = performance.now() + 80;
    this.isDraggingLook = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!this.keysHeld.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keysHeld.add(e.code);

    if (this.isPlayingCb() && !this.isOverlayOpenCb()) {
      if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 9) {
          this.selectedHotbarSlot = num - 1;
        }
      }
      // 1.8.9 Butterfly / Drag-Click companion keybinds (R = RMB burst, F = LMB burst)
      if (e.code === 'KeyR' && !e.repeat) {
        this.recordRmbClick(2);
      } else if (e.code === 'KeyF' && !e.repeat) {
        this.recordLmbClick(2);
      }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) {
        e.preventDefault();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = () => {
    this.clearAll();
  };

  private onVisibility = () => {
    if (document.hidden) this.clearAll();
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.isPlayingCb() || this.isOverlayOpenCb()) return;
    if (e.button === 2) {
      e.preventDefault();
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (!this.pointerLocked) {
      this.requestPointerLock();
      // Only enable fallback drag-look on touch devices or if pointerLock API is unavailable
      if (isTouchDevice() || !this.canvas?.requestPointerLock) {
        this.isDraggingLook = true;
      }
    }
    const now = performance.now();
    if (e.button === 0) {
      this.mouseLeftHeld = true;
      this.mouseLeftJustPressed = true;
      // Authentic 1.8.9 zero-debounce butterfly/drag switch bounce when clicking rapidly (< 115ms between physical clicks)
      const delta = now - this.lastLmbDownTime;
      this.lastLmbDownTime = now;
      this.recordLmbClick(delta > 8 && delta < 115 ? 2 : 1);
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
      this.mouseRightJustPressed = true;
      const delta = now - this.lastRmbDownTime;
      this.lastRmbDownTime = now;
      this.recordRmbClick(delta > 8 && delta < 115 ? 2 : 1);
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    this.isDraggingLook = false;
    if (e.button === 0) this.mouseLeftHeld = false;
    if (e.button === 2) this.mouseRightHeld = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isPlayingCb() || this.isOverlayOpenCb()) return;
    if (performance.now() < this.pointerLockGraceUntil) {
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }
    if (this.pointerLocked) {
      // Ignore browser pointer-lock warp spikes (> 180px in a single event)
      if (Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) {
        return;
      }
      this.lookDeltaX += Math.max(-90, Math.min(90, e.movementX));
      this.lookDeltaY += Math.max(-90, Math.min(90, e.movementY));
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.abs(dx) < 120 && Math.abs(dy) < 120) {
        this.lookDeltaX += dx;
        this.lookDeltaY += dy;
      }
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.isPlayingCb() || this.isOverlayOpenCb()) return;
    if (Math.abs(e.deltaY) > 0) {
      this.scrollSlotDelta += e.deltaY > 0 ? 1 : -1;
    }
  };
}
