import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerCdp(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "send_cdp_command",
            {
                description:
                    "Send an arbitrary CDP command to the selected miniapp target.",
                inputSchema: {
                    method: z.string(),
                    params: z.record(z.string(), z.unknown()).optional(),
                    appId: z.string().optional(),
                    sessionId: z.string().optional(),
                },
            },
            async ({ method, params, appId, sessionId }) =>
                run(() => registry.sendCdpCommand(method, params, appId, sessionId)),
        );
}
