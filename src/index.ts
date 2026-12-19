import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import type { MiniApp } from "@wmpfdebugger/plugin-api";

import { MiniappRegistry } from "./core/registry.js";
import type { LazyPlugin, LazyPluginContext } from "./core/types.js";
import { registerTools } from "./tools/index.js";

let registry: MiniappRegistry | undefined;
let server: McpServer | undefined;
let context: LazyPluginContext | undefined;
let tearingDown = false;
let shutdownRequested = false;
let onStdinClosed: (() => void) | undefined;

const requestHostShutdown = (reason: string): void => {
    if (tearingDown || shutdownRequested) return;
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

const plugin: LazyPlugin = {
    name: "miniapp-mcp",
    apiVersion: 1,
    lazyAttach: true,

    async setup(pluginContext) {
        tearingDown = false;
        shutdownRequested = false;
        context = pluginContext;
        registry = new MiniappRegistry(pluginContext);
        await registry.start();

        server = new McpServer({
            name: "@wmpfdebugger/miniapp-mcp",
            version: "0.1.0",
        });
        registerTools(server, registry);
        const transport = new StdioServerTransport();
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

    async onMiniAppConnected(miniapp: MiniApp) {
        try {
            await registry?.addMiniApp(miniapp);
        } catch (error) {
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

export default plugin;
export { MiniappRegistry };