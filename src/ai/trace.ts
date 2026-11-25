import type { AITelemetry } from '../contracts';

type Phase = 'selection' | 'classification' | 'readiness' | 'selected-patch' | 'local-compile' |
  'preview-compile' | 'fallback-compile' | 'adapter-request' | 'response-validation' |
  'repair-request' | 'repair-validation' | 'holds';
type Outcome = 'completed' | 'failed' | 'cancelled';
type Readiness = 'skipped' | 'absent' | 'cached-unavailable' | 'joined' | 'started';

interface TracePhase {
  readonly name: Phase;
  readonly startMs: number;
  readonly endMs: number;
  readonly outcome: Outcome;
}

export interface AIRunTrace {
  readonly runId: number;
  readonly elapsedMs: number;
  readonly outcome: Outcome;
  readonly backend: AITelemetry['backend'] | null;
  // Router-level readiness check. SDK-internal work belongs to the adapter request.
  readonly readiness: Readiness;
  // Null means no availability result was observed by this run.
  readonly resident: boolean | null;
  // Offsets share the router's monotonic start. Adapter time includes setup and transport.
  readonly phases: readonly TracePhase[];
}

export type TraceObserver = (trace: AIRunTrace) => void | Promise<void>;

// Instantiated only for an opted-in run. No scene, prompt, errors or response text are retained.
export class RunTrace {
  start = performance.now();
  readiness: Readiness = 'skipped';
  resident: boolean | null = null;
  signal?: AbortSignal;
  private readonly phases: TracePhase[] = [];
  private active?: { name: Phase; startMs: number };

  constructor(private readonly runId: number, private readonly observer: TraceObserver) {}

  begin(name: Phase) {
    if (this.phases.length < 16) this.active = {name, startMs: performance.now() - this.start};
  }

  end(outcome: Outcome = 'completed') {
    if (!this.active) return;
    this.phases.push(Object.freeze({...this.active, endMs: performance.now() - this.start, outcome}));
    this.active = undefined;
  }

  finish(telemetry?: AITelemetry, error?: unknown) {
    const cancelled = this.signal?.aborted && this.signal.reason === error;
    const outcome = telemetry ? 'completed' : cancelled ? 'cancelled' : 'failed';
    this.end(outcome);
    const record: AIRunTrace = Object.freeze({
      runId: this.runId, elapsedMs: telemetry?.latencyMs ?? performance.now() - this.start,
      outcome, backend: telemetry?.backend ?? null, readiness: this.readiness,
      resident: this.resident, phases: Object.freeze(this.phases)
    });
    // A diagnostic consumer may throw, or may reject asynchronously.
    try {
      const pending = this.observer(record);
      if (pending) void Promise.resolve(pending).catch(() => {});
    } catch { /* Observation cannot invalidate an edit. */ }
  }
}
