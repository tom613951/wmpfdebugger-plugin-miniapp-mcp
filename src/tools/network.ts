import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerNetwork(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "list_network_requests",
            {
                description:
                    "Enable Network on the selected target, wait briefly, and list XHR/Fetch requests.",
                inputSchema: {
                    appId: z.string().optional(),
                    endpoint: z.string().optional(),
                    reqid: z.string().optional(),
                    page_size: z.number().optional(),
                    pageSize: z.number().optional(),
                    page_idx: z.number().optional(),
                    pageIdx: z.number().optional(),
                    resource_types: z.array(z.string()).optional(),
                    resourceTypes: z.array(z.string()).optional(),
                    url_filter: z.string().optional(),
                    urlFilter: z.string().optional(),
                    include_preserved_requests: z.boolean().optional(),
                    wait_ms: z.number().optional(),
                    waitMs: z.number().optional(),
                    limit: z.number().optional(),
                    clear_existing: z.boolean().optional(),
                    clearExisting: z.boolean().optional(),
                },
            },
            async ({
                appId,
                endpoint,
                reqid,
                page_size,
                pageSize,
                page_idx,
                pageIdx,
                resource_types,
                resourceTypes,
                url_filter,
                urlFilter,
                wait_ms,
                waitMs,
                limit,
                clear_existing,
                clearExisting,
            }) => {
                const endpointApp = endpoint?.match(
                    /127\.0\.0\.1:\d+\/([^/?#]+)/,
                )?.[1];
                return run(() =>
                    registry.listNetworkRequests(
                        appId ??
                            (endpointApp
                                ? decodeURIComponent(endpointApp)
                                : undefined),
                        waitMs ?? wait_ms,
                        pageSize ?? limit ?? page_size,
                        pageIdx ?? page_idx,
                        urlFilter ?? url_filter,
                        resourceTypes ?? resource_types,
                        reqid,
                        clearExisting ?? clear_existing,
                    ),
                );
            },
        );

        server.registerTool(
            "get_response_body",
            {
                description: "Read the response body of a captured request.",
                inputSchema: {
                    requestId: z.string().optional(),
                    request_id: z.string().optional(),
                    appId: z.string().optional(),
                },
            },
            async ({ requestId, request_id, appId }) =>
                run(() => registry.getResponseBody(requestId ?? request_id!, appId)),
        );

        server.registerTool(
            "get_request_post_data",
            {
                description: "Read the POST body of a captured request.",
                inputSchema: {
                    requestId: z.string().optional(),
                    request_id: z.string().optional(),
                    max_size: z.number().optional(),
                    appId: z.string().optional(),
                },
            },
            async ({ requestId, request_id, appId }) =>
                run(() => registry.getRequestPostData(requestId ?? request_id!, appId)),
        );

        server.registerTool(
            "get_request_initiator",
            {
                description: "Read the initiator call stack of a captured request.",
                inputSchema: {
                    requestId: z.string().optional(),
                    request_id: z.string().optional(),
                    appId: z.string().optional(),
                },
            },
            async ({ requestId, request_id, appId }) =>
                run(() => registry.getRequestInitiator(requestId ?? request_id!, appId)),
        );

}