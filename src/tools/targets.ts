import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerTargets(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "list_miniapps",
            { description: "List the miniapps currently connected to WMPFDebugger." },
            async () => run(() => registry.listMiniapps()),
        );

        server.registerTool(
            "list_targets",
            {
                description:
                    "List CDP targets of one miniapp or all connected miniapps.",
                inputSchema: { appId: z.string().optional() },
            },
            async ({ appId }) => run(() => registry.listTargets(appId)),
        );

        server.registerTool(
            "switch_target",
            {
                description:
                    "Select an AppService or WebView target of a miniapp for the following calls.",
                inputSchema: {
                    targetId: z.string().optional(),
                    target_id: z.string().optional(),
                    appId: z.string().optional(),
                },
            },
            async ({ targetId, target_id, appId }) =>
                run(() => registry.switchTarget(targetId ?? target_id!, appId)),
        );

}