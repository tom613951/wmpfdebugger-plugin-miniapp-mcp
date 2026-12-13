"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerNetwork = registerNetwork;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerNetwork(server, registry) {
    server.registerTool("list_network_requests", {
        description: "Enable Network on the selected target, wait briefly, and list XHR/Fetch requests.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            endpoint: zod_1.z.string().optional(),
            reqid: zod_1.z.string().optional(),
            page_size: zod_1.z.number().optional(),
            pageSize: zod_1.z.number().optional(),
            page_idx: zod_1.z.number().optional(),
            pageIdx: zod_1.z.number().optional(),
            resource_types: zod_1.z.array(zod_1.z.string()).optional(),
            resourceTypes: zod_1.z.array(zod_1.z.string()).optional(),
            url_filter: zod_1.z.string().optional(),
            urlFilter: zod_1.z.string().optional(),
            include_preserved_requests: zod_1.z.boolean().optional(),
            wait_ms: zod_1.z.number().optional(),
            waitMs: zod_1.z.number().optional(),
            limit: zod_1.z.number().optional(),
            clear_existing: zod_1.z.boolean().optional(),
            clearExisting: zod_1.z.boolean().optional(),
        },
    }, async ({ appId, endpoint, reqid, page_size, pageSize, page_idx, pageIdx, resource_types, resourceTypes, url_filter, urlFilter, wait_ms, waitMs, limit, clear_existing, clearExisting, }) => {
        const endpointApp = endpoint?.match(/127\.0\.0\.1:\d+\/([^/?#]+)/)?.[1];
        return (0, run_js_1.run)(() => registry.listNetworkRequests(appId ??
            (endpointApp
                ? decodeURIComponent(endpointApp)
                : undefined), waitMs ?? wait_ms, pageSize ?? limit ?? page_size, pageIdx ?? page_idx, urlFilter ?? url_filter, resourceTypes ?? resource_types, reqid, clearExisting ?? clear_existing));
    });
    server.registerTool("get_response_body", {
        description: "Read the response body of a captured request.",
        inputSchema: {
            requestId: zod_1.z.string().optional(),
            request_id: zod_1.z.string().optional(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ requestId, request_id, appId }) => (0, run_js_1.run)(() => registry.getResponseBody(requestId ?? request_id, appId)));
    server.registerTool("get_request_post_data", {
        description: "Read the POST body of a captured request.",
        inputSchema: {
            requestId: zod_1.z.string().optional(),
            request_id: zod_1.z.string().optional(),
            max_size: zod_1.z.number().optional(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ requestId, request_id, appId }) => (0, run_js_1.run)(() => registry.getRequestPostData(requestId ?? request_id, appId)));
    server.registerTool("get_request_initiator", {
        description: "Read the initiator call stack of a captured request.",
        inputSchema: {
            requestId: zod_1.z.string().optional(),
            request_id: zod_1.z.string().optional(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ requestId, request_id, appId }) => (0, run_js_1.run)(() => registry.getRequestInitiator(requestId ?? request_id, appId)));
}
//# sourceMappingURL=network.js.map