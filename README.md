# wmpfdebugger-plugin-miniapp-mcp

将 WMPFDebugger 已连接的微信小程序以 stdio MCP Server 的形式提供给 AI 客户端。

插件运行于 WMPFDebugger 进程内部，直接使用 WMPFDebugger v0.2 插件 API：

- `context.miniapps` 与 `onMiniAppConnected()`
- `miniapp.connect()`，为每个小程序维护独立 CDP 会话
- `@modelcontextprotocol/sdk` 的 `StdioServerTransport`

插件不依赖 `127.0.0.1:62000` CDP 代理；同一个小程序连接可以同时看到多个已连接小程序，并通过可选参数 `appId` 选择目标。

## 安装

插件尚未发布到 npm，可直接从 GitHub 安装到 WMPFDebugger 插件目录：

```bash
npm install --prefix ~/.wmpfdebugger/plugins github:tom613951/wmpfdebugger-plugin-miniapp-mcp
```

安装后插件位于：

```text
~/.wmpfdebugger/plugins/node_modules/wmpfdebugger-plugin-miniapp-mcp
```

## 使用

MCP Server 由 WMPFDebugger 进程自身提供。MCP 客户端应以 stdio 方式启动 WMPFDebugger，并加载本插件：

```bash
npx tsx <WMPFDebugger 源码目录>/src/index.ts --plugin ~/.wmpfdebugger/plugins/node_modules/wmpfdebugger-plugin-miniapp-mcp
```

DSH 0.2.3 及以后使用官方 `dsh-mcp-manager`。在 `cordis.patch.yml` 的 `mcp-manager.config.servers` 中合并以下条目（不要删除已有服务器）：

```yaml
miniapp-mcp:
  transport: stdio
  command: node
  args:
    - <WMPFDebugger 源码目录>\node_modules\tsx\dist\cli.mjs
    - <WMPFDebugger 源码目录>\src\index.ts
    - --plugin
    - <WMPFDebugger 插件安装目录>\node_modules\wmpfdebugger-plugin-miniapp-mcp
```

`<WMPFDebugger 插件安装目录>` 通常为 `%USERPROFILE%\.wmpfdebugger\plugins`；请写绝对路径，不要依赖 shell 展开。

注意：

- 插件依赖 WMPFDebugger 自身的微信 WMPF hook，因此 MCP 客户端启动的实际上就是 WMPFDebugger 进程。
- 不要在同一端口上启动第二个 WMPFDebugger 实例；`9421` 与 `62000` 由当前进程独占。
- 不要在本 MCP Server 已运行时使用宿主提供的“测试连接”再次拉起进程；stdio 测试会新建 WMPFDebugger，并因 `9421` / `62000` 已占用而失败。请直接调用 `list_miniapps` 验证连接，或先停用 MCP Server 再测试。
- MCP Server 名可自由配置，建议使用 `miniapp-mcp`。

## 工具

### 小程序与目标

| 工具 | 说明 |
|---|---|
| `list_miniapps` | 列出当前已连接的小程序 |
| `list_targets` | 列出一个小程序或全部小程序的 CDP 目标（默认隐藏其它小程序的页面；`include_foreign` 可显示） |
| `switch_target` | 切换小程序内部目标（如 AppService、WebView） |

### 网络

| 工具 | 说明 |
|---|---|
| `list_network_requests` | 采集并列出 XHR / Fetch 请求 |
| `get_response_body` | 读取响应体 |
| `get_request_post_data` | 读取请求 POST 数据 |
| `get_request_initiator` | 读取请求的 initiator 调用栈 |

### 脚本

| 工具 | 说明 |
|---|---|
| `evaluate_script` | 在小程序中执行 JavaScript |
| `list_scripts` | 列出已解析脚本 |
| `get_script_source` | 读取脚本源码，支持行号或字节偏移切片 |
| `save_script_source` | 将脚本源码或 WASM 二进制保存到本地 |
| `search_in_sources` | 按字符串或正则搜索已加载脚本 |

