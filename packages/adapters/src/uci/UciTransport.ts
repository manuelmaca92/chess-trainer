export type LineListener = (line: string) => void;
export type CloseListener = (error?: Error) => void;
export type Unsubscribe = () => void;

/**
 * Canal de texto con un motor UCI. Hay una implementación por plataforma
 * (proceso hijo en Node, Web Worker en el navegador); el resto del código no las distingue.
 */
export interface UciTransport {
  send(command: string): void;
  onLine(listener: LineListener): Unsubscribe;
  onClose(listener: CloseListener): Unsubscribe;
  close(): Promise<void>;
}
