"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fail = exports.ok = exports.escapeRegExp = exports.pretty = exports.asRecord = exports.delay = void 0;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
exports.delay = delay;
const asRecord = (value) => value !== null && typeof value === "object"
    ? value
    : {};
exports.asRecord = asRecord;
const pretty = (value) => typeof value === "string" ? value : JSON.stringify(value, null, 2);
exports.pretty = pretty;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
exports.escapeRegExp = escapeRegExp;
const ok = (text) => ({
    content: [{ type: "text", text }],
});
exports.ok = ok;
const fail = (error) => ({
    isError: true,
    content: [
        {
            type: "text",
            text: error instanceof Error ? error.message : String(error),
        },
    ],
});
exports.fail = fail;
//# sourceMappingURL=utils.js.map