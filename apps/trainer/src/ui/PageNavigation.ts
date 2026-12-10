export interface Page {
  readonly tab: HTMLAnchorElement;
  readonly page: HTMLElement;
}

/**
 * Pestañas con el ancla de la URL (#puzzles, #aperturas): al recargar se vuelve a la misma
 * sección y el botón Atrás del celular navega entre ellas.
 */
export class PageNavigation {
  constructor(
    private readonly pages: Readonly<Record<string, Page>>,
    private readonly fallback: string,
  ) {}

  start(): void {
    window.addEventListener('hashchange', () => {
      this.show();
    });
    this.show();
  }

  private show(): void {
    const requested = window.location.hash.slice(1);
    const current = requested in this.pages ? requested : this.fallback;
    for (const [name, { tab, page }] of Object.entries(this.pages)) {
      page.hidden = name !== current;
      if (name === current) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
  }
}
