import type { BenchmarkMeasurement, BenchmarkReport } from '@chess-trainer/core';
import type { BenchmarkView, DeviceInfo } from './BenchmarkPresenter';
import { formatMilliseconds, formatSeconds, formatThousands } from './formatting';
import type { Verdict } from './verdict';

type Fact = readonly [label: string, value: string];

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Falta el elemento #${id} en index.html`);
  return found;
}

/** Vista pasiva sobre el DOM de index.html: no decide nada, solo pinta lo que le pide el presenter. */
export class DomBenchmarkView implements BenchmarkView {
  private readonly startButton = element('start', HTMLButtonElement);
  private readonly status = element('status', HTMLParagraphElement);
  private readonly device = element('device', HTMLElement);
  private readonly resultsCard = element('results-card', HTMLElement);
  private readonly results = element('results', HTMLTableSectionElement);
  private readonly summaryCard = element('summary-card', HTMLElement);
  private readonly summary = element('summary', HTMLElement);
  private readonly badge = element('verdict-badge', HTMLParagraphElement);
  private readonly verdictTitle = element('verdict-title', HTMLHeadingElement);
  private readonly verdictDetail = element('verdict-detail', HTMLParagraphElement);
  private readonly copyButton = element('copy', HTMLButtonElement);
  private readonly exportBox = element('export', HTMLTextAreaElement);

  constructor() {
    this.copyButton.addEventListener('click', () => void this.copyExport());
  }

  onStart(handler: () => void): void {
    this.startButton.addEventListener('click', handler);
  }

  showDevice(device: DeviceInfo): void {
    renderFacts(this.device, [
      ['Núcleos lógicos', device.logicalCores?.toString() ?? 'desconocido'],
      ['Memoria', device.memoryGb === undefined ? 'desconocida' : `${device.memoryGb} GB o más`],
      ['Aislamiento (multihilo)', device.crossOriginIsolated ? 'disponible' : 'no disponible'],
      ['Navegador', device.userAgent],
    ]);
  }

  showLoading(): void {
    this.startButton.disabled = true;
    this.results.replaceChildren();
    this.resultsCard.hidden = true;
    this.summaryCard.hidden = true;
    this.exportBox.hidden = true;
    this.setStatus('Cargando el motor…');
  }

  showEngineReady(engineName: string, loadMs: number): void {
    this.setStatus(`${engineName} cargado en ${formatMilliseconds(loadMs)}. Analizando…`);
  }

  showMeasurement(measurement: BenchmarkMeasurement, index: number, total: number): void {
    this.resultsCard.hidden = false;
    this.results.append(measurementRow(measurement));
    this.setStatus(index + 1 < total ? `Analizando posición ${index + 2} de ${total}…` : 'Calculando el resumen…');
  }

  showReport(report: BenchmarkReport, verdict: Verdict, exportText: string): void {
    this.badge.textContent = { good: 'Bien', fair: 'Aceptable', poor: 'Lento' }[verdict.level];
    this.badge.dataset.level = verdict.level;
    this.verdictTitle.textContent = verdict.title;
    this.verdictDetail.textContent = verdict.detail;
    renderFacts(this.summary, [
      ['Motor', report.engineName],
      ['Velocidad media', `${formatThousands(report.averageNodesPerSecond)} nodos/s`],
      ['Analizar una partida', formatSeconds(report.estimate.secondsPerGameScan)],
      ['Verificar un candidato', formatSeconds(report.estimate.secondsPerCandidate)],
    ]);
    this.exportBox.value = exportText;
    this.summaryCard.hidden = false;
    this.finish('Prueba terminada.');
  }

  showError(message: string): void {
    this.status.dataset.tone = 'error';
    this.finish(`No se pudo completar la prueba: ${message}`);
  }

  private finish(message: string): void {
    this.startButton.disabled = false;
    this.startButton.textContent = 'Repetir prueba';
    this.status.textContent = message;
  }

  private setStatus(message: string): void {
    delete this.status.dataset.tone;
    this.status.textContent = message;
  }

  /** Por la red local (HTTP) no hay portapapeles: se muestra el texto seleccionado para copiarlo a mano. */
  private async copyExport(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.exportBox.value);
      this.copyButton.textContent = 'Copiado';
    } catch {
      this.exportBox.hidden = false;
      this.exportBox.select();
      this.copyButton.textContent = 'Copia el texto seleccionado';
    }
  }
}

function renderFacts(list: HTMLElement, facts: readonly Fact[]): void {
  list.replaceChildren(
    ...facts.flatMap(([label, value]) => [textElement('dt', label), textElement('dd', value)]),
  );
}

function measurementRow(measurement: BenchmarkMeasurement): HTMLTableRowElement {
  const row = document.createElement('tr');
  row.append(
    textElement('th', measurement.position.name),
    textElement('td', String(measurement.depth), 'numeric'),
    textElement('td', formatThousands(measurement.nodesPerSecond), 'numeric'),
    textElement('td', formatMilliseconds(measurement.elapsedMs), 'numeric'),
  );
  return row;
}

function textElement(tag: string, text: string, className?: string): HTMLElement {
  const created = document.createElement(tag);
  created.textContent = text;
  if (className !== undefined) created.className = className;
  return created;
}
