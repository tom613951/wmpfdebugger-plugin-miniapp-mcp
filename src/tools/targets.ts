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
                    "List CDP targets of one miniapp or all connected miniapps. " +
                    "Targets belonging to other miniapps are hidden by default " +
                    "(pass include_foreign to show them).",
                inputSchema: {
                    appId: z.string().optional(),
                    includeForeign: z.boolean().optional(),
                    include_foreign: z.boolean().optional(),
                },
            },
            async ({ appId, includeForeign, include_foreign }) =>
                run(() =>
                    registry.listTargets(
                        appId,
                        includeForeign ?? include_foreign ?? false,
                    ),
                ),
        );

        server.registerTool(
            "switch_target",
            {
                description:
                    "Select an AppService or WebView target of a miniapp for the following calls. " +
                    "Attaching to a target of another miniapp is refused; switch that miniapp with appId instead.",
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
