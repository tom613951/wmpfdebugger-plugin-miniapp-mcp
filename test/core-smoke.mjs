import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import path from "node:path";
import { readFile, unlink } from "node:fs/promises";
import { MiniappRegistry } from "../dist/index.js";

let eventListener;
let lastEvalParams;
const emit = (event) => eventListener?.(event);

const cdp = {
    closed: false,
    async send(method, params, sessionId) {
        switch (method) {
            case "Target.getTargets":
                return {
                    targetInfos: [
                        {
                            targetId: "t-page",
                            type: "page",
                            title: "AppIndex",
                            url: "https://servicewechat.com/wx123/1/page-frame.html",
                        },
                        {
                            targetId: "t-app",
                            type: "page",
                            title: "AppService",
                            url: "https://servicewechat.com/wx123/1/appservice.html",
                        },
                        {
                            targetId: "t-foreign",
                            type: "page",
                            title: "AppIndex",
                            url: "https://servicewechat.com/wx999/1/page-frame.html",
                        },
                    ],
                };
            case "Target.attachToTarget":
                return { sessionId: "s-app" };
            case "Runtime.evaluate":
                lastEvalParams = params;
                if (String(params?.expression ?? "").includes("typeof getApp")) {
                    return { result: { value: params?.contextId === 4 } };
                }
                return { result: { type: "number", value: 2 } };
            case "Runtime.enable":
                emit({
                    method: "Runtime.consoleAPICalled",
                    params: { type: "log", args: [{ value: "hello" }] },
                    sessionId,
                });
                emit({
                    method: "Runtime.executionContextCreated",
                    params: { context: { id: 1, origin: "render" } },
                    sessionId,
                });
                emit({
                    method: "Runtime.executionContextCreated",
                    params: { context: { id: 4, origin: "appservice" } },
                    sessionId,
                });
                return {};
            case "Runtime.getProperties":
                return {
                    result: [
                        { name: "x", value: { type: "number", value: 42 } },
                        { name: "__proto__", value: { type: "object" } },
                    ],
                };
            case "Network.enable":
                emit({
                    method: "Network.requestWillBeSent",
                    params: {
                        requestId: "r1",
                        request: { url: "https://api.example.com/x", method: "POST" },
                        type: "XHR",
                        initiator: { type: "script" },
                    },
                    sessionId,
                });
                return {};
            case "Network.getResponseBody":
                return { body: "ok", base64Encoded: false };
            case "Network.getRequestPostData":
                return { postData: "a=1" };
            case "DOMDebugger.setXHRBreakpoint":
            case "DOMDebugger.removeXHRBreakpoint":
            case "DOMDebugger.setEventListenerBreakpoint":
            case "DOMDebugger.removeEventListenerBreakpoint":
                return {};
            case "Network.getResponseBody":
                return { body: "ok", base64Encoded: false };
            case "Network.getRequestPostData":
                return { postData: "a=1" };
            case "Debugger.enable":
                emit({
                    method: "Debugger.scriptParsed",
                    params: {
                        scriptId: "s1",
                        url: "https://servicewechat.com/wx123/1/app-service.js",
                    },
                    sessionId,
                });
                return {};
            case "Debugger.getScriptSource":
                return { scriptSource: "var password = 1;\nvar b = 2;" };
            case "Debugger.searchInContent":
                return {
                    result: [
                        {
                            lineNumber: 0,
                            lineContent: "var password = 1;",
                        },
                    ],
                };
            case "Debugger.setBreakpointByUrl":
                return { breakpointId: "bp1", locations: [] };
            case "Debugger.removeBreakpoint":
                return {};
            case "Debugger.stepOver":
            case "Debugger.stepInto":
            case "Debugger.stepOut":
                setTimeout(() => {
                    emit({
                        method: "Debugger.paused",
                        params: {
                            callFrames: [
                                {
                                    callFrameId: "cf1",
                                    functionName: "foo",
                                    location: {
                                        scriptId: "s1",
                                        lineNumber: 0,
                                        columnNumber: 0,
                                    },
                                    url: "https://servicewechat.com/wx123/1/app-service.js",
                                    scopeChain: [
                                        {
                                            type: "local",
                                            name: "local",
                                            object: { objectId: "o1" },
                                        },
                                    ],
                                    this: {},
                                },
                            ],
                            hitBreakpoints: ["bp1"],
                        },
                        sessionId,
                    });
                }, 10);
                return {};
            case "Debugger.resume":
                emit({ method: "Debugger.resumed", params: {}, sessionId });
                return {};
            case "Profiler.enable":
            case "Profiler.start":
            case "Profiler.startPreciseCoverage":
            case "Profiler.stopPreciseCoverage":
                return {};
            case "Profiler.stop":
                return {
                    profile: {
                        nodes: [
                            {
                                id: 1,
                                hitCount: 2,
                                callFrame: {
                                    functionName: "hot",
                                    url: "https://servicewechat.com/wx123/1/app-service.js",
                                },
                            },
                        ],
                        samples: [1, 1],
                    },
                };
            case "Profiler.takePreciseCoverage":
                return {
                    result: [
                        {
                            scriptId: "s1",
                            url: "https://servicewechat.com/wx123/1/app-service.js",
                            functions: [{}, {}],
                        },
                    ],
                };
            default:
                return {};
        }
    },
    onEvent(listener) {
        eventListener = listener;
        return { dispose() {} };
    },
    onClose() {
        return { dispose() {} };
    },
    close() {},
};

