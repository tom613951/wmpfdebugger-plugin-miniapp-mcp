"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCdp = registerCdp;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerCdp(server, registry) {
    server.registerTool("send_cdp_command", {
        description: "Send an arbitrary CDP command to the selected miniapp target.",
        inputSchema: {
            method: zod_1.z.string(),
            params: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
            appId: zod_1.z.string().optional(),
            sessionId: zod_1.z.string().optional(),
        },
    }, async ({ method, params, appId, sessionId }) => (0, run_js_1.run)(() => registry.sendCdpCommand(method, params, appId, sessionId)));
}
//# sourceMappingURL=cdp.js.map