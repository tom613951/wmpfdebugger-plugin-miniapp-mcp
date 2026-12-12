# wmpfdebugger-plugin-miniapp-mcp

A [WMPFDebugger](https://github.com/evi0s/WMPFDebugger) plugin that exposes the connected WeChat Mini Programs as an MCP server over stdio.

The plugin is loaded inside WMPFDebugger and uses the plugin API directly, so it can see every connected miniapp — including several miniapps at the same time. It does not depend on the legacy `127.0.0.1:62000` CDP proxy.

## Usage

The MCP server is started by WMPFDebugger itself. Point your MCP client at WMPFDebugger, with this plugin loaded:

```bash
# install into the WMPFDebugger plugin project
npm install --prefix ~/.wmpfdebugger/plugins github:tom613951/wmpfdebugger-plugin-miniapp-mcp
```

Then launch WMPFDebugger with this plugin, either directly or as the stdio MCP server of your MCP client:

```bash
# from a WMPFDebugger source checkout
npx tsx src/index.ts --plugin ~/.wmpfdebugger/plugins/node_modules/wmpfdebugger-plugin-miniapp-mcp
```

In DSH, use a stdio MCP server whose command is the WMPFDebugger launch command above. Replace the path with your own WMPFDebugger checkout; the plugin is resolved from `~/.wmpfdebugger/plugins`.

The MCP client starts WMPFDebugger, so do not launch a second WMPFDebugger instance on the same `9421` / `62000` ports.

## Tools

| Tool | Description |
|---|---|
| `list_miniapps` | List the connected miniapps |
| `list_targets` | List CDP targets for one or all miniapps |
| `switch_target` | Select an AppService / WebView target of a miniapp |
| `evaluate_script` | Evaluate JavaScript in a miniapp |
| `list_network_requests` | Capture and list XHR/Fetch requests |
| `get_response_body` | Read a response body |
| `get_request_post_data` | Read a request POST body |
| `get_request_initiator` | Read a request's initiator stack |
| `list_scripts` | List parsed scripts |
| `get_script_source` | Read a script's source, with line/offset slicing |
| `save_script_source` | Save a script source (or WASM binary) to disk |
| `search_in_sources` | Search loaded scripts by string or regex |
| `get_websocket_messages` | List WebSocket connections and frames |
| `break_on_xhr` | Set an XHR breakpoint |
| `resume_execution` | Resume a paused target |
| `get_paused_info` | Read the paused call stack and scope variables |
| `set_breakpoint_on_text` | Find text and set a code breakpoint on the first match |
| `remove_breakpoints` | Remove code, XHR, or event-listener breakpoints |
| `list_breakpoints` | List active breakpoints |
| `set_event_listener_breakpoint` | Pause on a DOM event |
| `remove_event_listener_breakpoint` | Remove a DOM event breakpoint |
| `step` | Step over, into, or out |
| `get_runtime_events` | Read console, exception, and execution-context events |
| `start_cpu_profile` | Start V8 CPU profiling |
| `stop_cpu_profile` | Stop V8 CPU profiling and summarize hot functions |
| `precise_coverage` | Start, take, or stop precise coverage |
| `send_cdp_command` | Send any CDP command as an escape hatch |

Every tool that operates on a selected miniapp accepts an optional `appId`; without it, the most recently connected miniapp is used.

## Development

```bash
npm install
npm run build
```

The package is part of the `WMPFDebugger-Plugins` workspace.
