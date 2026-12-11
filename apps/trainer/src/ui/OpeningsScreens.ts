export type OpeningsScreen = 'list' | 'detail' | 'lines' | 'drill';

/** Las pantallas de aperturas: la lista, la ficha de una apertura, las líneas de un repertorio y la práctica. Se ve solo una. */
export class OpeningsScreens {
  constructor(private readonly screens: Readonly<Record<OpeningsScreen, HTMLElement>>) {}

  show(screen: OpeningsScreen): void {
    for (const [name, element] of Object.entries(this.screens)) element.hidden = name !== screen;
    window.scrollTo({ top: 0 });
  }
}
