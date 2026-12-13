"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerTools = registerTools;
const cdp_js_1 = require("./cdp.js");
const debugger_js_1 = require("./debugger.js");
const evaluate_js_1 = require("./evaluate.js");
const network_js_1 = require("./network.js");
const runtime_js_1 = require("./runtime.js");
const scripts_js_1 = require("./scripts.js");
const targets_js_1 = require("./targets.js");
const websocket_js_1 = require("./websocket.js");
function registerTools(server, registry) {
    (0, targets_js_1.registerTargets)(server, registry);
    (0, evaluate_js_1.registerEvaluate)(server, registry);
    (0, network_js_1.registerNetwork)(server, registry);
    (0, scripts_js_1.registerScripts)(server, registry);
    (0, websocket_js_1.registerWebsocket)(server, registry);
    (0, debugger_js_1.registerDebugger)(server, registry);
    (0, runtime_js_1.registerRuntime)(server, registry);
    (0, cdp_js_1.registerCdp)(server, registry);
}
//# sourceMappingURL=index.js.map