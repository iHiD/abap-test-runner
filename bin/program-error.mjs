// Sends an error that stopped the program to the engine, with each place in zcl_main that was running.
import {abapFrames, send, STUDENT_FILE} from "./worlds.mjs";

// Returns an error's message. An ABAP exception is an Error with no message, and get_text gives its text.
async function messageOf(error) {
  if (error?.message) {
    return error.message;
  }
  try {
    const text = await error?.get_text?.();
    return String(text?.get?.() ?? text ?? "").trim();
  } catch {
    return "";
  }
}

export async function sendRuntimeError(error) {
  const frames = abapFrames(error?.stack).filter((frame) => frame.file === STUDENT_FILE);
  // An ABAP exception's JavaScript class has the ABAP class's name, such as cx_sy_zerodivide.
  const type = error?.constructor?.name ?? "Error";
  send("@error_raised", "runtime", frames[0]?.line ?? "", type, await messageOf(error));
  for (const frame of frames) {
    send("@error_frame_added", frame.line, frame.file, frame.method);
  }
}
