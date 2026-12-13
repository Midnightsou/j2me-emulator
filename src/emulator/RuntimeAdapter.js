import { createJ2MEInstance } from './j2me_runtime.js';

export class RuntimeAdapter {
  constructor() {
    this.state = 'idle';
    this.listeners = new Set();
    this.vm = null;
    this.canvas = null;
    this.loadGeneration = 0;
  }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  emit(event) { for (const listener of this.listeners) listener(event); }
  attachCanvas(canvasElement) { this.canvas = canvasElement; }
  async loadGame({ game, jarBuffer, initialRmsFiles = [] }) {
    const generation = ++this.loadGeneration;
    if (!jarBuffer) {
      this.state = 'error';
      this.emit({ type: 'error', message: 'No local .JAR binary found. Import the .JAR file in My Games first.' });
      return;
    }
    if (!this.canvas) {
      this.state = 'error';
      this.emit({ type: 'error', message: 'Display canvas not mounted before runtime boot.' });
      return;
    }
    this.state = 'loading';
    this.emit({ type: 'status', state: this.state, game });
    try {
      const vm = await createJ2MEInstance({
        canvas: this.canvas,
        width: game.nativeWidth || 240,
        height: game.nativeHeight || 320,
        jarData: new Uint8Array(jarBuffer),
        mainClass: game.mainClass || undefined,
        initialRmsFiles,
        onResize: (width, height) => this.emit({ type: 'resize', width, height }),
        onRmsWrite: (storeName, recordId, bytes) => {
          this.emit({ type: 'rms-write', gameId: game.id, storeName, recordId, bytes });
        },
      });
      if (generation !== this.loadGeneration) {
        vm.destroy?.();
        return;
      }
      this.vm = vm;
      this.state = 'running';
      this.emit({ type: 'status', state: this.state, hasBinary: true, engine: this.vm.mode, game });
      this.vm.start();
    } catch (err) {
      if (generation !== this.loadGeneration) return;
      this.state = 'error';
      this.emit({
        type: 'error',
        message: err?.message || 'Failed to boot phoneME. Verify phoneme_core.js and phoneme_core.wasm exist in public/emulator/.',
      });
    }
  }
  sendKeyDown(keyCode, controlName) {
    if (this.state === 'running' && this.vm?.keyPressed) this.vm.keyPressed(keyCode);
    this.emit({ type: 'input', phase: 'down', keyCode, controlName });
  }
  sendKeyUp(keyCode, controlName) {
    if (this.state === 'running' && this.vm?.keyReleased) this.vm.keyReleased(keyCode);
    this.emit({ type: 'input', phase: 'up', keyCode, controlName });
  }
  togglePause() {
    if (!this.vm) return;
    if (this.state === 'running') { this.vm.pause?.(); this.state = 'paused'; }
    else if (this.state === 'paused') { this.vm.resume?.(); this.state = 'running'; }
    this.emit({ type: 'status', state: this.state });
  }
  destroy() {
    this.loadGeneration += 1;
    this.vm?.destroy?.();
    this.vm = null;
    this.state = 'idle';
    this.listeners.clear();
  }
}