### 调试器

| 工具 | 说明 |
|---|---|
| `break_on_xhr` | 设置 XHR 断点 |
| `resume_execution` | 恢复被暂停的执行 |
| `get_paused_info` | 读取暂停时的调用栈与作用域变量 |
| `set_breakpoint_on_text` | 搜索文本并在首个匹配位置设置代码断点 |
| `remove_breakpoints` | 删除代码、XHR 或事件监听断点 |
| `list_breakpoints` | 列出当前断点 |
| `set_event_listener_breakpoint` | 在指定 DOM 事件上暂停 |
| `remove_event_listener_breakpoint` | 删除 DOM 事件监听断点 |
| `step` | 单步执行（over / into / out） |

### 运行时与性能

| 工具 | 说明 |
|---|---|
| `get_runtime_events` | 读取 console、异常与执行上下文事件 |
| `start_cpu_profile` | 开始 V8 CPU 性能采样 |
| `stop_cpu_profile` | 停止采样并汇总热点函数 |
| `precise_coverage` | 开始、获取或停止精确覆盖率统计 |

### WebSocket

| 工具 | 说明 |
|---|---|
| `get_websocket_messages` | 列出 WebSocket 连接或读取指定连接的帧 |

### 通用

| 工具 | 说明 |
|---|---|
| `send_cdp_command` | 发送任意 CDP 命令，用于补偿未封装的能力 |

所有面向单个小程序的工具都支持可选参数 `appId`。未传入 `appId` 时，默认使用最近连接的小程序。

## 已知限制与使用建议

新版 WMPF（实测 26535）与旧版调试器的运行模型不同，以下几点会直接影响调用方式：

1. **`Target.getTargets` 是进程级列表**：一条小程序的 CDP 会话也能看到**其它小程序**的页面。
   `list_targets` 默认只返回本小程序的 target（其它 appId 的页面被过滤，可用
   `include_foreign: true` 查看）；`switch_target` 也会拒绝 attach 到其它小程序的页面。
   判断“这条会话属于哪个小程序”应看 `list_miniapps.appId`，而不是 target 列表。

2. **逻辑层求值需要选对执行上下文**：`evaluate_script` 现在会自动挑选含
   `getApp()` 的逻辑层 context 并缓存；若小程序结构特殊导致自动探测失败，可显式传
   `context_id`（用 `get_runtime_events(event_type="context", app_id=...)` 找到含
   `wx` / `getApp` 的那个 id）。未传 `context_id` 时，落到非逻辑上下文会看到
   `getCurrentPages is not defined` 之类的报错。

3. **小程序重载会产生新的 MiniApp 实例**：切地址、`reLaunch`、换微信号都会让小程序
   重新连接，旧实例的 `target_id` / `session_id` 随之失效。工具调用应始终按 `appId`
   重新解析；不要跨重载复用旧 id。

4. **本插件不占用 `127.0.0.1:62000`**：它与该 CDP 代理互不影响。需要注意 62000
   的“裸地址只连最后接入的小程序”是代理自身行为，不要把两者的会话语义混在一起。

## 开发

```bash
npm install
npm run build
npm test
```

源码结构：

```text
src/
  index.ts           插件入口与 MCP Server 生命周期
  core/
    types.ts         共享类型
    utils.ts         通用工具函数
    registry.ts      小程序连接、目标选择与 CDP 状态
  tools/
    targets.ts       小程序与目标
    evaluate.ts      JavaScript 执行
    network.ts       网络请求
    scripts.ts       脚本
    websocket.ts     WebSocket
    debugger.ts      断点与暂停状态
    runtime.ts       runtime events / profiler / coverage
    cdp.ts           通用 CDP 命令
    index.ts         工具注册汇总
```

## 许可证

GPL-2.0-only
