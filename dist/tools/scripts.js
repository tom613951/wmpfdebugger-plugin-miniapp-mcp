"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerScripts = registerScripts;
const zod_1 = require("zod");
const run_js_1 = require("./run.js");
function registerScripts(server, registry) {
    server.registerTool("list_scripts", {
        description: "List scripts parsed by the selected miniapp target.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            urlFilter: zod_1.z.string().optional(),
            url_filter: zod_1.z.string().optional(),
        },
    }, async ({ appId, urlFilter, url_filter }) => (0, run_js_1.run)(() => registry.listScripts(appId, urlFilter ?? url_filter)));
    server.registerTool("get_script_source", {
        description: "Read a script's source by scriptId or URL.",
        inputSchema: {
            appId: zod_1.z.string().optional(),
            scriptId: zod_1.z.string().optional(),
            script_id: zod_1.z.string().optional(),
            url: zod_1.z.string().optional(),
            startLine: zod_1.z.number().optional(),
            start_line: zod_1.z.number().optional(),
            endLine: zod_1.z.number().optional(),
            end_line: zod_1.z.number().optional(),
            offset: zod_1.z.number().optional(),
            length: zod_1.z.number().optional(),
        },
    }, async ({ appId, scriptId, script_id, url, startLine, start_line, endLine, end_line, offset, length, }) => (0, run_js_1.run)(() => registry.getScriptSource(appId, scriptId ?? script_id, url, startLine ?? start_line, endLine ?? end_line, offset, length)));
    server.registerTool("save_script_source", {
        description: "Save a script source to a local file.",
        inputSchema: {
            file_path: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            script_id: zod_1.z.string().optional(),
            scriptId: zod_1.z.string().optional(),
            url: zod_1.z.string().optional(),
        },
    }, async ({ file_path, appId, script_id, scriptId, url }) => (0, run_js_1.run)(() => registry.saveScriptSource(file_path, appId, script_id ?? scriptId, url)));
    server.registerTool("search_in_sources", {
        description: "Search loaded scripts for a string or regular expression.",
        inputSchema: {
            query: zod_1.z.string(),
            appId: zod_1.z.string().optional(),
            case_sensitive: zod_1.z.boolean().optional(),
            is_regex: zod_1.z.boolean().optional(),
            max_results: zod_1.z.number().optional(),
            max_line_length: zod_1.z.number().optional(),
            exclude_minified: zod_1.z.boolean().optional(),
            url_filter: zod_1.z.string().optional(),
        },
    }, async ({ query, appId, case_sensitive, is_regex, max_results, max_line_length, exclude_minified, url_filter, }) => (0, run_js_1.run)(() => registry.searchInSources(appId, query, case_sensitive, is_regex, max_results, max_line_length, exclude_minified, url_filter)));
}
//# sourceMappingURL=scripts.js.map