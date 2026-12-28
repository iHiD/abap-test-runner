// Reports each line of zcl_main that runs, and each change to a variable.
// bin/transpile-traced.cjs puts a call to __worldsLine before each statement of zcl_main.
import {send} from "./worlds.mjs";

// After this many lines the tracer stops reporting, and the program carries on.
const LIMIT = 10000;

// One entry for each traced method that is running, outermost first.
// Each has the method run's token, the line it is on, a function that reads its variables, and their last values.
const running = [];
// The last values of each object's attributes, and of each class's static attributes.
const attributeValues = new WeakMap();
let lines = 0;

// Returns a value as text: 3, "abc", ["a", "b"], {name: "Bob", age: 3}.
function show(data) {
  if (data instanceof abap.types.FieldSymbol) {
    return data.getPointer() === undefined ? "<unassigned>" : show(data.getPointer());
  }
  if (data instanceof abap.types.Table || abap.types.HashedTable && data instanceof abap.types.HashedTable) {
    return "[" + data.array().map(show).join(", ") + "]";
  }
  if (data instanceof abap.types.Structure) {
    return "{" + Object.entries(data.get()).map(([name, value]) => name + ": " + show(value)).join(", ") + "}";
  }
  if (data instanceof abap.types.ABAPObject) {
    const object = data.get();
    return object === undefined ? "<initial>" : "<" + String(object.constructor?.INTERNAL_NAME ?? "object").toLowerCase() + ">";
  }
  if (data instanceof abap.types.DataReference) {
    return data.getPointer() === undefined ? "<initial>" : "<reference>";
  }
  const value = typeof data?.get === "function" ? data.get() : data;
  return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function isInitial(data) {
  try {
    return abap.compare.initial(data);
  } catch {
    return false;
  }
}

// The stand-in for "out" in main is the runner's, so it isn't the student's variable.
const isOut = (name, data) => name === "out" && data instanceof abap.types.ABAPObject && typeof data.get()?.if_oo_adt_classrun_out$write === "function";

function readLocals(read) {
  const values = new Map();
  for (const [name, data] of Object.entries(read())) {
    if (!isOut(name, data)) {
      values.set(name, data);
    }
  }
  return values;
}

// Returns the attributes that a method can see, as [the object that holds them, name, data] entries.
// In an instance method "self" is the object, and in a static method it is the class.
function readAttributes(self, locals) {
  const out = [];
  const isClass = typeof self === "function";
  const cls = isClass ? self : self?.constructor;
  for (const [NAME, attribute] of Object.entries(cls?.ATTRIBUTES ?? {})) {
    if (attribute.is_constant === "X") {
      continue;
    }
    const name = NAME.toLowerCase();
    const isStatic = attribute.is_class === "X";
    const data = isStatic ? cls[name] : isClass ? undefined : self.FRIENDS_ACCESS_INSTANCE?.[name];
    if (data !== undefined) {
      // A local variable of the same name hides the attribute in ABAP, so the attribute gets its full name.
      const shown = locals.has(name) ? (isStatic ? cls.INTERNAL_NAME.toLowerCase() + "=>" : "me->") + name : name;
      out.push([isStatic ? cls : self, shown, data]);
    }
  }
  return out;
}

// Sends each variable that changed since the method's last line, naming that line.
function sendChanges(frame, isFirst) {
  const locals = readLocals(frame.read);
  const values = new Map();
  for (const [name, data] of locals) {
    const value = show(data);
    values.set(name, value);
    const changed = isFirst || !frame.values.has(name) ? !isInitial(data) : frame.values.get(name) !== value;
    if (changed) {
      send("@variable_changed", frame.line, name, value);
    }
  }
  frame.values = values;

  for (const [holder, name, data] of readAttributes(frame.self, locals)) {
    if (!attributeValues.has(holder)) {
      attributeValues.set(holder, new Map());
    }
    const known = attributeValues.get(holder);
    const value = show(data);
    const changed = known.has(name) ? known.get(name) !== value : !isInitial(data);
    if (changed) {
      send("@variable_changed", frame.line, name, value);
    }
    known.set(name, value);
  }
}

// Sends the changes still to report for every method that is running, such as before the program stops.
export function flush() {
  if (lines <= LIMIT) {
    for (let i = running.length - 1; i >= 0; i--) {
      sendChanges(running[i], false);
    }
  }
}

// Sends the changes still to report for the innermost method, such as before a print.
export function flushInnermost() {
  if (lines <= LIMIT && running.length > 0) {
    sendChanges(running[running.length - 1], false);
  }
}

// Called before each statement of zcl_main, with the statement's line, the token for this run of its method,
// a function that reads the method's variables, "this" in the method, and the statement's column.
globalThis.__worldsLine = (line, token, read, self, column) => {
  if (lines > LIMIT) {
    return;
  }
  if (++lines > LIMIT) {
    flush();
    send("@lines_stopped", line);
    return;
  }

  const index = running.findIndex((frame) => frame.token === token);
  if (index < 0) {
    // A new run of a method: the method that called it may have changed something on its line before the call.
    if (running.length > 0) {
      sendChanges(running[running.length - 1], false);
    }
    const frame = {token, line, column, read, self, values: new Map()};
    running.push(frame);
    send("@line_started", line);
    // Its parameters, and any attributes not seen before, are reported on its first line.
    sendChanges(frame, true);
    return;
  }

  // The methods above this one have returned, so their last lines' changes are sent first.
  while (running.length - 1 > index) {
    sendChanges(running.pop(), false);
  }
  const frame = running[index];
  frame.read = read;
  sendChanges(frame, false);
  // In "zcl_maze=>turn_left( ). turns = turns + 1." the second statement continues the line's run.
  const continues = line === frame.line && column > frame.column;
  frame.line = line;
  frame.column = column;
  if (!continues) {
    send("@line_started", line);
  }
};
