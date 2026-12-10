export type OpeningsScreen = 'list' | 'detail' | 'drill';

/** Las pantallas de la sección de aperturas: la lista, la ficha de una apertura y la práctica. Se ve solo una. */
export class OpeningsScreens {
  constructor(private readonly screens: Readonly<Record<OpeningsScreen, HTMLElement>>) {}

  show(screen: OpeningsScreen): void {
    for (const [name, element] of Object.entries(this.screens)) element.hidden = name !== screen;
    window.scrollTo({ top: 0 });
  }
}
