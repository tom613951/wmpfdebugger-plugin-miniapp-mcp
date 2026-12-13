import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import type { MiniApp, Plugin, PluginContext } from "@wmpfdebugger/plugin-api";

import { MiniappRegistry } from "./core/registry.js";
import { registerTools } from "./tools/index.js";

let registry: MiniappRegistry | undefined;
let server: McpServer | undefined;
let context: PluginContext | undefined;

const plugin: Plugin = {
    name: "miniapp-mcp",
    apiVersion: 1,

    async setup(pluginContext) {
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
            pluginContext.logger.info(
                "MCP transport closed; shutting down WMPFDebugger",
            );
            setTimeout(() => process.exit(0), 50);
        };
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
        await server?.close();
        await registry?.stop();
    },
};

export default plugin;
export { MiniappRegistry };
