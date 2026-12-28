// Sends each print to the engine as @stdout_written, with the line of zcl_main that printed it.
import {send, studentLine} from "./worlds.mjs";

// WRITE and the stand-in "out" both print through the runtime's console.
// Every print still reaches stdout, and the engine cuts the text it has received from stdout.
class LineConsole {
  empty = true;

  add(text) {
    process.stdout.write(text);
    send("@stdout_written", studentLine(), text);
    this.empty = false;
  }

  // WRITE / starts a new line only if something has been printed.
  isEmpty() {
    return this.empty;
  }

  get() {
    return "";
  }

  getTrimmed() {
    return "";
  }

  clear() {}
}

// Call this once init.mjs has loaded the runtime.
export function sendPrintsWithLines() {
  abap.console = abap.context.console = new LineConsole();
}
