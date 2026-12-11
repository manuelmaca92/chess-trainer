/** "1 línea" o "3 líneas": la cantidad con el nombre en singular o en plural. */
export function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}
