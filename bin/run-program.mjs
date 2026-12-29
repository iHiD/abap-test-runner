// Runs the main method of the transpiled class zcl_main, which implements if_oo_adt_classrun.
import fs from "fs";
import {SourceMap} from "module";
import path from "path";
import {pathToFileURL} from "url";
import * as lineTracer from "./line-tracer.mjs";
import {sendRuntimeError} from "./program-error.mjs";
import {sendPrintsWithLines} from "./stdout-per-line.mjs";

const compiled = process.argv[2];

// A stand-in for the object a real system passes to main as "out".
const out = {
  async if_oo_adt_classrun_out$write(INPUT) {
    abap.console.add(text(INPUT?.data) + "\n");
    return new abap.types.ABAPObject().set(out);
  },
  async if_oo_adt_classrun_out$get(INPUT) {
    return new abap.types.String().set(text(INPUT?.data));
  },
};

function text(data) {
  if (data instanceof abap.types.Table) {
    return data.array().map(text).join("\n");
  }
  if (data instanceof abap.types.Structure) {
    return Object.values(data.get()).map(text).join(" ");
  }
  return String(typeof data?.get === "function" ? data.get() : data ?? "");
}

// Names the ABAP line of each frame that is in a transpiled file, in place of the JavaScript line.
// Only the line is looked up, because the columns in the transpiler's source maps don't match the JavaScript.
function withAbapLines(error) {
  // An ABAP exception is an Error with no message, so its class is the only thing that says what it is.
  const stack = String(error?.stack ?? error).replace(/^Error\n/, error?.constructor?.name + "\n");
  return stack.replace(/(file:\/\/\S+\.mjs):(\d+):\d+/g, (frame, url, line) => {
    try {
      const map = new SourceMap(JSON.parse(fs.readFileSync(new URL(url + ".map"), "utf8")));
      return path.basename(url, ".mjs") + ".abap:" + (map.findEntry(line - 1, 1e9).originalLine + 1);
    } catch {
      return frame;
    }
  });
}

try {
  // init.mjs loads every transpiled file, so the classes are in abap.Classes.
  await import(pathToFileURL(path.join(compiled, "init.mjs")).href);
  sendPrintsWithLines(lineTracer.flushInnermost);
  const main = abap.Classes["ZCL_MAIN"];
  if (main === undefined) {
    throw new Error("The program has no class called zcl_main.");
  }
  await (await new main().constructor_()).if_oo_adt_classrun$main({out});
  lineTracer.flush();
  process.exit(0);
} catch (error) {
  lineTracer.flush();
  await sendRuntimeError(error);
  console.error(withAbapLines(error));
  process.exit(1);
}
