import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerDebugger(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "break_on_xhr",
            {
                description: "Set a DOMDebugger XHR breakpoint for URLs containing a string.",
                inputSchema: {
                    url: z.string(),
                    appId: z.string().optional(),
                },
            },
            async ({ url, appId }) =>
                run(() => registry.setXhrBreakpoint(appId, url)),
        );

        server.registerTool(
            "resume_execution",
            {
                description: "Resume a paused debugger.",
                inputSchema: { appId: z.string().optional() },
            },
            async ({ appId }) => run(() => registry.resumeExecution(appId)),
        );

        server.registerTool(
            "get_paused_info",
            {
                description: "Inspect the paused call stack and scope variables.",
                inputSchema: {
                    appId: z.string().optional(),
                    include_scopes: z.boolean().optional(),
                    max_scope_depth: z.number().optional(),
                    frame_index: z.number().optional(),
                },
            },
            async ({
                appId,
                include_scopes,
                max_scope_depth,
                frame_index,
            }) =>
                run(() =>
                    registry.getPausedInfo(
                        appId,
                        include_scopes,
                        max_scope_depth,
                        frame_index,
                    ),
                ),
        );

        server.registerTool(
            "set_breakpoint_on_text",
            {
                description: "Search scripts for text and set a code breakpoint on the first match.",
                inputSchema: {
                    text: z.string(),
                    appId: z.string().optional(),
                    case_sensitive: z.boolean().optional(),
                    condition: z.string().optional(),
                },
            },
            async ({ text, appId, case_sensitive, condition }) =>
                run(() =>
                    registry.setBreakpointOnText(
                        appId,
                        text,
                        case_sensitive,
                        condition,
                    ),
                ),
        );

        server.registerTool(
            "remove_breakpoints",
            {
                description: "Remove code, XHR, or event-listener breakpoints.",
                inputSchema: {
                    appId: z.string().optional(),
                    breakpoint_id: z.string().optional(),
                    xhr_url: z.string().optional(),
                    clear_all: z.boolean().optional(),
                },
            },
            async ({ appId, breakpoint_id, xhr_url, clear_all }) =>
                run(() =>
                    registry.removeBreakpoints(
                        appId,
                        breakpoint_id,
                        xhr_url,
                        clear_all,
                    ),
                ),
        );

        server.registerTool(
            "list_breakpoints",
            {
                description: "List XHR, code, and event-listener breakpoints.",
                inputSchema: { appId: z.string().optional() },
            },
            async ({ appId }) => run(() => registry.listBreakpoints(appId)),
        );

        server.registerTool(
            "set_event_listener_breakpoint",
            {
                description: "Pause when a DOM event is dispatched.",
                inputSchema: {
                    event_name: z.string(),
                    appId: z.string().optional(),
                    target_name: z.string().optional(),
                },
            },
            async ({ event_name, appId, target_name }) =>
                run(() =>
                    registry.setEventListenerBreakpoint(appId, event_name, target_name),
                ),
        );

        server.registerTool(
            "remove_event_listener_breakpoint",
            {
                description: "Remove a DOM event-listener breakpoint.",
                inputSchema: {
                    event_name: z.string(),
                    appId: z.string().optional(),
                    target_name: z.string().optional(),
                },
            },
            async ({ event_name, appId, target_name }) =>
                run(() =>
                    registry.removeEventListenerBreakpoint(
                        appId,
                        event_name,
                        target_name,
                    ),
                ),
        );

        server.registerTool(
            "step",
            {
                description: "Step over, into, or out when execution is paused.",
                inputSchema: {
                    action: z.string(),
                    appId: z.string().optional(),
                },
            },
            async ({ action, appId }) => run(() => registry.step(appId, action)),
        );

}