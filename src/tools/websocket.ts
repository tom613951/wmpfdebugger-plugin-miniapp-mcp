import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerWebsocket(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "get_websocket_messages",
            {
                description:
                    "List WebSocket connections, or recent frames of one connection.",
                inputSchema: {
                    appId: z.string().optional(),
                    wsid: z.string().optional(),
                    direction: z.string().optional(),
                    show_content: z.boolean().optional(),
                    page_size: z.number().optional(),
                    page_idx: z.number().optional(),
                },
            },
            async ({ appId, wsid, direction, show_content, page_size, page_idx }) =>
                run(() =>
                    registry.getWebsocketMessages(
                        appId,
                        wsid,
                        direction,
                        show_content,
                        page_size,
                        page_idx,
                    ),
                ),
        );

}