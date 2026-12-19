import assert from "node:assert/strict";
import imported, { MiniappRegistry } from "../dist/index.js";

const plugin = imported?.default ?? imported;
assert.equal(plugin.lazyAttach, true, "plugin should advertise lazyAttach: true");

let attachCalls = 0;
let shouldFail = true;
const context = {
    version: "0.2.2",
    options: {},
    logger: { info() {}, error() {}, debug() {} },
    get wmpf() {
        return attachCalls > 0 && !shouldFail
            ? { pid: 1234, version: 26535 }
            : { pid: 0, version: 0 };
    },
    miniapps: [],
    async ensureAttached() {
        attachCalls += 1;
        if (shouldFail) {
            throw new Error("[frida] WeChatAppEx.exe process not found");
        }
        return { pid: 1234, version: 26535 };
    },
};

const registry = new MiniappRegistry(context);

// start() must not trigger Frida attach
await registry.start();
assert.equal(attachCalls, 0, "start() must not call ensureAttached");

// First tool call fails gracefully when WeChat is closed
await assert.rejects(
    () => registry.listMiniapps(),
    /WeChatAppEx\.exe process not found/,
);
assert.equal(attachCalls, 1);

// Retry succeeds once WeChat appears, returning [] until a miniapp opens
shouldFail = false;
const apps = JSON.parse(await registry.listMiniapps());
assert.deepEqual(apps, []);
assert.equal(attachCalls, 2);

// Concurrent addMiniApp / refreshApps must open only one CDP connection
let connectCalls = 0;
let closedConnections = 0;
const makeFakeMiniApp = (id, delayMs = 20) => ({
    id,
    appId: "wxtest",
    target: { targetId: "t1", type: "page", title: "Idx", url: "https://servicewechat.com/wxtest/1/page-frame.html" },
    closed: false,
    onClose() { return { dispose() {} }; },
    async connect() {
        connectCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return {
            closed: false,
            async send(method) {
                if (method === "Target.getTargets") return { targetInfos: [] };
                return {};
            },
            onEvent() { return { dispose() {} }; },
            onClose() { return { dispose() {} }; },
            close() { closedConnections += 1; },
        };
    },
});

const raceApp = makeFakeMiniApp("race-1");
const raceRegistry = new MiniappRegistry({
    version: "0.2.2",
    options: {},
    logger: { info() {}, error() {}, debug() {} },
    wmpf: { pid: 1234, version: 26535 },
    miniapps: [raceApp],
});
await Promise.all([
    raceRegistry.listMiniapps(),
    raceRegistry.listMiniapps(),
    raceRegistry.listMiniapps(),
]);
assert.equal(connectCalls, 1, "concurrent addMiniApp must deduplicate connect()");
assert.equal(raceRegistry.apps.size, 1);
await raceRegistry.stop();
assert.equal(closedConnections, 1);

// stop() while connect() is in flight closes late connection instead of registering
connectCalls = 0;
closedConnections = 0;
const lateApp = makeFakeMiniApp("late-1", 40);
const lateRegistry = new MiniappRegistry({
    version: "0.2.2",
    options: {},
    logger: { info() {}, error() {}, debug() {} },
    wmpf: { pid: 1234, version: 26535 },
    miniapps: [lateApp],
});
const inFlight = lateRegistry.addMiniApp(lateApp);
await lateRegistry.stop();
await inFlight;
assert.equal(connectCalls, 1);
assert.equal(closedConnections, 1);
assert.equal(lateRegistry.apps.size, 0);

// Works without ensureAttached (older WMPFDebugger compatibility)
const legacyRegistry = new MiniappRegistry({
    version: "0.2.2",
    options: {},
    logger: { info() {}, error() {}, debug() {} },
    wmpf: { pid: 999, version: 26535 },
    miniapps: [],
});
await legacyRegistry.start();
assert.deepEqual(JSON.parse(await legacyRegistry.listMiniapps()), []);

console.log("lazy-attach: PASS");