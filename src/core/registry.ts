import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
    CdpConnection,
    CdpEvent,
    MiniApp,
} from "@wmpfdebugger/plugin-api";

import type {
    AppRecord,
    BreakpointInfo,
    LazyPluginContext,
    PausedFrame,
    RequestInfo,
    ScopeInfo,
    ScriptInfo,
    TargetInfo,
    WebSocketConnection,
    WebSocketFrame,
} from "./types.js";
import { asRecord, delay, escapeRegExp, pretty } from "./utils.js";
export class MiniappRegistry {
    readonly context: LazyPluginContext;
    readonly apps = new Map<string, AppRecord>();
    private readonly pendingApps = new Map<string, Promise<void>>();
    private stopped = false;

    constructor(context: LazyPluginContext) {
        this.context = context;
    }

    async start(): Promise<void> {
        this.stopped = false;
        for (const miniapp of this.context.miniapps) {
            await this.addMiniApp(miniapp);
        }
    }

    async stop(): Promise<void> {
        this.stopped = true;
        for (const app of this.apps.values()) {
            try {
                app.cdp.close();
            } catch {
                // the miniapp may already be gone
            }
        }
        this.apps.clear();
    }

    async addMiniApp(miniapp: MiniApp): Promise<void> {
        if (this.stopped || this.apps.has(miniapp.id)) return;
        const existing = this.pendingApps.get(miniapp.id);
        if (existing !== undefined) {
            return existing;
        }

        const task = this.connectMiniApp(miniapp).finally(() => {
            if (this.pendingApps.get(miniapp.id) === task) {
                this.pendingApps.delete(miniapp.id);
            }
        });
        this.pendingApps.set(miniapp.id, task);
        return task;
    }

    private async connectMiniApp(miniapp: MiniApp): Promise<void> {
        const cdp = await miniapp.connect();
        if (this.stopped || miniapp.closed || this.apps.has(miniapp.id)) {
            try {
                cdp.close();
            } catch {
                // ignore close errors during race cleanup
            }
            return;
        }
        const app: AppRecord = {
            miniapp,
            cdp,
            targets: new Map(),
            targetSessions: new Map(),
            scripts: new Map(),
            requests: new Map(),
            networkEnabled: new Set(),
            debuggerEnabled: new Set(),
            runtimeEnabled: new Set(),
            paused: { isPaused: false, callFrames: [], hitBreakpoints: [] },
            pauseWaiters: [],
            breakpoints: new Map(),
            xhrBreakpoints: new Set(),
            eventListenerBreakpoints: new Set(),
            websockets: new Map(),
            runtimeConsole: [],
            runtimeExceptions: [],
            executionContexts: new Map(),
            profilerActive: false,
            coverageActive: false,
        };

        cdp.onEvent((event) => this.onEvent(app, event));
        const removeApp = () => {
            if (this.apps.get(miniapp.id) === app) {
                this.apps.delete(miniapp.id);
            }
        };
        cdp.onClose(removeApp);
        miniapp.onClose(removeApp);
        this.apps.set(miniapp.id, app);
        this.context.logger.info(
            `miniapp connected: ${miniapp.appId ?? miniapp.id} (${miniapp.target.title})`,
        );
        try {
            await this.ensureSelectedTarget(app);
            await this.ensureNetwork(app);
            await this.ensureRuntime(app);
            await this.ensureDebugger(app);
        } catch (error) {
            this.context.logger.error(
                `failed to initialize miniapp ${miniapp.appId ?? miniapp.id}:`,
                error,
            );
        }
    }

    async refreshApps(): Promise<void> {
        if (typeof this.context.ensureAttached === "function") {
            await this.context.ensureAttached();
        }
        for (const miniapp of this.context.miniapps) {
            if (!this.apps.has(miniapp.id)) {
                await this.addMiniApp(miniapp);
            }
        }
    }

    async allApps(): Promise<AppRecord[]> {
        await this.refreshApps();
        return [...this.apps.values()];
    }

    async app(appId?: string): Promise<AppRecord> {
        const apps = await this.allApps();
        if (apps.length === 0) {
            throw new Error("No miniapp is connected. Open a mini program first.");
        }
        if (appId !== undefined) {
            const found = apps.find(
                (candidate) =>
                    candidate.miniapp.id === appId ||
                    candidate.miniapp.appId === appId,
            );
            if (!found) {
                throw new Error(
                    `Miniapp not found: ${appId}. Connected: ${apps
                        .map((candidate) => candidate.miniapp.appId ?? candidate.miniapp.id)
                        .join(", ")}`,
                );
            }
            return found;
        }
        if (apps.length === 1) {
            return apps[0]!;
        }
        // With several miniapps connected, a call without appId targets the
        // most recent one.
        return apps[apps.length - 1]!;
    }

