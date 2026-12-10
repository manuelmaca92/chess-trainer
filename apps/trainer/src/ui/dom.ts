/** Busca un elemento de index.html y comprueba su tipo: si falta, falla al arrancar y no a mitad de uso. */
export function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Falta el elemento #${id} en index.html`);
  return found;
}

export function textElement(tag: string, text: string, className?: string): HTMLElement {
  const created = document.createElement(tag);
  created.textContent = text;
  if (className !== undefined) created.className = className;
  return created;
}
