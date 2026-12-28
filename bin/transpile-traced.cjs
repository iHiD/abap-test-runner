// Runs the abaplint transpiler CLI with a line hook before each statement of one file.
// The hook calls __worldsLine, which bin/run-program.mjs defines, so the program can report each line it runs.

// Arguments:
// $1: the name of the file to trace, such as zcl_main.clas.abap

// The CLI is one bundled file with no option for this, so this script loads a copy of it
// with one line added to Traversal.traverseStatement, which every statement goes through.

const fs = require("fs");
const Module = require("module");
const path = require("path");

const traced = process.argv[2];
process.argv.splice(2, 1);

const bundle = require.resolve("@abaplint/transpiler-cli/build/bundle.js", {paths: [path.join(__dirname, "..")]});
let code = fs.readFileSync(bundle, "utf8");
function patch(anchor, replacement) {
  if (!code.includes(anchor)) {
    throw new Error(`bin/transpile-traced.cjs can't find where to add the line hook in ${bundle}. Check its anchors against this version of @abaplint/transpiler-cli.`);
  }
  code = code.replace(anchor, replacement);
}
// Every statement that the transpiler reaches on its own goes through traverseStatement.
patch(`            chunk.ensureStartMapping(node, this);
            chunk.appendString("\\n");`, `            chunk.ensureStartMapping(node, this);
            globalThis.__worldsInstrument(chunk, node, this, Traversal);
            chunk.appendString("\\n");`);
// The transpilers of DO, WHILE, LOOP and CASE call the transpilers of their own first statements.
const statements = `const StatementTranspilers = __importStar(__webpack_require__(/*! ./statements */ "./node_modules/@abaplint/transpiler/build/src/statements/index.js"));`;
patch(statements, `${statements}
globalThis.__worldsWrap(StatementTranspilers);`);

// Statements that open or close a block, or only declare something, have nothing to report.
const SKIP = new Set(["EndMethod", "Else", "EndIf", "EndWhile", "EndDo", "EndLoop", "Case", "WhenOthers",
  "EndCase", "Try", "Catch", "Cleanup", "EndTry", "Data", "DataBegin", "DataEnd", "Types", "TypeBegin", "TypeEnd",
  "Constant", "ConstantBegin", "ConstantEnd", "Static", "StaticBegin", "StaticEnd", "FieldSymbol"]);
// These test a condition each time they are reached, so the hook goes inside the condition.
const CONDITIONS = new Set(["If", "ElseIf", "While", "When"]);
// These start a loop, so the hook runs before the loop and again at the start of every pass after the first.
const LOOPS = new Set(["Do", "Loop"]);

let inMethod = false;
let passes = 0;

// Hooks the statements that their structures transpile directly.
globalThis.__worldsWrap = (transpilers) => {
  for (const kind of [...LOOPS, "While", "When"]) {
    const transpile = transpilers[kind + "Transpiler"].prototype.transpile;
    transpilers[kind + "Transpiler"].prototype.transpile = function (node, traversal) {
      const chunk = transpile.call(this, node, traversal);
      globalThis.__worldsInstrument(chunk, node, traversal, traversal.constructor);
      return chunk;
    };
  }
};

globalThis.__worldsInstrument = (chunk, node, traversal, Traversal) => {
  if (chunk.worldsTraced || !traversal.getFilename().endsWith(traced)) {
    return;
  }
  chunk.worldsTraced = true;
  const kind = node.get().constructor.name;
  if (kind === "MethodImplementation") {
    // This object stands for one run of the method, so the tracer can tell a new call from a return.
    chunk.appendString("\nconst __wf = {};");
    inMethod = true;
    return;
  }
  if (kind === "EndMethod") {
    inMethod = false;
  }
  if (!inMethod || SKIP.has(kind) || chunk.raw === "" || chunk.raw.startsWith("}") && !CONDITIONS.has(kind)) {
    return;
  }

  const row = node.getStart().getRow();
  const column = node.getStart().getCol();
  const hook = `await __worldsLine(${row}, __wf, ${getter(node, traversal, Traversal)}, this, ${column})`;
  if (kind === "When") {
    chunk.raw = `(${hook}) || ${chunk.raw}`;
    return;
  }
  if (CONDITIONS.has(kind)) {
    const condition = /(^|\n)((?:\} else )?(?:if|while) \()/;
    if (condition.test(chunk.raw)) {
      chunk.raw = chunk.raw.replace(condition, `$1$2(${hook}) || `);
      return;
    }
  }
  if (LOOPS.has(kind)) {
    const pass = `__wp${++passes}`;
    chunk.raw = `let ${pass} = 0; ${hook}; ${chunk.raw} if (${pass}++) { ${hook}; }`;
    return;
  }
  chunk.raw = `${hook}; ${chunk.raw}`;
};

// Returns JavaScript for a function that reads the method's variables that are declared by this statement.
// The transpiler declares every variable at the top of the method, so each one can be read on any line.
function getter(node, traversal, Traversal) {
  const reads = [];
  const scope = traversal.findCurrentScopeByToken(node.getFirstToken());
  if (scope && scope.getIdentifier().stype === "method") {
    const vars = scope.getData().vars;
    for (const name in vars) {
      const id = vars[name];
      if (name === "me" || id.getFilename() === traversal.getFilename() && !id.getStart().isBefore(node.getStart())) {
        continue;
      }
      reads.push(`try { o[${JSON.stringify(name.toLowerCase())}] = ${Traversal.prefixVariable(name.toLowerCase())}; } catch {}`);
    }
  }
  return `() => { const o = {}; ${reads.join(" ")} return o; }`;
}

const m = new Module(bundle, module);
m.filename = bundle;
m.paths = Module._nodeModulePaths(path.dirname(bundle));
m._compile(code, bundle);
