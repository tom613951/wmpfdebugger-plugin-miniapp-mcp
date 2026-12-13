import type { ToolResult } from "./types.js";
export declare const delay: (ms: number) => Promise<void>;
export declare const asRecord: (value: unknown) => Record<string, unknown>;
export declare const pretty: (value: unknown) => string;
export declare const escapeRegExp: (value: string) => string;
export declare const ok: (text: string) => ToolResult;
export declare const fail: (error: unknown) => ToolResult;
