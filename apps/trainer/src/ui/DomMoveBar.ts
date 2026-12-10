import type { HistoryStep, MoveNavigation } from '../board/PositionHistory';
import { element } from './dom';

const STEPS: readonly HistoryStep[] = ['first', 'previous', 'next', 'last'];

/** Las flechas del teclado que mueven la barra, como en Lichess. */
const KEY_STEPS: Readonly<Record<string, HistoryStep>> = { ArrowLeft: 'previous', ArrowRight: 'next', Home: 'first', End: 'last' };

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

/** La barra bajo el tablero para recorrer las jugadas: cuatro flechas y la jugada que se está viendo. */
export class DomMoveBar {
  private readonly bar: HTMLElement;
  private readonly label: HTMLElement;
  private readonly buttons: ReadonlyMap<HistoryStep, HTMLButtonElement>;

  constructor(barId: string) {
    this.bar = element(barId, HTMLElement);
    this.label = element(`${barId}-label`, HTMLElement);
    this.buttons = new Map(STEPS.map((step) => [step, this.buttonFor(step)]));
  }

  onNavigate(handler: (step: HistoryStep) => void): void {
    for (const [step, button] of this.buttons) {
      button.addEventListener('click', () => {
        handler(step);
      });
    }
    document.addEventListener('keydown', (event) => {
      const step = KEY_STEPS[event.key];
      if (step === undefined || !this.acceptsKeys(event)) return;
      event.preventDefault();
      handler(step);
    });
  }

  show(navigation: MoveNavigation | undefined): void {
    this.bar.hidden = navigation === undefined;
    if (navigation === undefined) return;
    this.label.textContent = navigation.move ?? 'Posición inicial';
    for (const [step, button] of this.buttons) {
      button.disabled = step === 'first' || step === 'previous' ? !navigation.canGoBack : !navigation.canGoForward;
    }
  }

  /** Solo con la barra a la vista (su pestaña abierta) y sin estar escribiendo en un campo. */
  private acceptsKeys(event: KeyboardEvent): boolean {
    if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return false;
    return !this.bar.hidden && this.bar.offsetParent !== null;
  }

  private buttonFor(step: HistoryStep): HTMLButtonElement {
    const button = this.bar.querySelector<HTMLButtonElement>(`[data-step="${step}"]`);
    if (button === null) throw new Error(`Falta la flecha "${step}" en la barra de jugadas`);
    return button;
  }
}
