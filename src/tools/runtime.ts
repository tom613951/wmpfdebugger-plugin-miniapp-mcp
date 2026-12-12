import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerRuntime(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "get_runtime_events",
            {
                description: "Read captured console, exception, or execution-context events.",
                inputSchema: {
                    appId: z.string().optional(),
                    event_type: z.string().optional(),
                    clear: z.boolean().optional(),
                    limit: z.number().optional(),
                },
            },
            async ({ appId, event_type, clear, limit }) =>
                run(() =>
                    registry.getRuntimeEvents(appId, event_type, clear, limit),
                ),
        );

        server.registerTool(
            "start_cpu_profile",
            {
                description: "Start V8 CPU profiling on the selected target.",
                inputSchema: {
                    appId: z.string().optional(),
                    sampling_interval: z.number().optional(),
                },
            },
            async ({ appId, sampling_interval }) =>
                run(() => registry.startCpuProfile(appId, sampling_interval)),
        );

        server.registerTool(
            "stop_cpu_profile",
            {
                description: "Stop V8 CPU profiling and summarize hot functions.",
                inputSchema: {
                    appId: z.string().optional(),
                    limit: z.number().optional(),
                    include_profile: z.boolean().optional(),
                },
            },
            async ({ appId, limit, include_profile }) =>
                run(() =>
                    registry.stopCpuProfile(appId, limit, include_profile),
                ),
        );

        server.registerTool(
            "precise_coverage",
            {
                description: "Start, take, or stop precise JavaScript coverage.",
                inputSchema: {
                    appId: z.string().optional(),
                    action: z.string().optional(),
                    reset: z.boolean().optional(),
                    limit: z.number().optional(),
                },
            },
            async ({ appId, action, reset, limit }) =>
                run(() =>
                    registry.preciseCoverage(appId, action ?? "start", reset, limit),
                ),
        );

}