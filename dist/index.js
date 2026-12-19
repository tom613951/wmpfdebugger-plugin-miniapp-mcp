"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MiniappRegistry = void 0;
const mcp_js_1 = require("@modelcontextprotocol/sdk/server/mcp.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const registry_js_1 = require("./core/registry.js");
Object.defineProperty(exports, "MiniappRegistry", { enumerable: true, get: function () { return registry_js_1.MiniappRegistry; } });
const index_js_1 = require("./tools/index.js");
let registry;
let server;
let context;
let tearingDown = false;
let shutdownRequested = false;
let onStdinClosed;
const requestHostShutdown = (reason) => {
    if (tearingDown || shutdownRequested)
        return;
    shutdownRequested = true;
    context?.logger.info(`${reason}; shutting down WMPFDebugger`);
    if (process.listenerCount("SIGTERM") > 0) {
        process.emit("SIGTERM", "SIGTERM");
        return;
    }
    void (async () => {
        await plugin.teardown?.();
        process.exit(0);
    })();
};
const plugin = {
    name: "miniapp-mcp",
    apiVersion: 1,
    lazyAttach: true,
    async setup(pluginContext) {
        tearingDown = false;
        shutdownRequested = false;
        context = pluginContext;
        registry = new registry_js_1.MiniappRegistry(pluginContext);
        await registry.start();
        server = new mcp_js_1.McpServer({
            name: "@wmpfdebugger/miniapp-mcp",
            version: "0.1.0",
        });
        (0, index_js_1.registerTools)(server, registry);
        const transport = new stdio_js_1.StdioServerTransport();
        await server.connect(transport);
        const protocolOnClose = transport.onclose;
        transport.onclose = () => {
            protocolOnClose?.();
            requestHostShutdown("MCP transport closed");
        };
        onStdinClosed = () => requestHostShutdown("MCP stdin closed");
        process.stdin.once("end", onStdinClosed);
        process.stdin.once("close", onStdinClosed);
        if (process.stdin.readableEnded || process.stdin.destroyed) {
            requestHostShutdown("MCP stdin closed");
            return;
        }
        context.logger.info("MCP server listening on stdio");
    },
    async onMiniAppConnected(miniapp) {
        try {
            await registry?.addMiniApp(miniapp);
        }
        catch (error) {
            context?.logger.error("failed to open miniapp CDP connection:", error);
        }
    },
    async teardown() {
        tearingDown = true;
        if (onStdinClosed !== undefined) {
            process.stdin.off("end", onStdinClosed);
            process.stdin.off("close", onStdinClosed);
            onStdinClosed = undefined;
        }
        await server?.close();
        await registry?.stop();
    },
};
exports.default = plugin;
//# sourceMappingURL=index.js.map