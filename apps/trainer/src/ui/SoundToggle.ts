import type { SoundPreference } from '../sound/SoundPorts';

/** Botón de la barra superior que activa o silencia el sonido de las jugadas. */
export class SoundToggle {
  constructor(
    private readonly button: HTMLButtonElement,
    private readonly preference: SoundPreference,
  ) {}

  start(): void {
    this.show();
    this.button.addEventListener('click', () => {
      this.preference.setEnabled(!this.preference.enabled);
      this.show();
    });
  }

  private show(): void {
    const enabled = this.preference.enabled;
    const label = enabled ? 'Silenciar las jugadas' : 'Activar el sonido de las jugadas';
    this.button.dataset.sound = enabled ? 'on' : 'off';
    this.button.setAttribute('aria-pressed', String(enabled));
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
  }
}
