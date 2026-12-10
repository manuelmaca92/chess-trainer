export type OpeningsScreen = 'list' | 'drill';

/** Las dos pantallas de la sección de aperturas: se ve una u otra, nunca ambas. */
export class OpeningsScreens {
  constructor(private readonly screens: Readonly<Record<OpeningsScreen, HTMLElement>>) {}

  show(screen: OpeningsScreen): void {
    for (const [name, element] of Object.entries(this.screens)) element.hidden = name !== screen;
    window.scrollTo({ top: 0 });
  }
}
