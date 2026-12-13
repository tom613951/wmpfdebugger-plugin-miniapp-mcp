"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerWebsocket = registerWebsocket;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerWebsocket(server, registry) {
    server.registerTool("get_websocket_messages", {
        description: "List WebSocket connections, or recent frames of one connection.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            wsid: zod_1.z.string().optional(),
            direction: zod_1.z.string().optional(),
            show_content: zod_1.z.boolean().optional(),
            page_size: zod_1.z.number().optional(),
            page_idx: zod_1.z.number().optional(),
        },
    }, async ({ appId, wsid, direction, show_content, page_size, page_idx }) => (0, run_js_1.run)(() => registry.getWebsocketMessages(appId, wsid, direction, show_content, page_size, page_idx)));
}
//# sourceMappingURL=websocket.js.map