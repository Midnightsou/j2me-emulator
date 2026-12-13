export class InputManager {
  constructor(profile, onKeyEvent) {
    this.profile = profile;
    this.onKeyEvent = onKeyEvent;
    this.activeButtons = new Set();
  }
  setProfile(profile) { this.profile = profile; }
  resolveKeyCode(controlName) {
    const binding = this.profile?.bindings?.[controlName] ?? this.profile?.[controlName];
    if (typeof binding === 'number') return binding;
    if (binding && typeof binding.keyCode === 'number') return binding.keyCode;
    return null;
  }
  press(controlName) {
    if (this.activeButtons.has(controlName)) return;
    const keyCode = this.resolveKeyCode(controlName);
    if (keyCode === null) return;
    this.activeButtons.add(controlName);
    this.onKeyEvent?.('down', controlName, keyCode);
  }
  release(controlName) {
    if (!this.activeButtons.has(controlName)) return;
    this.activeButtons.delete(controlName);
    const keyCode = this.resolveKeyCode(controlName);
    if (keyCode !== null) this.onKeyEvent?.('up', controlName, keyCode);
  }
  releaseAll() {
    for (const controlName of Array.from(this.activeButtons)) this.release(controlName);
  }
}
