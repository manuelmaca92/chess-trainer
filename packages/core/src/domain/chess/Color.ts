export type Color = 'white' | 'black';

export function oppositeColor(color: Color): Color {
  return color === 'white' ? 'black' : 'white';
}
