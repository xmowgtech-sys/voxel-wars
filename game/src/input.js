// Desktop keyboard + pointer-lock mouse input handler for VoxelWars

export class Input {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.keys = new Set();
    this.dx = 0;
    this.dy = 0;
    this.leftDown = false;
    this.rightDown = false;
    this.leftJust = false;
    this.rightJust = false;
    this.locked = false;

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      this.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5)) - 1;
        if (n >= 0 && n < 6) this.cb.onSlot?.(n);
      }
      if (e.code === 'KeyB') this.cb.onToggleShop?.();
      if (e.code === 'KeyR') this.cb.onRestart?.();
      if (e.code === 'Escape') this.cb.onEscape?.();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.leftDown = false;
      this.rightDown = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.cb.isOverlayOpen?.()) return;
      this.cb.onUserGesture?.();
      if (!this.locked && this.canvas.requestPointerLock) {
        try { this.canvas.requestPointerLock(); } catch {}
      }
      if (e.button === 0) {
        this.leftDown = true;
        this.leftJust = true;
      } else if (e.button === 2) {
        this.rightDown = true;
        this.rightJust = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.leftDown = false;
      if (e.button === 2) this.rightDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (this.cb.isOverlayOpen?.()) return;
      if (Math.abs(e.deltaY) > 4) {
        this.cb.onSlotDelta?.(e.deltaY > 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  lock() {
    if (this.canvas.requestPointerLock) {
      try { this.canvas.requestPointerLock(); } catch {}
    }
  }

  unlock() {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch {}
    }
  }

  consumeLook() {
    const out = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return out;
  }

  consumeClicks() {
    const out = { left: this.leftJust, right: this.rightJust };
    this.leftJust = false;
    this.rightJust = false;
    return out;
  }

  isDown(code) {
    return this.keys.has(code);
  }
}