    onEvent(app: AppRecord, event: CdpEvent): void {
        const params = asRecord(event.params);
        const selected = app.selectedSessionId === event.sessionId;
        switch (event.method) {
            case "Debugger.scriptParsed": {
                const scriptId = String(params.scriptId ?? "");
                if (!scriptId) return;
                app.scripts.set(scriptId, {
                    scriptId,
                    url: String(params.url ?? ""),
                    sourceMapURL: params.sourceMapURL
                        ? String(params.sourceMapURL)
                        : undefined,
                    sessionId: event.sessionId,
                });
                return;
            }
            case "Debugger.paused": {
                if (!selected) return;
                const callFrames = Array.isArray(params.callFrames)
                    ? params.callFrames.map((item) => {
                          const frame = asRecord(item);
                          const location = asRecord(frame.location);
                          const scopeChain = Array.isArray(frame.scopeChain)
                              ? frame.scopeChain.map((scope) => asRecord(scope) as ScopeInfo)
                              : [];
                          return {
                              callFrameId: frame.callFrameId
                                  ? String(frame.callFrameId)
                                  : undefined,
                              functionName: String(frame.functionName ?? "<anonymous>"),
                              location: {
                                  scriptId: location.scriptId
                                      ? String(location.scriptId)
                                      : undefined,
                                  lineNumber:
                                      typeof location.lineNumber === "number"
                                          ? location.lineNumber
                                          : 0,
                                  columnNumber:
                                      typeof location.columnNumber === "number"
                                          ? location.columnNumber
                                          : 0,
                              },
                              url: frame.url ? String(frame.url) : undefined,
                              scopeChain,
                              this: frame.this,
                          } satisfies PausedFrame;
                      })
                    : [];
                app.paused = {
                    isPaused: true,
                    reason: params.reason ? String(params.reason) : undefined,
                    callFrames,
                    hitBreakpoints: Array.isArray(params.hitBreakpoints)
                        ? params.hitBreakpoints.map((value) => String(value))
                        : [],
                    data: params.data,
                };
                const waiters = app.pauseWaiters.splice(0);
                for (const resolve of waiters) resolve(true);
                return;
            }
            case "Debugger.resumed": {
                if (!selected) return;
                app.paused = { isPaused: false, callFrames: [], hitBreakpoints: [] };
                return;
            }
            case "Runtime.consoleAPICalled": {
                if (!selected) return;
                app.runtimeConsole.push(event);
                if (app.runtimeConsole.length > 1000) app.runtimeConsole.shift();
                return;
            }
            case "Runtime.exceptionThrown": {
                if (!selected) return;
                app.runtimeExceptions.push(event);
                if (app.runtimeExceptions.length > 500) app.runtimeExceptions.shift();
                return;
            }
            case "Runtime.executionContextCreated": {
                if (!selected) return;
                const context = asRecord(params.context);
                const id = Number(context.id);
                if (Number.isFinite(id)) app.executionContexts.set(id, context);
                return;
            }
            case "Runtime.executionContextDestroyed": {
                if (!selected) return;
                const id = Number(params.executionContextId);
                if (Number.isFinite(id)) app.executionContexts.delete(id);
                return;
            }
            case "Runtime.executionContextsCleared": {
                if (!selected) return;
                app.executionContexts.clear();
                return;
            }
            case "Network.requestWillBeSent": {
                const requestId = String(params.requestId ?? "");
                const request = asRecord(params.request);
                if (!requestId) return;
                app.requests.set(requestId, {
                    requestId,
                    url: String(request.url ?? ""),
                    method: String(request.method ?? ""),
                    resourceType: params.type ? String(params.type) : undefined,
                    initiator: params.initiator,
                    sessionId: event.sessionId,
                });
                return;
            }
            case "Network.responseReceived": {
                const requestId = String(params.requestId ?? "");
                const response = asRecord(params.response);
                const existing = app.requests.get(requestId);
                if (!existing) return;
                existing.status =
                    typeof response.status === "number"
                        ? response.status
                        : existing.status;
                existing.mimeType = response.mimeType
                    ? String(response.mimeType)
                    : existing.mimeType;
                return;
            }
            case "Network.webSocketCreated": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                if (!requestId) return;
                app.websockets.set(requestId, {
                    wsid: requestId,
                    url: String(params.url ?? ""),
                    closed: false,
                    frames: [],
                    frameErrors: [],
                });
                return;
            }
            case "Network.webSocketWillSendHandshakeRequest": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                if (!requestId) return;
                const ws = app.websockets.get(requestId) ?? {
                    wsid: requestId,
                    url: "",
                    closed: false,
                    frames: [],
                    frameErrors: [],
                };
                const request = asRecord(params.request);
                ws.handshakeRequestHeaders = asRecord(request.headers) as Record<string, string>;
                app.websockets.set(requestId, ws);
                return;
            }
            case "Network.webSocketHandshakeResponseReceived": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                if (!requestId) return;
                const ws = app.websockets.get(requestId) ?? {
                    wsid: requestId,
                    url: "",
                    closed: false,
                    frames: [],
                    frameErrors: [],
                };
                const response = asRecord(params.response);
                ws.handshakeResponseHeaders = asRecord(response.headers) as Record<string, string>;
                ws.handshakeStatus =
                    typeof response.status === "number" ? response.status : undefined;
                ws.handshakeStatusText = response.statusText
                    ? String(response.statusText)
                    : undefined;
                app.websockets.set(requestId, ws);
                return;
            }
            case "Network.webSocketFrameSent":
            case "Network.webSocketFrameReceived": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                const ws = app.websockets.get(requestId);
                if (!ws) return;
                const response = asRecord(params.response);
                ws.frames.push({
                    direction:
                        event.method === "Network.webSocketFrameSent"
                            ? "sent"
                            : "received",
                    time:
                        typeof params.timestamp === "number"
                            ? params.timestamp
                            : Date.now(),
                    opcode: typeof response.opcode === "number" ? response.opcode : 0,
                    mask: typeof response.mask === "boolean" ? response.mask : undefined,
                    payloadData: String(response.payloadData ?? ""),
                });
                return;
            }
            case "Network.webSocketFrameError": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                const ws = app.websockets.get(requestId);
                if (!ws) return;
                ws.frameErrors.push(
                    String(params.errorMessage ?? JSON.stringify(params)),
                );
                return;
            }
            case "Network.webSocketClosed": {
                if (!selected) return;
                const requestId = String(params.requestId ?? "");
                const ws = app.websockets.get(requestId);
                if (ws) ws.closed = true;
                return;
            }
            default:
                return;
        }
    }

    async loadTargets(app: AppRecord): Promise<TargetInfo[]> {
        const result = asRecord(
            await app.cdp.send("Target.getTargets"),
        );
        const targetInfos = Array.isArray(result.targetInfos)
            ? result.targetInfos
            : [];
        const targets: TargetInfo[] = [];
        for (const item of targetInfos) {
            const target = asRecord(item);
            const targetId = String(target.targetId ?? "");
            if (!targetId) continue;
            const info: TargetInfo = {
                targetId,
                type: String(target.type ?? ""),
                title: String(target.title ?? ""),
                url: String(target.url ?? ""),
            };
            targets.push(info);
            app.targets.set(targetId, info);
        }
        return targets;
    }

    /** AppId carried by a target URL, e.g. servicewechat.com/wx123/... */
    targetAppId(target: TargetInfo): string | undefined {
        return /servicewechat\.com\/(wx[0-9a-zA-Z]+)\//.exec(target.url)?.[1];
    }

    /** A target that provably belongs to a different miniapp than this session. */
    private isForeignTarget(app: AppRecord, target: TargetInfo): boolean {
        const ownAppId = app.miniapp.appId;
        const targetAppId = this.targetAppId(target);
        return (
            ownAppId !== undefined &&
            targetAppId !== undefined &&
            targetAppId !== ownAppId
        );
    }

    async attachTarget(app: AppRecord, targetId: string): Promise<string | undefined> {
        const targets = await this.loadTargets(app);
        const target = targets.find((candidate) => candidate.targetId === targetId);
        if (!target) {
            throw new Error(`Target not found: ${targetId}`);
        }
        if (this.isForeignTarget(app, target)) {
            throw new Error(
                `Refusing to attach target ${targetId}: it belongs to another miniapp ` +
                    `(${this.targetAppId(target)}). Select that miniapp through appId instead.`,
            );
        }

        if (targetId === app.miniapp.target.targetId) {
            this.selectTarget(app, targetId, undefined);
            return undefined;
        }

        let sessionId = app.targetSessions.get(targetId);
        if (sessionId === undefined) {
            const attached = asRecord(
                await app.cdp.send("Target.attachToTarget", {
                    targetId,
                    flatten: true,
                }),
            );
            sessionId = String(attached.sessionId ?? "");
            if (!sessionId) {
                throw new Error(`Target.attachToTarget returned no sessionId for ${targetId}`);
            }
            app.targetSessions.set(targetId, sessionId);
        }
        this.selectTarget(app, targetId, sessionId);
        return sessionId;
    }

    selectTarget(
        app: AppRecord,
        targetId: string,
        sessionId: string | undefined,
    ): void {
        if (
            app.selectedTargetId === targetId &&
            app.selectedSessionId === sessionId
        ) {
            return;
        }
        for (const resolve of app.pauseWaiters.splice(0)) resolve(false);
        app.selectedTargetId = targetId;
        app.selectedSessionId = sessionId;
        app.paused = { isPaused: false, callFrames: [], hitBreakpoints: [] };
        app.scripts.clear();
        app.requests.clear();
        app.networkEnabled.clear();
        app.debuggerEnabled.clear();
        app.runtimeEnabled.clear();
        app.breakpoints.clear();
        app.xhrBreakpoints.clear();
        app.eventListenerBreakpoints.clear();
        app.websockets.clear();
        app.runtimeConsole.length = 0;
        app.runtimeExceptions.length = 0;
        app.executionContexts.clear();
        app.logicContextId = undefined;
        app.profilerActive = false;
        app.coverageActive = false;
    }

    async ensureSelectedTarget(app: AppRecord): Promise<void> {
        if (app.selectedTargetId !== undefined) return;
        const targets = await this.loadTargets(app);
        // Newer WMPF runtimes return a process-wide target list: it contains pages of
        // every connected miniapp. Never let that steer this session to a foreign app.
        const ownTargets = targets.filter(
            (target) => !this.isForeignTarget(app, target),
        );
        const preferred =
            ownTargets.find(
                (target) =>
                    target.url.includes("appservice.html") &&
                    !target.url.includes("preload-"),
            ) ??
            ownTargets.find(
                (target) =>
                    target.url.includes("page-frame.html") &&
                    target.title === "AppIndex" &&
                    !target.url.includes("preload-"),
            ) ??
            ownTargets.find(
                (target) => target.targetId === app.miniapp.target.targetId,
            );
        if (preferred !== undefined) {
            await this.attachTarget(app, preferred.targetId);
            return;
        }
        // Hidden page target: fall back to the session's own root target.
        const fallbackId = app.miniapp.target.targetId;
        if (fallbackId) {
            this.selectTarget(app, fallbackId, undefined);
        }
    }

    sessionOf(app: AppRecord, sessionId?: string): string | undefined {
        return sessionId !== undefined ? sessionId : app.selectedSessionId;
    }

    async ensureNetwork(app: AppRecord): Promise<void> {
        const sessionId = app.selectedSessionId;
        const key = sessionId ?? "root";
        if (app.networkEnabled.has(key)) return;
        await app.cdp.send("Network.enable", {}, sessionId);
        app.networkEnabled.add(key);
    }

    async ensureDebugger(app: AppRecord): Promise<void> {
        const sessionId = app.selectedSessionId;
        const key = sessionId ?? "root";
        if (app.debuggerEnabled.has(key)) return;
        await app.cdp.send("Debugger.enable", {}, sessionId);
        app.debuggerEnabled.add(key);
    }

    async ensureRuntime(app: AppRecord): Promise<void> {
        const sessionId = app.selectedSessionId;
        const key = sessionId ?? "root";
        if (app.runtimeEnabled.has(key)) return;
        await app.cdp.send("Runtime.enable", {}, sessionId);
        app.runtimeEnabled.add(key);
    }

    async listMiniapps(): Promise<string> {
        await this.refreshApps();
        return pretty(
            [...this.apps.values()].map((app) => ({
                id: app.miniapp.id,
                appId: app.miniapp.appId,
                target: app.miniapp.target,
                closed: app.miniapp.closed,
            })),
        );
    }

    async listTargets(appId?: string, includeForeign = false): Promise<string> {
        const apps = appId === undefined ? await this.allApps() : [await this.app(appId)];
        const result: Array<{
            appId: string | undefined;
            id: string;
            targets: TargetInfo[];
            selectedTargetId?: string;
        }> = [];
        for (const app of apps) {
            const targets = (await this.loadTargets(app))
                .filter(
                    (target) =>
                        includeForeign || !this.isForeignTarget(app, target),
                )
                .map((target) => ({
                    ...target,
                    appId: this.targetAppId(target),
                    foreign: this.isForeignTarget(app, target),
                }));
            result.push({
                appId: app.miniapp.appId,
                id: app.miniapp.id,
                targets,
                selectedTargetId: app.selectedTargetId,
            });
        }
        return pretty(result);
    }

    async switchTarget(targetId: string, appId?: string): Promise<string> {
        const app = await this.app(appId);
        await this.attachTarget(app, targetId);
        const target = app.targets.get(targetId);
        return pretty({
            appId: app.miniapp.appId,
            targetId,
            title: target?.title,
            sessionId: app.selectedSessionId,
        });
    }

    async evaluateScript(
        expression: string,
        appId?: string,
        awaitPromise = true,
        returnByValue = true,
        contextId?: number,
        frameIndex = 0,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        if (app.paused.isPaused && app.paused.callFrames.length > 0) {
            const frame = app.paused.callFrames[frameIndex];
            if (frame?.callFrameId) {
                const result = await app.cdp.send(
                    "Debugger.evaluateOnCallFrame",
                    {
                        callFrameId: frame.callFrameId,
                        expression,
                        returnByValue,
                        includeCommandLineAPI: true,
                    },
                    app.selectedSessionId,
                );
                return pretty(result);
            }
        }
        if (contextId === undefined) {
            // The page target exposes several execution contexts; only one hosts the
            // miniapp logic layer (getApp/wx). Pick it so `evaluate_script` works out
            // of the box on WMPF builds that no longer expose a separate
            // appservice.html target.
            contextId = await this.logicContextId(app);
        }
        const params: Record<string, unknown> = {
            expression,
            awaitPromise,
            returnByValue,
            includeCommandLineAPI: true,
        };
        if (contextId !== undefined) params.contextId = contextId;
        const result = await app.cdp.send(
            "Runtime.evaluate",
            params,
            app.selectedSessionId,
        );
        return pretty(result);
    }

    /** Execution context that hosts the miniapp logic layer, cached per target. */
    async logicContextId(app: AppRecord): Promise<number | undefined> {
        if (
            app.logicContextId !== undefined &&
            app.executionContexts.has(app.logicContextId)
        ) {
            return app.logicContextId;
        }
        await this.ensureRuntime(app);
        for (let i = 0; i < 4 && app.executionContexts.size === 0; i += 1) {
            await delay(80);
        }
        if (app.executionContexts.size === 0) {
            // Runtime.enable may already have been sent before a target switch, so
            // no executionContextCreated events arrive. Re-enable to get a fresh burst.
            app.runtimeEnabled.delete(app.selectedSessionId ?? "root");
            await this.ensureRuntime(app);
            await delay(120);
        }
        const ids = [...app.executionContexts.keys()].slice(0, 24);
        if (ids.length === 0) return undefined;

        const probes = await Promise.all(
            ids.map(async (id) => {
                try {
                    const response = asRecord(
                        await app.cdp.send(
                            "Runtime.evaluate",
                            {
                                expression:
                                    "(() => typeof getApp === 'function' && typeof wx !== 'undefined')()",
                                contextId: id,
                                returnByValue: true,
                            },
                            app.selectedSessionId,
                        ),
                    );
                    return asRecord(response.result).value === true
                        ? id
                        : undefined;
                } catch {
                    return undefined;
                }
            }),
        );
        const found = probes.find((value) => value !== undefined);
        if (found !== undefined) app.logicContextId = found;
        return found;
    }

    async listNetworkRequests(
        appId?: string,
        waitMs = 500,
        pageSize = 20,
        pageIdx = 0,
        urlFilter?: string,
        resourceTypes?: string[],
        reqid?: string,
        clearExisting = false,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureNetwork(app);
        if (clearExisting) app.requests.clear();
        if (waitMs > 0) await delay(waitMs);

        const selectedKey = app.selectedSessionId;
        const types = resourceTypes?.map((value) => value.toLowerCase());
        const requests = [...app.requests.values()]
            .filter((request) =>
                selectedKey === undefined
                    ? request.sessionId === undefined
                    : request.sessionId === selectedKey,
            )
            .filter(
                (request) =>
                    urlFilter === undefined ||
                    request.url.toLowerCase().includes(urlFilter.toLowerCase()),
            )
            .filter(
                (request) =>
                    types === undefined ||
                    types.length === 0 ||
                    types.includes((request.resourceType ?? "").toLowerCase()),
            )
            .reverse();

        if (reqid !== undefined) {
            const request = requests.find((candidate) => candidate.requestId === reqid);
            if (!request) throw new Error(`Request not found: ${reqid}`);
            return pretty({ mode: "detail", request });
        }

        const safePageSize = Math.max(1, pageSize);
        const start = Math.max(0, pageIdx) * safePageSize;
        const paged = requests.slice(start, start + safePageSize).map((request) => ({
                requestId: request.requestId,
                url: request.url,
                method: request.method,
                status: request.status,
                mimeType: request.mimeType,
                resourceType: request.resourceType,
                initiator: request.initiator,
            }));
        return pretty({
            mode: "list",
            totalCount: requests.length,
            pageSize: safePageSize,
            pageIdx,
            requests: paged,
        });
    }

    async getResponseBody(requestId: string, appId?: string): Promise<string> {
        const app = await this.app(appId);
        const request = app.requests.get(requestId);
        if (!request) throw new Error(`Request not found: ${requestId}`);
        const result = await app.cdp.send(
            "Network.getResponseBody",
            { requestId },
            request.sessionId,
        );
        return pretty(result);
    }

    async getRequestPostData(requestId: string, appId?: string): Promise<string> {
        const app = await this.app(appId);
        const request = app.requests.get(requestId);
        if (!request) throw new Error(`Request not found: ${requestId}`);
        const result = await app.cdp.send(
            "Network.getRequestPostData",
            { requestId },
            request.sessionId,
        );
        return pretty(result);
    }

    async getRequestInitiator(requestId: string, appId?: string): Promise<string> {
        const app = await this.app(appId);
        const request = app.requests.get(requestId);
        if (!request) throw new Error(`Request not found: ${requestId}`);
        return pretty(request.initiator ?? null);
    }

    async listScripts(appId?: string, urlFilter?: string): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        await delay(300);

        const selectedKey = app.selectedSessionId;
        const scripts = [...app.scripts.values()].filter((script) =>
            selectedKey === undefined
                ? script.sessionId === undefined
                : script.sessionId === selectedKey,
        );
        return pretty(
            scripts
                .filter(
                    (script) =>
                        urlFilter === undefined ||
                        script.url.toLowerCase().includes(urlFilter.toLowerCase()),
                )
                .map((script) => ({
                    scriptId: script.scriptId,
                    url: script.url,
                    sourceMapURL: script.sourceMapURL,
                })),
        );
    }

    findScript(
        app: AppRecord,
        scriptId?: string,
        url?: string,
    ): ScriptInfo | undefined {
        if (scriptId !== undefined) return app.scripts.get(scriptId);
        if (!url) return undefined;
        return [...app.scripts.values()].find((script) =>
            script.url === url || script.url.includes(url),
        );
    }

    async getScriptSource(
        appId?: string,
        scriptId?: string,
        url?: string,
        startLine?: number,
        endLine?: number,
        offset?: number,
        length = 1000,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        await delay(200);

        const script = this.findScript(app, scriptId, url);
        if (!script) {
            throw new Error(
                scriptId
                    ? `Script not found: ${scriptId}`
                    : `Could not resolve script ID for URL: ${url}`,
            );
        }

        const result = asRecord(
            await app.cdp.send(
                "Debugger.getScriptSource",
                { scriptId: script.scriptId },
                script.sessionId,
            ),
        );
        const source = String(result.scriptSource ?? "");
        const bytecode = result.bytecode ? String(result.bytecode) : "";
        if (!source && !bytecode) {
            return `No source found for script ${script.scriptId}.`;
        }
        if (bytecode) {
            const size = Buffer.from(bytecode, "base64").length;
            return `Script ${script.scriptId} is a WebAssembly binary file (${size} bytes). Use save_script_source to download it as a .wasm file.`;
        }

        if (offset !== undefined) {
            const start = Math.max(0, offset);
            const end = Math.min(source.length, start + length);
            const prefix = start > 0 ? "..." : "";
            const suffix = end < source.length ? "..." : "";
            return `Source for script ${script.scriptId} (chars ${start}-${end} of ${source.length}):\n\n\`\`\`javascript\n${prefix}${source.slice(start, end)}${suffix}\n\`\`\``;
        }

        if (startLine !== undefined || endLine !== undefined) {
            const lines = source.split("\n");
            const start = Math.max(0, (startLine ?? 1) - 1);
            const end =
                endLine !== undefined ? Math.min(lines.length, endLine) : lines.length;
            const content = lines.slice(start, end).join("\n");
            if (content.length > 1000) {
                return `Selected lines ${start + 1}-${end} of script ${script.scriptId} are too large (${content.length} chars). Use offset/length instead.\n\nFirst 1000 characters:\n\n\`\`\`javascript\n${content.slice(0, 1000)}...\n\`\`\``;
            }
            const numbered = lines
                .slice(start, end)
                .map((line, index) => `${start + index + 1}: ${line}`)
                .join("\n");
            return `Source for script ${script.scriptId} (lines ${start + 1}-${end}):\n\n\`\`\`javascript\n${numbered}\n\`\`\``;
        }

        if (source.length > 1000) {
            return `Script ${script.scriptId} is large (${source.length} chars). Use offset/length or start_line/end_line to read portions.\n\nFirst 1000 characters:\n\n\`\`\`javascript\n${source.slice(0, 1000)}...\n\`\`\``;
        }
        return `Source for script ${script.scriptId}:\n\n\`\`\`javascript\n${source}\n\`\`\``;
    }

    async searchScripts(
        app: AppRecord,
        query: string,
        caseSensitive = false,
        isRegex = false,
        urlFilter?: string,
    ): Promise<
        Array<{
            scriptId: string;
            url: string;
            lineNumber: number;
            lineContent: string;
        }>
    > {
        await this.ensureDebugger(app);
        await delay(300);
        const matches: Array<{
            scriptId: string;
            url: string;
            lineNumber: number;
            lineContent: string;
        }> = [];
        const selectedSession = app.selectedSessionId;
        for (const script of [...app.scripts.values()]) {
            if (selectedSession === undefined) {
                if (script.sessionId !== undefined) continue;
            } else if (script.sessionId !== selectedSession) {
                continue;
            }
            if (
                urlFilter !== undefined &&
                !script.url.toLowerCase().includes(urlFilter.toLowerCase())
            ) {
                continue;
            }
            try {
                const result = asRecord(
                    await app.cdp.send(
                        "Debugger.searchInContent",
                        {
                            scriptId: script.scriptId,
                            query,
                            caseSensitive,
                            isRegex,
                        },
                        script.sessionId,
                    ),
                );
                const items = Array.isArray(result.result) ? result.result : [];
                for (const item of items) {
                    const match = asRecord(item);
                    matches.push({
                        scriptId: script.scriptId,
                        url: script.url,
                        lineNumber:
                            typeof match.lineNumber === "number"
                                ? match.lineNumber
                                : 0,
                        lineContent: String(match.lineContent ?? ""),
                    });
                }
            } catch {
                // script may have been garbage-collected
            }
        }
        return matches;
    }

    async saveScriptSource(
        filePath: string,
        appId?: string,
        scriptId?: string,
        url?: string,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        await delay(200);
        const script = this.findScript(app, scriptId, url);
        if (!script) {
            throw new Error(
                scriptId
                    ? `Script not found: ${scriptId}`
                    : `Could not resolve script ID for URL: ${url}`,
            );
        }
        const result = asRecord(
            await app.cdp.send(
                "Debugger.getScriptSource",
                { scriptId: script.scriptId },
                script.sessionId,
            ),
        );
        const source = String(result.scriptSource ?? "");
        const bytecode = result.bytecode ? String(result.bytecode) : "";
        if (!source && !bytecode) {
            return `No source found for script ${script.scriptId}.`;
        }
        const target = path.resolve(filePath);
        await mkdir(path.dirname(target), { recursive: true });
        if (bytecode) {
            const binary = Buffer.from(bytecode, "base64");
            await writeFile(target, binary);
            return `Saved WASM script source to ${target} (${binary.length} bytes).`;
        }
        await writeFile(target, source, "utf8");
        return `Saved script source to ${target} (${source.length} chars).`;
    }

    async searchInSources(
        appId?: string,
        query?: string,
        caseSensitive = false,
        isRegex = false,
        maxResults = 30,
        maxLineLength = 150,
        excludeMinified = false,
        urlFilter?: string,
    ): Promise<string> {
        if (!query) throw new Error("query is required");
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        const matches = await this.searchScripts(
            app,
            query,
            caseSensitive,
            isRegex,
            urlFilter,
        );
        if (matches.length === 0) return `No matches found for '${query}'.`;

        let filtered = matches;
        let skippedMinified = 0;
        if (excludeMinified) {
            const before = filtered.length;
            filtered = filtered.filter((match) => match.lineContent.length <= 10000);
            skippedMinified = before - filtered.length;
        }
        if (filtered.length === 0) {
            return `No matches found for '${query}'.` +
                (skippedMinified > 0
                    ? `\n(${skippedMinified} matches in minified files were skipped.)`
                    : "");
        }

        const total = filtered.length;
        const display = filtered.slice(0, maxResults);
        const lines: string[] = [
            `Found ${total} match(es) for '${query}'` +
                (total > maxResults ? ` (showing first ${maxResults}):` : ":"),
        ];
        if (skippedMinified > 0) {
            lines.push(`(${skippedMinified} matches in minified files skipped)`);
        }
        lines.push("");

        for (const match of display) {
            let preview = match.lineContent.trim();
            const effectiveMax = maxLineLength > 0 ? maxLineLength : 500;
            if (preview.length > effectiveMax) {
                let position = 0;
                if (!isRegex) {
                    const haystack = caseSensitive ? preview : preview.toLowerCase();
                    const needle = caseSensitive ? query : query.toLowerCase();
                    position = haystack.indexOf(needle);
                }
                let start = 0;
                let end = effectiveMax;
                if (position >= 0) {
                    const half = Math.floor(effectiveMax / 2);
                    start = Math.max(0, position - half);
                    end = start + effectiveMax;
                    if (end > preview.length) {
                        end = preview.length;
                        start = Math.max(0, end - effectiveMax);
                    }
                }
                preview =
                    (start > 0 ? "..." : "") +
                    preview.slice(start, end) +
                    (end < preview.length ? "..." : "");
            }
            lines.push(`[${match.scriptId}] ${match.url || "(inline)"}:${match.lineNumber + 1}`);
            lines.push(`  ${preview}`);
            lines.push("");
        }
        lines.push("---");
        lines.push(
            "Tip: Use get_script_source(url=..., start_line, end_line) to view full context around a match.",
        );
        return lines.join("\n");
    }

    async setXhrBreakpoint(appId: string | undefined, url: string): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        await app.cdp.send(
            "DOMDebugger.setXHRBreakpoint",
            { url },
            app.selectedSessionId,
        );
        app.xhrBreakpoints.add(url);
        return `✅ XHR breakpoint set for URLs containing: '${url}'\nDebugger will pause when a matching XHR/Fetch request is made.`;
    }

    async removeXhrBreakpoint(app: AppRecord, url: string): Promise<void> {
        await app.cdp.send(
            "DOMDebugger.removeXHRBreakpoint",
            { url },
            app.selectedSessionId,
        );
        app.xhrBreakpoints.delete(url);
    }

    async setEventListenerBreakpoint(
        appId: string | undefined,
        eventName: string,
        targetName?: string,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        const params: Record<string, unknown> = { eventName };
        if (targetName) params.targetName = targetName;
        await app.cdp.send(
            "DOMDebugger.setEventListenerBreakpoint",
            params,
            app.selectedSessionId,
        );
        app.eventListenerBreakpoints.add(`${eventName}\u0000${targetName ?? "*"}`);
        return `✅ Event listener breakpoint set: ${eventName} on ${targetName ?? "*"}. Trigger the event, then call get_paused_info().`;
    }

    async removeEventListenerBreakpoint(
        appId: string | undefined,
        eventName: string,
        targetName?: string,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        const params: Record<string, unknown> = { eventName };
        if (targetName) params.targetName = targetName;
        await app.cdp.send(
            "DOMDebugger.removeEventListenerBreakpoint",
            params,
            app.selectedSessionId,
        );
        app.eventListenerBreakpoints.delete(`${eventName}\u0000${targetName ?? "*"}`);
        return `✅ Event listener breakpoint removed: ${eventName} on ${targetName ?? "*"}.`;
    }

    async resumeExecution(appId?: string): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        if (!app.paused.isPaused) {
            return "⚠️ Execution is already running (not paused).";
        }
        await app.cdp.send("Debugger.resume", {}, app.selectedSessionId);
        app.paused = { isPaused: false, callFrames: [], hitBreakpoints: [] };
        return "▶️ Execution resumed.";
    }

    async getScopeVariables(
        app: AppRecord,
        objectId: string,
    ): Promise<Array<{ name: string; type?: string; value?: unknown; description?: string }>> {
        const result = asRecord(
            await app.cdp.send(
                "Runtime.getProperties",
                { objectId, ownProperties: true, generatePreview: true },
                app.selectedSessionId,
            ),
        );
        const properties = Array.isArray(result.result) ? result.result : [];
        const variables: Array<{
            name: string;
            type?: string;
            value?: unknown;
            description?: string;
        }> = [];
        for (const item of properties) {
            const prop = asRecord(item);
            const name = String(prop.name ?? "");
            if (name.startsWith("__") || name === "this") continue;
            const value = asRecord(prop.value);
            if (Object.keys(value).length === 0) continue;
            variables.push({
                name,
                type: value.type ? String(value.type) : undefined,
                value:
                    "value" in value
                        ? value.value
                        : value.description ?? `[${value.type ?? "unknown"}]`,
                description: value.description
                    ? String(value.description)
                    : undefined,
            });
        }
        return variables;
    }

    async getPausedInfo(
        appId?: string,
        includeScopes = true,
        maxScopeDepth = 2,
        frameIndex = 0,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        const state = app.paused;
        if (!state.isPaused) {
            return "Execution is not paused.\nSet a breakpoint and trigger it to pause execution.";
        }

        const lines: string[] = ["🔴 Execution Paused\n"];
        if (state.reason) lines.push(`Reason: ${state.reason}`);
        if (state.hitBreakpoints.length > 0) {
            lines.push(`Hit breakpoints: ${state.hitBreakpoints.join(", ")}`);
        }
        lines.push("\n📍 Call Stack:");
        for (let index = 0; index < state.callFrames.length; index += 1) {
            const frame = state.callFrames[index]!;
            const script = frame.location.scriptId
                ? app.scripts.get(frame.location.scriptId)
                : undefined;
            const url = script?.url || frame.url || `script:${frame.location.scriptId}`;
            const line = (frame.location.lineNumber ?? 0) + 1;
            const column = (frame.location.columnNumber ?? 0) + 1;
            lines.push(
                `  ${index}. ${frame.functionName || "<anonymous>"} @ ${url}:${line}:${column}`,
            );
        }

        if (includeScopes && state.callFrames.length > 0) {
            if (frameIndex < 0 || frameIndex >= state.callFrames.length) {
                lines.push(
                    `\n⚠️ frame_index ${frameIndex} is out of range (0-${state.callFrames.length - 1}).`,
                );
            } else {
                const frame = state.callFrames[frameIndex]!;
                lines.push(
                    `\n🔍 Scope Variables (frame ${frameIndex}: ${frame.functionName || "<anonymous>"}):`,
                );
                const priorities: Record<string, number> = { local: 1, closure: 2 };
                let scopeCount = 0;
                for (const scope of frame.scopeChain) {
                    if (scope.type === "global") continue;
                    const priority = priorities[scope.type ?? ""] ?? 3;
                    if (priority > maxScopeDepth) continue;
                    scopeCount += 1;
                    lines.push(`\n  [${scope.name || scope.type || "scope"}]:`);
                    const objectId = scope.object?.objectId;
                    if (!objectId) {
                        lines.push("    (unable to retrieve variables)");
                        continue;
                    }
                    try {
                        const variables = await this.getScopeVariables(app, objectId);
                        if (variables.length === 0) {
                            lines.push("    (empty)");
                            continue;
                        }
                        for (const variable of variables.slice(0, 20)) {
                            let value = variable.value;
                            let valueText =
                                typeof value === "string"
                                    ? `"${value}"`
                                    : JSON.stringify(value);
                            if (valueText === undefined) valueText = String(value);
                            if (valueText.length > 200) {
                                valueText = `${valueText.slice(0, 200)}...(truncated)`;
                            }
                            lines.push(`    ${variable.name}: ${valueText}`);
                        }
                        if (variables.length > 20) {
                            lines.push(`    ... and ${variables.length - 20} more`);
                        }
                    } catch {
                        lines.push("    (unable to retrieve variables)");
                    }
                }
                if (scopeCount === 0) {
                    lines.push(
                        "    (no matching scopes — try increasing max_scope_depth)",
                    );
                }
            }
        }

        lines.push("\n💡 Use resume_execution to continue execution.");
        return lines.join("\n");
    }

    async setCodeBreakpoint(
        app: AppRecord,
        url: string,
        lineNumber: number,
        columnNumber = 0,
        condition?: string,
    ): Promise<BreakpointInfo> {
        await this.ensureDebugger(app);
        const params: Record<string, unknown> = {
            urlRegex: escapeRegExp(url),
            lineNumber,
            columnNumber,
        };
        if (condition) params.condition = condition;
        const result = asRecord(
            await app.cdp.send(
                "Debugger.setBreakpointByUrl",
                params,
                app.selectedSessionId,
            ),
        );
        const info: BreakpointInfo = {
            breakpointId: String(result.breakpointId ?? ""),
            url,
            lineNumber,
            columnNumber,
            condition,
            locations: Array.isArray(result.locations) ? result.locations : [],
        };
        app.breakpoints.set(info.breakpointId, info);
        return info;
    }

    async setBreakpointOnText(
        appId: string | undefined,
        text: string,
        caseSensitive = true,
        condition?: string,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        const matches = await this.searchScripts(
            app,
            text,
            caseSensitive,
            false,
        );
        if (matches.length === 0) {
            return `Could not find text '${text}' in any loaded scripts.`;
        }
        if (matches.length > 10) {
            return `Found too many matches (${matches.length}) for '${text}'. Please provide a more specific string.`;
        }

        const match = matches[0]!;
        const script = app.scripts.get(match.scriptId);
        const sourceResult = asRecord(
            await app.cdp.send(
                "Debugger.getScriptSource",
                { scriptId: match.scriptId },
                script?.sessionId ?? app.selectedSessionId,
            ),
        );
        const source = String(sourceResult.scriptSource ?? "");
        const lines = source.split("\n");
        let column = 0;
        if (match.lineNumber < lines.length) {
            const found = lines[match.lineNumber]!.indexOf(text);
            if (found >= 0) column = found;
        }

        let result: string;
        try {
            const info = await this.setCodeBreakpoint(
                app,
                match.url,
                match.lineNumber,
                column,
                condition,
            );
            result = `✅ Breakpoint set at ${match.url}:${match.lineNumber + 1}:${column} (ID: ${info.breakpointId})`;
        } catch (error) {
            result = `❌ Failed to set breakpoint at ${match.url}:${match.lineNumber + 1} - ${error instanceof Error ? error.message : error}`;
        }

        if (matches.length > 1) {
            result += `\n\n⚠️ Found ${matches.length} matches total. Breakpoint set only on the first match.\nOther locations:`;
            for (let index = 1; index < matches.length; index += 1) {
                const other = matches[index]!;
                result += `\n  ${index + 1}. ${other.url}:${other.lineNumber + 1}  ${other.lineContent.trim().slice(0, 80)}`;
            }
            result += "\n\nTo target a different location, use a more specific search text.";
        }
        return result;
    }

    async removeBreakpoints(
        appId?: string,
        breakpointId?: string,
        xhrUrl?: string,
        clearAll = false,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        const results: string[] = [];

        if (clearAll) {
            for (const id of [...app.breakpoints.keys()]) {
                try {
                    await app.cdp.send(
                        "Debugger.removeBreakpoint",
                        { breakpointId: id },
                        app.selectedSessionId,
                    );
                    app.breakpoints.delete(id);
                } catch {
                    // ignore a breakpoint that is already gone
                }
            }
            for (const url of [...app.xhrBreakpoints]) {
                try {
                    await this.removeXhrBreakpoint(app, url);
                } catch {
                    // ignore
                }
            }
            for (const key of [...app.eventListenerBreakpoints]) {
                const [eventName, targetName] = key.split("\u0000");
                try {
                    await app.cdp.send(
                        "DOMDebugger.removeEventListenerBreakpoint",
                        targetName === "*"
                            ? { eventName }
                            : { eventName, targetName },
                        app.selectedSessionId,
                    );
                } catch {
                    // ignore
                }
                app.eventListenerBreakpoints.delete(key);
            }
            return "✅ All breakpoints (both code and event listener) have been removed. NOTE: If execution is currently paused, you still need to call resume_execution to continue.";
        }

        if (breakpointId) {
            try {
                await app.cdp.send(
                    "Debugger.removeBreakpoint",
                    { breakpointId },
                    app.selectedSessionId,
                );
                app.breakpoints.delete(breakpointId);
                results.push(`✅ Code breakpoint ${breakpointId} removed.`);
            } catch (error) {
                results.push(
                    `Error removing code breakpoint: ${error instanceof Error ? error.message : error}`,
                );
            }
        }
        if (xhrUrl) {
            try {
                await this.removeXhrBreakpoint(app, xhrUrl);
                results.push(`✅ XHR breakpoint for '${xhrUrl}' removed.`);
            } catch (error) {
                results.push(
                    `Error removing XHR breakpoint: ${error instanceof Error ? error.message : error}`,
                );
            }
        }
        if (results.length === 0) {
            return "⚠️ No action taken. Provide breakpoint_id, xhr_url, or set clear_all=True.";
        }
        results.push(
            "NOTE: If execution is currently paused, you still need to call resume_execution to continue.",
        );
        return results.join("\n");
    }

    listBreakpoints(appId?: string): Promise<string> {
        return this.app(appId).then((app) => {
            const lines: string[] = ["### XHR Breakpoints"];
            if (app.xhrBreakpoints.size === 0) {
                lines.push("No XHR breakpoints set.");
            } else {
                for (const url of app.xhrBreakpoints) {
                    lines.push(`- URL contains: '${url}'`);
                }
            }
            lines.push("\n### Code Breakpoints");
            if (app.breakpoints.size === 0) {
                lines.push("No code breakpoints set.");
            } else {
                for (const [id, breakpoint] of app.breakpoints) {
                    lines.push(
                        `- ${breakpoint.url}:${breakpoint.lineNumber + 1} [ID: ${id}]` +
                            (breakpoint.condition
                                ? ` (Condition: ${breakpoint.condition})`
                                : ""),
                    );
                }
            }
            lines.push("\n### Event Listener Breakpoints");
            if (app.eventListenerBreakpoints.size === 0) {
                lines.push("No event listener breakpoints set.");
            } else {
                for (const key of [...app.eventListenerBreakpoints].sort()) {
                    const [eventName, targetName] = key.split("\u0000");
                    lines.push(`- ${eventName} on ${targetName}`);
                }
            }
            return lines.join("\n");
        });
    }

    waitForPause(app: AppRecord, timeoutMs = 5000): Promise<boolean> {
        return new Promise((resolve) => {
            let settled = false;
            const finish = (paused: boolean): void => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(paused);
            };
            const timer = setTimeout(() => finish(false), timeoutMs);
            app.pauseWaiters.push(finish);
        });
    }

    async step(appId: string | undefined, action: string): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureDebugger(app);
        if (!app.paused.isPaused) return "Execution is not paused.";
        if (!["over", "into", "out"].includes(action)) {
            return `Invalid step action: ${action}. Use 'over', 'into', or 'out'.`;
        }
        const method =
            action === "over"
                ? "Debugger.stepOver"
                : action === "into"
                  ? "Debugger.stepInto"
                  : "Debugger.stepOut";
        const pausedPromise = this.waitForPause(app);
        await app.cdp.send(method, {}, app.selectedSessionId);
        const paused = await pausedPromise;
        if (!paused) {
            return `⏭️ Step ${action} executed. Execution did not pause within 5s (might have resumed freely). Use get_paused_info to check state.`;
        }
        const frame = app.paused.callFrames[0];
        if (!frame) {
            return `⏸️ Paused after step ${action}. Use get_paused_info to inspect state.`;
        }
        const script = frame.location.scriptId
            ? app.scripts.get(frame.location.scriptId)
            : undefined;
        const url = script?.url || frame.url || `script:${frame.location.scriptId}`;
        const line = (frame.location.lineNumber ?? 0) + 1;
        const column = (frame.location.columnNumber ?? 0) + 1;
        return `⏸️ Paused after step ${action} at ${frame.functionName || "<anonymous>"} @ ${url}:${line}:${column}\nUse get_paused_info for full scope details.`;
    }

    async getRuntimeEvents(
        appId?: string,
        eventType = "console",
        clear = false,
        limit = 50,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureRuntime(app);
        await delay(200);
        let data: unknown[];
        if (eventType === "console") {
            data = [...app.runtimeConsole];
            if (clear) app.runtimeConsole.length = 0;
        } else if (eventType === "exception") {
            data = [...app.runtimeExceptions];
            if (clear) app.runtimeExceptions.length = 0;
        } else if (eventType === "context") {
            data = [...app.executionContexts.values()];
        } else {
            throw new Error("Invalid event_type. Use console, exception, or context.");
        }
        const events = limit > 0 ? data.slice(-limit) : data;
        return pretty({ type: eventType, count: events.length, events }).slice(
            0,
            20000,
        );
    }

    async startCpuProfile(
        appId?: string,
        samplingInterval?: number,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await app.cdp.send("Profiler.enable", {}, app.selectedSessionId);
        if (samplingInterval !== undefined) {
            await app.cdp.send(
                "Profiler.setSamplingInterval",
                { interval: samplingInterval },
                app.selectedSessionId,
            );
        }
        await app.cdp.send("Profiler.start", {}, app.selectedSessionId);
        app.profilerActive = true;
        return "CPU profiling started. Trigger the miniapp action, then call stop_cpu_profile().";
    }

    hotFunctions(
        profile: Record<string, unknown>,
        limit = 30,
    ): Array<Record<string, unknown>> {
        const data = asRecord(profile.profile ?? profile);
        const nodes = Array.isArray(data.nodes) ? data.nodes : [];
        const samples = Array.isArray(data.samples) ? data.samples : [];
        const counts = new Map<number, number>();
        for (const sample of samples) {
            const key = Number(sample);
            if (!Number.isFinite(key)) continue;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const total = Math.max(1, samples.length);
        const rows: Array<Record<string, unknown>> = [];
        for (const item of nodes) {
            const node = asRecord(item);
            const callFrame = asRecord(node.callFrame);
            const nodeId = Number(node.id);
            const selfSamples = counts.get(nodeId) ?? 0;
            const hitCount = Number(node.hitCount ?? 0);
            if (selfSamples <= 0 && hitCount <= 0) continue;
            rows.push({
                functionName: callFrame.functionName || "(anonymous)",
                url: callFrame.url || "",
                scriptId: callFrame.scriptId,
                lineNumber: callFrame.lineNumber,
                columnNumber: callFrame.columnNumber,
                hitCount,
                selfSamples,
                samplePercent: Math.round((selfSamples * 10000) / total) / 100,
                nodeId,
            });
        }
        rows.sort(
            (a, b) =>
                Number(b.selfSamples ?? 0) - Number(a.selfSamples ?? 0) ||
                Number(b.hitCount ?? 0) - Number(a.hitCount ?? 0),
        );
        return rows.slice(0, limit);
    }

    async stopCpuProfile(
        appId?: string,
        limit = 30,
        includeProfile = false,
    ): Promise<string> {
        const app = await this.app(appId);
        const profile = asRecord(
            await app.cdp.send("Profiler.stop", {}, app.selectedSessionId),
        );
        app.profilerActive = false;
        const result: Record<string, unknown> = {
            status: "stopped",
            hot_functions: this.hotFunctions(profile, limit),
        };
        if (includeProfile) result.profile = profile.profile ?? profile;
        return pretty(result).slice(0, 30000);
    }

    async preciseCoverage(
        appId?: string,
        action = "start",
        reset = false,
        limit = 100,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        if (action === "start") {
            await app.cdp.send("Profiler.enable", {}, app.selectedSessionId);
            await app.cdp.send(
                "Profiler.startPreciseCoverage",
                { callCount: true, detailed: true },
                app.selectedSessionId,
            );
            app.coverageActive = true;
            return "Precise coverage started. Trigger actions, then call precise_coverage(action='take' or 'stop').";
        }
        let data: Record<string, unknown>;
        if (action === "take") {
            data = asRecord(
                await app.cdp.send(
                    "Profiler.takePreciseCoverage",
                    {},
                    app.selectedSessionId,
                ),
            );
            if (reset) {
                await app.cdp.send(
                    "Profiler.startPreciseCoverage",
                    { callCount: true, detailed: true },
                    app.selectedSessionId,
                );
            }
        } else if (action === "stop") {
            data = asRecord(
                await app.cdp.send(
                    "Profiler.stopPreciseCoverage",
                    {},
                    app.selectedSessionId,
                ),
            );
            app.coverageActive = false;
        } else {
            throw new Error("Invalid action. Use start, take, or stop.");
        }
        const scripts = Array.isArray(data.result) ? data.result : [];
        const rows = scripts.slice(0, limit).map((item) => {
            const script = asRecord(item);
            return {
                scriptId: script.scriptId,
                url: script.url,
                functions: Array.isArray(script.functions)
                    ? script.functions.length
                    : 0,
            };
        });
        return pretty({ action, returned: rows.length, scripts: rows });
    }

    async getWebsocketMessages(
        appId?: string,
        wsid?: string,
        direction?: string,
        showContent = false,
        pageSize = 10,
        pageIdx = 0,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        await this.ensureNetwork(app);
        await delay(200);
        if (!wsid) {
            if (app.websockets.size === 0) return "No WebSocket connections found.";
            const lines: string[] = ["## WebSocket Connections\n"];
            for (const [id, ws] of app.websockets) {
                lines.push(`- **ID**: \`${id}\``);
                lines.push(`  - **URL**: \`${ws.url}\``);
                lines.push(`  - **Status**: ${ws.closed ? "Closed" : "Active"}`);
                if (ws.handshakeStatus !== undefined) {
                    lines.push(
                        `  - **Handshake**: ${ws.handshakeStatus} ${ws.handshakeStatusText ?? ""}`.trim(),
                    );
                }
                lines.push(`  - **Frames**: ${ws.frames.length}`);
                if (ws.frameErrors.length > 0) {
                    lines.push(`  - **Frame Errors**: ${ws.frameErrors.length}`);
                }
                lines.push("");
            }
            lines.push(
                "Tip: Use `get_websocket_messages(wsid='...')` to view messages for a connection.",
            );
            return lines.join("\n");
        }

        const ws = app.websockets.get(wsid);
        if (!ws) return `WebSocket connection with ID '${wsid}' not found.`;
        const header: string[] = [`## Recent Messages for WebSocket \`${wsid}\``];
        if (ws.handshakeRequestHeaders) {
            header.push("\n### Handshake Request Headers");
            for (const [key, value] of Object.entries(ws.handshakeRequestHeaders)) {
                header.push(`- ${key}: ${value}`);
            }
        }
        if (ws.handshakeResponseHeaders) {
            header.push("\n### Handshake Response Headers");
            header.push(
                `Status: ${ws.handshakeStatus} ${ws.handshakeStatusText ?? ""}`.trim(),
            );
            for (const [key, value] of Object.entries(ws.handshakeResponseHeaders)) {
                header.push(`- ${key}: ${value}`);
            }
        }
        if (ws.frameErrors.length > 0) {
            header.push("\n### Frame Errors");
            for (const error of ws.frameErrors.slice(-10)) {
                header.push(`- ${error}`);
            }
        }
        const frames = direction
            ? ws.frames.filter((frame) => frame.direction === direction)
            : ws.frames;
        if (frames.length === 0) {
            return `No messages found for WebSocket '${wsid}' (direction=${direction ?? "all"}).`;
        }
        const total = frames.length;
        const start = total - 1 - pageIdx * pageSize;
        const end = Math.max(-1, start - pageSize);
        if (start < 0) return `Page ${pageIdx} is out of bounds. Total messages: ${total}.`;
        const displayed: Array<[number, WebSocketFrame]> = [];
        for (let index = start; index > end; index -= 1) {
            displayed.push([index, frames[index]!]);
        }
        const lines = header;
        lines.push(
            `Showing page ${pageIdx} (${displayed.length} messages, ${total} total)\n`,
        );
        for (const [index, frame] of displayed) {
            lines.push(
                `### Frame ${index} | ${frame.direction === "sent" ? "⬆️ SENT" : "⬇️ RECV"} | Opcode: ${frame.opcode}`,
            );
            if (!frame.payloadData) {
                lines.push("*(Empty payload)*\n");
                continue;
            }
            if (showContent) {
                const isJson =
                    frame.payloadData.startsWith("{") ||
                    frame.payloadData.startsWith("[");
                lines.push(isJson ? "```json" : "```text");
                lines.push(
                    frame.payloadData.length > 1000
                        ? `${frame.payloadData.slice(0, 1000)}\n... (truncated)`
                        : frame.payloadData,
                );
                lines.push("```");
            } else {
                lines.push(
                    `*(Payload size: ${frame.payloadData.length} chars, use \`show_content=True\` to view)*\n`,
                );
            }
        }
        return lines.join("\n");
    }

    async sendCdpCommand(
        method: string,
        params?: Record<string, unknown>,
        appId?: string,
        sessionId?: string,
    ): Promise<string> {
        const app = await this.app(appId);
        await this.ensureSelectedTarget(app);
        const result = await app.cdp.send(
            method,
            params ?? {},
            this.sessionOf(app, sessionId),
        );
        return pretty(result);
    }
}
