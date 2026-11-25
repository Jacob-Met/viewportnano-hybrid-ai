export type SceneId = 'torii' | 'reactor' | 'alpine' | 'lab';
export type RoutingMode = 'prefer_on_device' | 'only_on_device' | 'only_in_cloud';
export interface SceneParams { exposure: number; roughness: number; metalness: number; wetness: number; lightWarmth: number; fog: number; bloom: number; }
export type ParamKey = keyof SceneParams;
export type MaterialId = `lab.v1/specimen/${1 | 2 | 3 | 4 | 5}`;
export type MaterialKey = 'roughness' | 'metalness';
export interface MaterialOverride { id: MaterialId; roughness?: number; metalness?: number; }
export interface MaterialEdit { id: MaterialId; roughness?: number | null; metalness?: number | null; }
export interface EditSelection { id: MaterialId | null; side: 'before' | 'after'; }
export interface StructurePart { shape: 'box' | 'cylinder' | 'sphere' | 'torus'; position: [number,number,number]; rotation: [number,number,number]; scale: [number,number,number]; color: [number,number,number]; roughness?: number; metalness?: number; }
export interface SceneState { scene: SceneId; params: SceneParams; shader: string | null; structures?: StructurePart[]; materialOverrides?: MaterialOverride[]; }
export interface ScenePatch { scene?: SceneId; params?: Partial<SceneParams>; shader?: string; structures?: StructurePart[]; materials?: MaterialEdit[]; summary: string; }
export interface ShaderResult { ok: boolean; log: string; line?: number; }
export interface EngineMetrics {
 fps: number; frameMs: number; p95FrameMs: number; cpuMs: number; drawCalls: number; triangles: number; renderer: string; width: number; height: number; quality: string;
 /** Viewport submissions in the current graphics context; export passes are excluded. */
 submittedFrames?: number;
 activity?: 'active' | 'idle' | 'paused';
}
export interface Engine {
 setPaused?(paused: boolean): void;
 /** QA throughput override. Explicit suspension still takes precedence. */
 setContinuousRendering?(enabled: boolean): void;
 setState(state: SceneState): void;
 setComparison(before: SceneState | null, split: number): void;
 orbit(dx: number, dy: number): void;
 zoom(delta: number): void;
 select(x: number, y: number): string | null;
 getSelectedMaterial?(): MaterialId | null;
 clearSelection?(): void;
 setWireframe(enabled: boolean): void;
 setAutoRotate(enabled: boolean): void;
 compileShader(source: string): ShaderResult;
 getShader(): string;
 getMetrics(): EngineMetrics;
 exportGLB(): Blob;
 exportHTML(): Promise<Blob> | Blob;
 exportPNG(): Promise<Blob>;
 dispose(): void;
}
export interface AITelemetry { backend: 'local' | 'browser' | 'firebase-device' | 'firebase-cloud'; label: string; latencyMs: number; inputTokens: number | null; outputTokens: number | null; costUSD: number | null; offline: boolean; speculative: boolean; }
export interface AIResult { patch: ScenePatch; telemetry: AITelemetry; }
export interface AICapabilities { browser: boolean; firebase: boolean; label: string; detail: string; }
export interface AIRouter {
 setMode?(mode: RoutingMode): void;
 capabilities(): Promise<AICapabilities>;
 run(prompt: string, state: SceneState, mode: RoutingMode, onPreview?: (result: AIResult) => void, selection?: EditSelection): Promise<AIResult>;
 setOffline(offline: boolean): void;
 cancel(): void;
 persistRevision(state: SceneState, prompt: string, telemetry: AITelemetry): Promise<void>;
 dispose(): void;
}
export interface UIActions {
 scene(id: SceneId): void; param(key: ParamKey, value: number, gesture?: number): void;
 material?(id: MaterialId, key: MaterialKey, value: number, gesture?: number): void;
 clearSelection?(): void;
 prompt(text: string): void; mode(value: RoutingMode): void;
 offline(value: boolean): void; compare(enabled: boolean): void; split(value: number): void;
 undo(): void; redo(): void; wireframe(enabled: boolean): void; autoRotate(enabled: boolean): void;
 orbit(dx: number, dy: number): void; zoom(delta: number): void; select(x: number, y: number): void;
 shader(source: string): ShaderResult; export(format: 'glb' | 'html' | 'png'): void;
}
export interface UIView {
 canvas: HTMLCanvasElement;
 setRouting?(mode: RoutingMode, offline: boolean): void;
 setMaterialTarget?(id: MaterialId | null): void;
 updateState(state: SceneState, revision: number): void;
 updateTelemetry(metrics: EngineMetrics, ai: AITelemetry | null): void;
 setCapabilities(value: AICapabilities): void;
 setStatus(message: string, busy?: boolean): void;
 setShader(source: string): void;
 setSelection(name: string | null): void;
 dispose(): void;
}
export const DEFAULT_PARAMS: SceneParams = {exposure: 1.12, roughness: 0.48, metalness: 0.32, wetness: 0.72, lightWarmth: 0.64, fog: 0.24, bloom: 0.35};
export const SCENES: ReadonlyArray<{id: SceneId; name: string; subtitle: string; code: string}> = [
 {id:'torii', name:'After the rain', subtitle:'Rain-slicked torii shrine', code:'01'},
 {id:'reactor', name:'Orbital assembly', subtitle:'Mech-bay power core', code:'02'},
 {id:'alpine', name:'Above the clouds', subtitle:'Volcanic touge overlook', code:'03'},
 {id:'lab', name:'Material studies', subtitle:'Procedural PBR / GLSL lab', code:'04'},
];
