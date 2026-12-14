"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerTargets = registerTargets;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerTargets(server, registry) {
    server.registerTool("list_miniapps", { description: "List the miniapps currently connected to WMPFDebugger." }, async () => (0, run_js_1.run)(() => registry.listMiniapps()));
    server.registerTool("list_targets", {
        description: "List CDP targets of one miniapp or all connected miniapps. " +
            "Targets belonging to other miniapps are hidden by default " +
            "(pass include_foreign to show them).",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            includeForeign: zod_1.z.boolean().optional(),
            include_foreign: zod_1.z.boolean().optional(),
        },
    }, async ({ appId, includeForeign, include_foreign }) => (0, run_js_1.run)(() => registry.listTargets(appId, includeForeign ?? include_foreign ?? false)));
    server.registerTool("switch_target", {
        description: "Select an AppService or WebView target of a miniapp for the following calls. " +
            "Attaching to a target of another miniapp is refused; switch that miniapp with appId instead.",
        inputSchema: {
            targetId: zod_1.z.string().optional(),
            target_id: zod_1.z.string().optional(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ targetId, target_id, appId }) => (0, run_js_1.run)(() => registry.switchTarget(targetId ?? target_id, appId)));
}
//# sourceMappingURL=targets.js.map