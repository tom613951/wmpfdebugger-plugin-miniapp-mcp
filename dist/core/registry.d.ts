import type { CdpEvent, MiniApp } from "@wmpfdebugger/plugin-api";
import type { AppRecord, BreakpointInfo, LazyPluginContext, ScriptInfo, TargetInfo } from "./types.js";
export declare class MiniappRegistry {
    readonly context: LazyPluginContext;
    readonly apps: Map<string, AppRecord>;
    private readonly pendingApps;
    private stopped;
    constructor(context: LazyPluginContext);
    start(): Promise<void>;
    stop(): Promise<void>;
    addMiniApp(miniapp: MiniApp): Promise<void>;
    private connectMiniApp;
    refreshApps(): Promise<void>;
    allApps(): Promise<AppRecord[]>;
    app(appId?: string): Promise<AppRecord>;
    onEvent(app: AppRecord, event: CdpEvent): void;
    loadTargets(app: AppRecord): Promise<TargetInfo[]>;
    /** AppId carried by a target URL, e.g. servicewechat.com/wx123/... */
    targetAppId(target: TargetInfo): string | undefined;
    /** A target that provably belongs to a different miniapp than this session. */
    private isForeignTarget;
    attachTarget(app: AppRecord, targetId: string): Promise<string | undefined>;
    selectTarget(app: AppRecord, targetId: string, sessionId: string | undefined): void;
    ensureSelectedTarget(app: AppRecord): Promise<void>;
    sessionOf(app: AppRecord, sessionId?: string): string | undefined;
    ensureNetwork(app: AppRecord): Promise<void>;
    ensureDebugger(app: AppRecord): Promise<void>;
    ensureRuntime(app: AppRecord): Promise<void>;
    listMiniapps(): Promise<string>;
    listTargets(appId?: string, includeForeign?: boolean): Promise<string>;
    switchTarget(targetId: string, appId?: string): Promise<string>;
    evaluateScript(expression: string, appId?: string, awaitPromise?: boolean, returnByValue?: boolean, contextId?: number, frameIndex?: number): Promise<string>;
    /** Execution context that hosts the miniapp logic layer, cached per target. */
    logicContextId(app: AppRecord): Promise<number | undefined>;
    listNetworkRequests(appId?: string, waitMs?: number, pageSize?: number, pageIdx?: number, urlFilter?: string, resourceTypes?: string[], reqid?: string, clearExisting?: boolean): Promise<string>;
    getResponseBody(requestId: string, appId?: string): Promise<string>;
    getRequestPostData(requestId: string, appId?: string): Promise<string>;
    getRequestInitiator(requestId: string, appId?: string): Promise<string>;
    listScripts(appId?: string, urlFilter?: string): Promise<string>;
    findScript(app: AppRecord, scriptId?: string, url?: string): ScriptInfo | undefined;
    getScriptSource(appId?: string, scriptId?: string, url?: string, startLine?: number, endLine?: number, offset?: number, length?: number): Promise<string>;
    searchScripts(app: AppRecord, query: string, caseSensitive?: boolean, isRegex?: boolean, urlFilter?: string): Promise<Array<{
        scriptId: string;
        url: string;
        lineNumber: number;
        lineContent: string;
    }>>;
    saveScriptSource(filePath: string, appId?: string, scriptId?: string, url?: string): Promise<string>;
    searchInSources(appId?: string, query?: string, caseSensitive?: boolean, isRegex?: boolean, maxResults?: number, maxLineLength?: number, excludeMinified?: boolean, urlFilter?: string): Promise<string>;
    setXhrBreakpoint(appId: string | undefined, url: string): Promise<string>;
    removeXhrBreakpoint(app: AppRecord, url: string): Promise<void>;
    setEventListenerBreakpoint(appId: string | undefined, eventName: string, targetName?: string): Promise<string>;
    removeEventListenerBreakpoint(appId: string | undefined, eventName: string, targetName?: string): Promise<string>;
    resumeExecution(appId?: string): Promise<string>;
    getScopeVariables(app: AppRecord, objectId: string): Promise<Array<{
        name: string;
        type?: string;
        value?: unknown;
        description?: string;
    }>>;
    getPausedInfo(appId?: string, includeScopes?: boolean, maxScopeDepth?: number, frameIndex?: number): Promise<string>;
    setCodeBreakpoint(app: AppRecord, url: string, lineNumber: number, columnNumber?: number, condition?: string): Promise<BreakpointInfo>;
    setBreakpointOnText(appId: string | undefined, text: string, caseSensitive?: boolean, condition?: string): Promise<string>;
    removeBreakpoints(appId?: string, breakpointId?: string, xhrUrl?: string, clearAll?: boolean): Promise<string>;
    listBreakpoints(appId?: string): Promise<string>;
    waitForPause(app: AppRecord, timeoutMs?: number): Promise<boolean>;
    step(appId: string | undefined, action: string): Promise<string>;
    getRuntimeEvents(appId?: string, eventType?: string, clear?: boolean, limit?: number): Promise<string>;
    startCpuProfile(appId?: string, samplingInterval?: number): Promise<string>;
    hotFunctions(profile: Record<string, unknown>, limit?: number): Array<Record<string, unknown>>;
    stopCpuProfile(appId?: string, limit?: number, includeProfile?: boolean): Promise<string>;
    preciseCoverage(appId?: string, action?: string, reset?: boolean, limit?: number): Promise<string>;
    getWebsocketMessages(appId?: string, wsid?: string, direction?: string, showContent?: boolean, pageSize?: number, pageIdx?: number): Promise<string>;
    sendCdpCommand(method: string, params?: Record<string, unknown>, appId?: string, sessionId?: string): Promise<string>;
}
