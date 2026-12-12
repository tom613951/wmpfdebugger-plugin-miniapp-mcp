import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerEvaluate(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "evaluate_script",
            {
                description: "Evaluate JavaScript in the selected miniapp target.",
                inputSchema: {
                    expression: z.string(),
                    appId: z.string().optional(),
                    awaitPromise: z.boolean().optional(),
                    await_promise: z.boolean().optional(),
                    returnByValue: z.boolean().optional(),
                    return_by_value: z.boolean().optional(),
                    contextId: z.number().optional(),
                    context_id: z.number().optional(),
                    frameIndex: z.number().optional(),
                    frame_index: z.number().optional(),
                },
            },
            async ({
                expression,
                appId,
                awaitPromise,
                await_promise,
                returnByValue,
                return_by_value,
                contextId,
                context_id,
                frameIndex,
                frame_index,
            }) =>
                run(() =>
                    registry.evaluateScript(
                        expression,
                        appId,
                        awaitPromise ?? await_promise,
                        returnByValue ?? return_by_value,
                        contextId ?? context_id,
                        frameIndex ?? frame_index,
                    ),
                ),
        );

}