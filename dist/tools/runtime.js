"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerRuntime = registerRuntime;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerRuntime(server, registry) {
    server.registerTool("get_runtime_events", {
        description: "Read captured console, exception, or execution-context events.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            event_type: zod_1.z.string().optional(),
            clear: zod_1.z.boolean().optional(),
            limit: zod_1.z.number().optional(),
        },
    }, async ({ appId, event_type, clear, limit }) => (0, run_js_1.run)(() => registry.getRuntimeEvents(appId, event_type, clear, limit)));
    server.registerTool("start_cpu_profile", {
        description: "Start V8 CPU profiling on the selected target.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            sampling_interval: zod_1.z.number().optional(),
        },
    }, async ({ appId, sampling_interval }) => (0, run_js_1.run)(() => registry.startCpuProfile(appId, sampling_interval)));
    server.registerTool("stop_cpu_profile", {
        description: "Stop V8 CPU profiling and summarize hot functions.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            limit: zod_1.z.number().optional(),
            include_profile: zod_1.z.boolean().optional(),
        },
    }, async ({ appId, limit, include_profile }) => (0, run_js_1.run)(() => registry.stopCpuProfile(appId, limit, include_profile)));
    server.registerTool("precise_coverage", {
        description: "Start, take, or stop precise JavaScript coverage.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            action: zod_1.z.string().optional(),
            reset: zod_1.z.boolean().optional(),
            limit: zod_1.z.number().optional(),
        },
    }, async ({ appId, action, reset, limit }) => (0, run_js_1.run)(() => registry.preciseCoverage(appId, action ?? "start", reset, limit)));
}
//# sourceMappingURL=runtime.js.map