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
const plugin = {
    name: "miniapp-mcp",
    apiVersion: 1,
    async setup(pluginContext) {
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
            pluginContext.logger.info("MCP transport closed; shutting down WMPFDebugger");
            setTimeout(() => process.exit(0), 50);
        };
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
        await server?.close();
        await registry?.stop();
    },
};
exports.default = plugin;
//# sourceMappingURL=index.js.map