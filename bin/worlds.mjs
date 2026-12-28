// Sends events to the engine on the calls pipe, and names the ABAP lines in a JavaScript stack.
import fs from "fs";
import {SourceMap} from "module";
import path from "path";

// zcl_interop opens the calls pipe for itself. Each write here is one whole line, so the two never mix.
const calls = process.env.INTEROP_CALLS ? fs.openSync(process.env.INTEROP_CALLS, "a") : undefined;

const escape = (field) => String(field).replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r");

export function send(...fields) {
  if (calls !== undefined) {
    fs.writeSync(calls, fields.map(escape).join("\t") + "\n");
  }
}

export const STUDENT_FILE = "zcl_main.clas.abap";

// Every ABAP method is async and every call is awaited, so the stack keeps every ABAP frame.
Error.stackTraceLimit = 200;

const maps = new Map();

// Only the line is looked up, because the columns in the transpiler's source maps don't match the JavaScript.
function abapLine(url, jsLine) {
  if (!maps.has(url)) {
    try {
      maps.set(url, new SourceMap(JSON.parse(fs.readFileSync(new URL(url + ".map"), "utf8"))));
    } catch {
      maps.set(url, null);
    }
  }
  const map = maps.get(url);
  return map ? map.findEntry(jsLine - 1, 1e9).originalLine + 1 : 0;
}

// Returns each frame of a stack that is in a transpiled file, innermost first, with its ABAP file, line and method.
// "at async zcl_main.#walk (file:///.../zcl_main.clas.mjs:80:5)" becomes {file: "zcl_main.clas.abap", line: 43, method: "walk"}.
export function abapFrames(stack) {
  const frames = [];
  for (const text of String(stack ?? "").split("\n")) {
    const match = /at (?:async )?(\S+) \((file:\/\/\S+\.mjs):(\d+):\d+\)$/.exec(text) || /at (?:async )?()(file:\/\/\S+\.mjs):(\d+):\d+$/.exec(text);
    if (match) {
      const line = abapLine(match[2], Number(match[3]));
      frames.push({
        file: path.basename(match[2], ".mjs") + ".abap",
        line,
        method: match[1].replace(/^.*[.#]/, "").replace(/\$/g, "~"),
      });
    }
  }
  return frames;
}

// Returns the line of the student's code that is running, or "" if it can't be found.
export function studentLine() {
  const frame = abapFrames(new Error().stack).find((f) => f.file === STUDENT_FILE);
  return frame ? frame.line : "";
}
