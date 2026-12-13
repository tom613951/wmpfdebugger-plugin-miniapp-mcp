"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.run = run;
const utils_js_1 = require("../core/utils.js");
async function run(action) {
    try {
        return (0, utils_js_1.ok)(await action());
    }
    catch (error) {
        return (0, utils_js_1.fail)(error);
    }
}
//# sourceMappingURL=run.js.map