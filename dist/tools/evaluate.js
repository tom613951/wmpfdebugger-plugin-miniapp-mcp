"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerEvaluate = registerEvaluate;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerEvaluate(server, registry) {
    server.registerTool("evaluate_script", {
        description: "Evaluate JavaScript in the selected miniapp target.",
        inputSchema: {
            expression: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            awaitPromise: zod_1.z.boolean().optional(),
            await_promise: zod_1.z.boolean().optional(),
            returnByValue: zod_1.z.boolean().optional(),
            return_by_value: zod_1.z.boolean().optional(),
            contextId: zod_1.z.number().optional(),
            context_id: zod_1.z.number().optional(),
            frameIndex: zod_1.z.number().optional(),
            frame_index: zod_1.z.number().optional(),
        },
    }, async ({ expression, appId, awaitPromise, await_promise, returnByValue, return_by_value, contextId, context_id, frameIndex, frame_index, }) => (0, run_js_1.run)(() => registry.evaluateScript(expression, appId, awaitPromise ?? await_promise, returnByValue ?? return_by_value, contextId ?? context_id, frameIndex ?? frame_index)));
}
//# sourceMappingURL=evaluate.js.map