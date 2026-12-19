import type { CdpConnection, MiniApp, Plugin, PluginContext } from "@wmpfdebugger/plugin-api";
/** Forward-compatible plugin hooks for WMPFDebugger hosts with lazy attach support. */
export interface LazyPluginContext extends PluginContext {
    ensureAttached?(): Promise<{
        readonly pid: number;
        readonly version: number;
    }>;
}
export interface LazyPlugin extends Plugin {
    readonly lazyAttach?: boolean;
}
export type TargetInfo = {
    targetId: string;
    type: string;
    title: string;
    url: string;
    /** AppId parsed from the target URL (servicewechat.com/<appId>/...), when available. */
    appId?: string;
    /** True when the target belongs to a different miniapp than the selected one. */
    foreign?: boolean;
};
export type ScriptInfo = {
    scriptId: string;
    url: string;
    sourceMapURL?: string;
    sessionId?: string;
};
export type RequestInfo = {
    requestId: string;
    url: string;
    method: string;
    resourceType?: string;
    status?: number;
    mimeType?: string;
    initiator?: unknown;
    sessionId?: string;
};
export type ScopeInfo = {
    type?: string;
    name?: string;
    object?: {
        objectId?: string;
    };
};
export type PausedFrame = {
    callFrameId?: string;
    functionName: string;
    location: {
        scriptId?: string;
        lineNumber?: number;
        columnNumber?: number;
    };
    url?: string;
    scopeChain: ScopeInfo[];
    this?: unknown;
};
export type PausedState = {
    isPaused: boolean;
    reason?: string;
    callFrames: PausedFrame[];
    hitBreakpoints: string[];
    data?: unknown;
};
export type BreakpointInfo = {
    breakpointId: string;
    url: string;
    lineNumber: number;
    columnNumber: number;
    condition?: string;
    locations: unknown[];
};
export type WebSocketFrame = {
    direction: "sent" | "received";
    time: number;
    opcode: number;
    mask?: boolean;
    payloadData: string;
};
export type WebSocketConnection = {
    wsid: string;
    url: string;
    closed: boolean;
    handshakeStatus?: number;
    handshakeStatusText?: string;
    handshakeRequestHeaders?: Record<string, string>;
    handshakeResponseHeaders?: Record<string, string>;
    frames: WebSocketFrame[];
    frameErrors: string[];
};
export type AppRecord = {
    miniapp: MiniApp;
    cdp: CdpConnection;
    targets: Map<string, TargetInfo>;
    targetSessions: Map<string, string>;
    selectedTargetId?: string;
    selectedSessionId?: string;
    scripts: Map<string, ScriptInfo>;
    requests: Map<string, RequestInfo>;
    networkEnabled: Set<string>;
    debuggerEnabled: Set<string>;
    runtimeEnabled: Set<string>;
    paused: PausedState;
    pauseWaiters: Array<(paused: boolean) => void>;
    breakpoints: Map<string, BreakpointInfo>;
    xhrBreakpoints: Set<string>;
    eventListenerBreakpoints: Set<string>;
    websockets: Map<string, WebSocketConnection>;
    runtimeConsole: unknown[];
    runtimeExceptions: unknown[];
    executionContexts: Map<number, unknown>;
    /** Cached execution context id that hosts the miniapp logic layer (has getApp()). */
    logicContextId?: number;
    profilerActive: boolean;
    coverageActive: boolean;
};
export type ToolResult = {
    content: Array<{
        type: "text";
        text: string;
    }>;
    isError?: boolean;
};
