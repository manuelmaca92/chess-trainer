/**
 * Resultado explícito de una operación que puede fallar por una razón esperada del negocio.
 * Se usa en lugar de excepciones cuando el "fallo" es un desenlace normal (por ejemplo, descartar un puzzle).
 */
export type Result<TValue, TError> =
  | { readonly ok: true; readonly value: TValue }
  | { readonly ok: false; readonly error: TError };

export function success<TValue>(value: TValue): Result<TValue, never> {
  return { ok: true, value };
}

export function failure<TError>(error: TError): Result<never, TError> {
  return { ok: false, error };
}
