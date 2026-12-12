import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { MiniappRegistry } from "../core/registry.js";
import { run } from "./run.js";

export function registerScripts(server: McpServer, registry: MiniappRegistry): void {
        server.registerTool(
            "list_scripts",
            {
                description: "List scripts parsed by the selected miniapp target.",
                inputSchema: {
                    appId: z.string().optional(),
                    urlFilter: z.string().optional(),
                    url_filter: z.string().optional(),
                },
            },
            async ({ appId, urlFilter, url_filter }) =>
                run(() => registry.listScripts(appId, urlFilter ?? url_filter)),
        );

        server.registerTool(
            "get_script_source",
            {
                description: "Read a script's source by scriptId or URL.",
                inputSchema: {
                    appId: z.string().optional(),
                    scriptId: z.string().optional(),
                    script_id: z.string().optional(),
                    url: z.string().optional(),
                    startLine: z.number().optional(),
                    start_line: z.number().optional(),
                    endLine: z.number().optional(),
                    end_line: z.number().optional(),
                    offset: z.number().optional(),
                    length: z.number().optional(),
                },
            },
            async ({
                appId,
                scriptId,
                script_id,
                url,
                startLine,
                start_line,
                endLine,
                end_line,
                offset,
                length,
            }) =>
                run(() =>
                    registry.getScriptSource(
                        appId,
                        scriptId ?? script_id,
                        url,
                        startLine ?? start_line,
                        endLine ?? end_line,
                        offset,
                        length,
                    ),
                ),
        );

        server.registerTool(
            "save_script_source",
            {
                description: "Save a script source to a local file.",
                inputSchema: {
                    file_path: z.string(),
                    appId: z.string().optional(),
                    script_id: z.string().optional(),
                    scriptId: z.string().optional(),
                    url: z.string().optional(),
                },
            },
            async ({ file_path, appId, script_id, scriptId, url }) =>
                run(() =>
                    registry.saveScriptSource(
                        file_path,
                        appId,
                        script_id ?? scriptId,
                        url,
                    ),
                ),
        );

        server.registerTool(
            "search_in_sources",
            {
                description: "Search loaded scripts for a string or regular expression.",
                inputSchema: {
                    query: z.string(),
                    appId: z.string().optional(),
                    case_sensitive: z.boolean().optional(),
                    is_regex: z.boolean().optional(),
                    max_results: z.number().optional(),
                    max_line_length: z.number().optional(),
                    exclude_minified: z.boolean().optional(),
                    url_filter: z.string().optional(),
                },
            },
            async ({
                query,
                appId,
                case_sensitive,
                is_regex,
                max_results,
                max_line_length,
                exclude_minified,
                url_filter,
            }) =>
                run(() =>
                    registry.searchInSources(
                        appId,
                        query,
                        case_sensitive,
                        is_regex,
                        max_results,
                        max_line_length,
                        exclude_minified,
                        url_filter,
                    ),
                ),
        );

}