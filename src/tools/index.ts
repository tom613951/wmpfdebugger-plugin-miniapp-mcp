import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { MiniappRegistry } from "../core/registry.js";
import { registerCdp } from "./cdp.js";
import { registerDebugger } from "./debugger.js";
import { registerEvaluate } from "./evaluate.js";
import { registerNetwork } from "./network.js";
import { registerRuntime } from "./runtime.js";
import { registerScripts } from "./scripts.js";
import { registerTargets } from "./targets.js";
import { registerWebsocket } from "./websocket.js";

export function registerTools(server: McpServer, registry: MiniappRegistry): void {
    registerTargets(server, registry);
    registerEvaluate(server, registry);
    registerNetwork(server, registry);
    registerScripts(server, registry);
    registerWebsocket(server, registry);
    registerDebugger(server, registry);
    registerRuntime(server, registry);
    registerCdp(server, registry);
}