import {
  RunEngineBenchmark,
  type BenchmarkMeasurement,
  type BenchmarkPosition,
  type BenchmarkReport,
  type ChessEngine,
} from '@chess-trainer/core';
import { verdictFor, type Verdict } from './verdict';

export interface DeviceInfo {
  readonly userAgent: string;
  readonly logicalCores?: number;
  readonly memoryGb?: number;
  readonly crossOriginIsolated: boolean;
}

/** Passive View: la vista solo pinta; todas las decisiones las toma el presenter. */
export interface BenchmarkView {
  onStart(handler: () => void): void;
  showDevice(device: DeviceInfo): void;
  showLoading(): void;
  showEngineReady(engineName: string, loadMs: number): void;
  showMeasurement(measurement: BenchmarkMeasurement, index: number, total: number): void;
  showReport(report: BenchmarkReport, verdict: Verdict, exportText: string): void;
  showError(message: string): void;
}

export interface ScreenLock {
  release(): Promise<void>;
}

export interface BenchmarkDependencies {
  readonly view: BenchmarkView;
  readonly device: DeviceInfo;
  readonly positions: readonly BenchmarkPosition[];
  readonly createEngine: () => Promise<ChessEngine>;
  readonly keepScreenOn: () => Promise<ScreenLock>;
  readonly now: () => number;
}

/** Presenter de la página: coordina el caso de uso RunEngineBenchmark con la vista. */
export class BenchmarkPresenter {
  private running = false;

  constructor(private readonly dependencies: BenchmarkDependencies) {}

  start(): void {
    const { view, device } = this.dependencies;
    view.showDevice(device);
    view.onStart(() => void this.run());
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const { view, keepScreenOn } = this.dependencies;
    view.showLoading();
    const screenLock = await keepScreenOn();
    let engine: ChessEngine | undefined;
    try {
      engine = await this.loadEngine();
      await this.measure(engine);
    } catch (error) {
      view.showError(error instanceof Error ? error.message : String(error));
    } finally {
      await engine?.dispose();
      await screenLock.release();
      this.running = false;
    }
  }

  private async loadEngine(): Promise<ChessEngine> {
    const { createEngine, now, view } = this.dependencies;
    const startedAt = now();
    const engine = await createEngine();
    view.showEngineReady(engine.name, now() - startedAt);
    return engine;
  }

  private async measure(engine: ChessEngine): Promise<void> {
    const { view, device, positions } = this.dependencies;
    const benchmark = new RunEngineBenchmark(engine);
    const report = await benchmark.execute(positions, (measurement, index) => {
      view.showMeasurement(measurement, index, positions.length);
    });
    view.showReport(report, verdictFor(report.estimate), JSON.stringify({ device, ...report }, null, 2));
  }
}
