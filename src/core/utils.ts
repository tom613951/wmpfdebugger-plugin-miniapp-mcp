import type { ToolResult } from "./types.js";
export const delay = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms));

export const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

export const pretty = (value: unknown): string =>
    typeof value === "string" ? value : JSON.stringify(value, null, 2);

export const escapeRegExp = (value: string): string =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const ok = (text: string): ToolResult => ({
    content: [{ type: "text", text }],
});

export const fail = (error: unknown): ToolResult => ({
    isError: true,
    content: [
        {
            type: "text",
            text: error instanceof Error ? error.message : String(error),
        },
    ],
});
