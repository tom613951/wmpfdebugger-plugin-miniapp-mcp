"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDebugger = registerDebugger;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerDebugger(server, registry) {
    server.registerTool("break_on_xhr", {
        description: "Set a DOMDebugger XHR breakpoint for URLs containing a string.",
        inputSchema: {
            url: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ url, appId }) => (0, run_js_1.run)(() => registry.setXhrBreakpoint(appId, url)));
    server.registerTool("resume_execution", {
        description: "Resume a paused debugger.",
        inputSchema: { appId: zod_1.z.string().optional() },
    }, async ({ appId }) => (0, run_js_1.run)(() => registry.resumeExecution(appId)));
    server.registerTool("get_paused_info", {
        description: "Inspect the paused call stack and scope variables.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            include_scopes: zod_1.z.boolean().optional(),
            max_scope_depth: zod_1.z.number().optional(),
            frame_index: zod_1.z.number().optional(),
        },
    }, async ({ appId, include_scopes, max_scope_depth, frame_index, }) => (0, run_js_1.run)(() => registry.getPausedInfo(appId, include_scopes, max_scope_depth, frame_index)));
    server.registerTool("set_breakpoint_on_text", {
        description: "Search scripts for text and set a code breakpoint on the first match.",
        inputSchema: {
            text: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            case_sensitive: zod_1.z.boolean().optional(),
            condition: zod_1.z.string().optional(),
        },
    }, async ({ text, appId, case_sensitive, condition }) => (0, run_js_1.run)(() => registry.setBreakpointOnText(appId, text, case_sensitive, condition)));
    server.registerTool("remove_breakpoints", {
        description: "Remove code, XHR, or event-listener breakpoints.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            breakpoint_id: zod_1.z.string().optional(),
            xhr_url: zod_1.z.string().optional(),
            clear_all: zod_1.z.boolean().optional(),
        },
    }, async ({ appId, breakpoint_id, xhr_url, clear_all }) => (0, run_js_1.run)(() => registry.removeBreakpoints(appId, breakpoint_id, xhr_url, clear_all)));
    server.registerTool("list_breakpoints", {
        description: "List XHR, code, and event-listener breakpoints.",
        inputSchema: { appId: zod_1.z.string().optional() },
    }, async ({ appId }) => (0, run_js_1.run)(() => registry.listBreakpoints(appId)));
    server.registerTool("set_event_listener_breakpoint", {
        description: "Pause when a DOM event is dispatched.",
        inputSchema: {
            event_name: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            target_name: zod_1.z.string().optional(),
        },
    }, async ({ event_name, appId, target_name }) => (0, run_js_1.run)(() => registry.setEventListenerBreakpoint(appId, event_name, target_name)));
    server.registerTool("remove_event_listener_breakpoint", {
        description: "Remove a DOM event-listener breakpoint.",
        inputSchema: {
            event_name: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            target_name: zod_1.z.string().optional(),
        },
    }, async ({ event_name, appId, target_name }) => (0, run_js_1.run)(() => registry.removeEventListenerBreakpoint(appId, event_name, target_name)));
    server.registerTool("step", {
        description: "Step over, into, or out when execution is paused.",
        inputSchema: {
            action: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
        },
    }, async ({ action, appId }) => (0, run_js_1.run)(() => registry.step(appId, action)));
}
//# sourceMappingURL=debugger.js.map