const miniapp = {
    id: "m1",
    appId: "wx123",
    target: {
        targetId: "t-page",
        type: "page",
        title: "AppIndex",
        url: "https://servicewechat.com/wx123/1/page-frame.html",
    },
    closed: false,
    async connect() {
        return cdp;
    },
    onClose() {
        return { dispose() {} };
    },
};

const context = {
    version: "0.2.0",
    options: {},
    logger: { info() {}, error() {}, debug() {} },
    wmpf: { pid: 1, version: 26535 },
    miniapps: [miniapp],
};

const mcp = new MiniappRegistry(context);
await mcp.addMiniApp(miniapp);

const miniApps = JSON.parse(await mcp.listMiniapps());
assert.equal(miniApps.length, 1);
assert.equal(miniApps[0].appId, "wx123");

const targets = JSON.parse(await mcp.listTargets());
assert.equal(targets[0].targets.length, 2);
assert.equal(
    targets[0].targets.some((target) => target.targetId === "t-foreign"),
    false,
);

const targetsWithForeign = JSON.parse(await mcp.listTargets(undefined, true));
assert.equal(targetsWithForeign[0].targets.length, 3);
assert.equal(
    targetsWithForeign[0].targets.find((target) => target.targetId === "t-foreign")
        .foreign,
    true,
);
await assert.rejects(() => mcp.switchTarget("t-foreign"));

await mcp.switchTarget("t-app");
const evaluated = JSON.parse(await mcp.evaluateScript("1 + 1"));
assert.equal(evaluated.result.value, 2);
assert.equal(lastEvalParams.contextId, 4);

const requestPage = JSON.parse(await mcp.listNetworkRequests(undefined, 0));
assert.equal(requestPage.requests.length, 1);
assert.equal(requestPage.requests[0].url, "https://api.example.com/x");
const initiator = JSON.parse(await mcp.getRequestInitiator("r1"));
assert.equal(initiator.type, "script");

const scripts = JSON.parse(await mcp.listScripts(undefined));
assert.equal(scripts.length, 1);
assert.equal(scripts[0].scriptId, "s1");

const searched = await mcp.searchInSources(
    undefined,
    "password",
    false,
    false,
);
assert.match(searched, /password/);

const savedPath = path.join(tmpdir(), `miniapp-mcp-smoke-${process.pid}.js`);
const saved = await mcp.saveScriptSource(savedPath, undefined, "s1");
assert.match(saved, /Saved script source/);
assert.match(await readFile(savedPath, "utf8"), /password/);
await unlink(savedPath);

const breakpoint = await mcp.setBreakpointOnText(undefined, "password");
assert.match(breakpoint, /Breakpoint set/);
assert.match(await mcp.listBreakpoints(undefined), /password|app-service|\[ID: bp1\]/);

await mcp.setXhrBreakpoint(undefined, "/api/");
assert.match(await mcp.listBreakpoints(undefined), /\/api\//);
await mcp.removeBreakpoints(undefined, "bp1", "/api/", false);

emit({
    method: "Debugger.paused",
    params: {
        callFrames: [
            {
                callFrameId: "cf1",
                functionName: "foo",
                location: { scriptId: "s1", lineNumber: 0, columnNumber: 0 },
                url: "https://servicewechat.com/wx123/1/app-service.js",
                scopeChain: [
                    { type: "local", name: "local", object: { objectId: "o1" } },
                ],
                this: {},
            },
        ],
        hitBreakpoints: ["bp1"],
    },
    sessionId: "s-app",
});
const pausedInfo = await mcp.getPausedInfo(undefined, true, 2);
assert.match(pausedInfo, /foo/);
assert.match(pausedInfo, /x: 42/);
const stepResult = await mcp.step(undefined, "over");
assert.match(stepResult, /Paused after step over/);
assert.match(await mcp.resumeExecution(undefined), /resumed/);

const runtime = JSON.parse(
    await mcp.getRuntimeEvents(undefined, "console", false, 10),
);
assert.equal(runtime.count, 1);

const cpu = JSON.parse(await mcp.stopCpuProfile(undefined, 10, false));
assert.equal(cpu.hot_functions[0].functionName, "hot");

const coverage = JSON.parse(
    await mcp.preciseCoverage(undefined, "take", false, 10),
);
assert.equal(coverage.scripts[0].functions, 2);

emit({
    method: "Network.webSocketCreated",
    params: { requestId: "ws1", url: "wss://example.com/socket" },
    sessionId: "s-app",
});
emit({
    method: "Network.webSocketFrameSent",
    params: {
        requestId: "ws1",
        response: { opcode: 1, payloadData: '{"hello":1}' },
    },
    sessionId: "s-app",
});
const ws = await mcp.getWebsocketMessages(undefined, "ws1", undefined, true, 10, 0);
assert.match(ws, /example\.com\/socket|hello/);

console.log("core-smoke: PASS");
