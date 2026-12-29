// Sends a failed build's errors to the engine, as one @error_raised for each.

// Arguments:
// $1: "abaplint", with $2 the JSON report that abaplint wrote with --outformat json, and $3 its text output
// $1: "transpiler", with $2 the transpiler's output

// Run it in the build folder, which holds a copy of the program's files.

import fs from "fs";
import path from "path";
import {send, STUDENT_FILE} from "./worlds.mjs";

const [source, report, text] = process.argv.slice(2);

function read(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

if (source === "abaplint") {
  let issues = [];
  try {
    issues = JSON.parse(read(report));
  } catch {
    // abaplint stopped before it wrote the report, so its text says why.
  }
  for (const issue of issues) {
    const file = path.basename(issue.file);
    // Errors in the world's files are the runner's, so only an error in the student's file has a line.
    const line = file === STUDENT_FILE ? issue.start.row : "";
    // abaplint's columns count from 1, and an error ends before its end column.
    const raw = `${file}[${issue.start.row}, ${issue.start.col}] - ${issue.description} (${issue.key})`;
    send("@error_raised", issue.key === "parser_error" ? "syntax" : "compile", line, issue.key, issue.description,
      "file", file, "start_column", issue.start.col, "end_line", issue.end.row, "end_column", issue.end.col, "raw", raw);
  }
  if (issues.length === 0) {
    const message = read(text).split("\n").filter((l) => l.startsWith("abaplint: ")).join("\n") || "abaplint failed.";
    send("@error_raised", "compile", "", "", message);
  }
} else if (source === "transpiler") {
  // The transpiler stops at the first statement it can't turn into JavaScript, such as
  // "Error: Statement SetBlank not supported, SET BLANK LINES ON." followed by its stack.
  const output = read(report);
  const match = /^Error: (.*)$/m.exec(output);
  const message = match ? match[1] : output.trim().split("\n").pop() ?? "The transpiler failed.";
  send("@error_raised", "compile", statementLine(message), "", message, "raw", message);
}

// Returns the line of the student's file that holds the statement named at the end of a transpiler error,
// if exactly one line holds it.
function statementLine(message) {
  const statement = /, ([^,]+\.)$/.exec(message)?.[1];
  if (!statement) {
    return "";
  }
  const words = (s) => s.trim().replace(/\s+/g, " ").toUpperCase();
  const lines = read(STUDENT_FILE).split("\n");
  const found = [];
  lines.forEach((l, i) => {
    if (words(l) === words(statement)) {
      found.push(i + 1);
    }
  });
  return found.length === 1 ? found[0] : "";
}
