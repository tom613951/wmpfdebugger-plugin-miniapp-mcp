import type { ToolResult } from "../core/types.js";
import { fail, ok } from "../core/utils.js";

export async function run(action: () => Promise<string>): Promise<ToolResult> {
    try {
        return ok(await action());
    } catch (error) {
        return fail(error);
    }
}