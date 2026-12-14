# deliveries MCP server

A small [Model Context Protocol](https://modelcontextprotocol.io) server that lets
an agent **consult, add and remove** student deliveries in
`data/lliuraments.json` without editing the file by hand.

It is written as ES modules and depends only on the official
`@modelcontextprotocol/sdk` and `zod`.

## Tools

| Tool | Arguments | Description |
| --- | --- | --- |
| `list_pending` | `group` (optional string) | For each student — or only those in `group` — lists the practices they have not delivered yet. |
| `add_delivery` | `studentId` (int), `practiceId` (int), `date` (string `YYYY-MM-DD`) | Records a delivery and saves the file. |
| `remove_delivery` | `studentId` (int), `practiceId` (int) | Removes a delivery and saves the file. |

### Validation

`add_delivery` fails with a clear message — and saves nothing — when:

- the student does not exist,
- the practice does not exist,
- the date is not a real calendar date in `YYYY-MM-DD` format, or
- that student has already delivered that practice.

`remove_delivery` fails with a clear message when the delivery does not exist.

## Data file

The server reads and writes `data/lliuraments.json` at the repository root. The
path is resolved from this module's own location (`import.meta.url`), **not**
from the current working directory, so it works no matter which folder the MCP
client launches the server from.

The file is always saved as JSON with 2-space indentation. Its structure is
never changed:

```jsonc
{
  "practices": [{ "id": 1, "title": "Arrays and strings", "dueDate": "2026-10-15" }],
  "students": [{ "id": 1, "name": "Aitana Ruiz", "group": "DAM1" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-10-12" }]
}
```

## Design

The pure logic — computing pending practices and validating add/remove — lives
in exported functions (`listPending`, `addDelivery`, `removeDelivery`) that take
the data as a parameter and never mutate it. The MCP wiring at the bottom of
`server.js` reads the file, delegates to those functions and writes the result
back. This keeps the logic unit-testable without touching the real data file.

## Install and test

```sh
npm install
npm test
```

The tests (`server.test.js`) use their own sample data and never read or modify
`data/lliuraments.json`.

## Register with OpenCode

Add it to the project's `opencode.json` as a local MCP server. In V2, server
names live under `mcp.servers`:

```jsonc
{
  "mcp": {
    "servers": {
      "deliveries": {
        "type": "local",
        "command": ["node", ".agents/mcp/deliveries/server.js"]
      }
    }
  }
}
```

The `command` path is resolved from the workspace root, and the server locates
`data/lliuraments.json` from its own module path, so it works from any folder.