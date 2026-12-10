import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { callModel } from "./llm.js";
import { TOOLS } from "./tools.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MAX_MODEL_CALLS = 5;

const SYSTEM_MESSAGE = {
  role: "system",
  content:
    "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data.",
};

/**
 * Read cli/settings.env and store every VARIABLE=value pair in process.env.
 * Blank lines and lines starting with # are ignored, and surrounding
 * quotes are stripped from the values. The file path is resolved from
 * this module's location, not from the current working directory.
 */
function loadEnvSettings() {
  const settingsPath = join(__dirname, "..", "settings.env");
  const content = readFileSync(settingsPath, "utf8");

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = stripQuotes(line.slice(separatorIndex + 1).trim());
    process.env[key] = value;
  }
}

/**
 * Remove a matching pair of leading and trailing single or double quotes.
 */
function stripQuotes(value) {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

loadEnvSettings();

console.log("Lliuraments CLI");

const userMessage = process.argv.slice(2).join(" ").trim();
if (userMessage === "") {
  console.log('Usage: npm start -- "question"');
  process.exit(1);
}

console.log("USER MESSAGE");
console.log(userMessage);

const messages = [SYSTEM_MESSAGE, { role: "user", content: userMessage }];

let finished = false;

for (let callCount = 1; callCount <= MAX_MODEL_CALLS; callCount += 1) {
  const message = await callModel(messages);

  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    // Send the assistant message back exactly once, as it arrived.
    messages.push(message);

    for (const toolCall of message.tool_calls) {
      const name = toolCall.function.name;
      const rawArguments = toolCall.function.arguments;

      console.log("TOOL CALL DETECTED");
      console.log(JSON.stringify({ name, arguments: rawArguments }, null, 2));

      let args;
      let argumentsParsed = true;
      try {
        args = JSON.parse(rawArguments);
      } catch {
        argumentsParsed = false;
      }

      let result;
      if (!argumentsParsed) {
        result = { error: "invalid JSON arguments" };
      } else if (!Object.hasOwn(TOOLS, name)) {
        result = { error: "unknown function" };
      } else {
        result = TOOLS[name](args);
      }

      console.log("FUNCTION EXECUTED");
      console.log(JSON.stringify(result, null, 2));

      const toolMessage = {
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      };
      console.log("TOOL RESULT SENT BACK TO MODEL");
      console.log(JSON.stringify(toolMessage, null, 2));
      messages.push(toolMessage);
    }

    continue;
  }

  if (typeof message.content === "string" && message.content.trim() !== "") {
    console.log("FINAL MODEL RESPONSE");
    console.log(message.content);
    finished = true;
    break;
  }

  console.log(
    "EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS.",
  );
  finished = true;
  break;
}

if (!finished) {
  console.log(
    `ERROR: reached the maximum of ${MAX_MODEL_CALLS} model calls without a final response`,
  );
}
