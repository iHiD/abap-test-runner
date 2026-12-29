#!/usr/bin/env sh

# Synopsis:
# Build the program in a folder once, so bin/run-program.sh can run it any number of times.

# Arguments:
# $1: path to the folder that holds the program, with zcl_main.clas.abap as its entry file

# Output:
# abaplint's and the transpiler's errors on the error output, and exit code 1 if the program doesn't build.
# The built program is left in the folder's build/ folder.

# Example:
# ./bin/build-program.sh path/to/program/folder/

if [ -z "$1" ]; then
    echo "usage: ./bin/build-program.sh path/to/program/folder/" >&2
    exit 1
fi

if [ -n "${INTEROP_CALLS:-}" ]; then
    printf '@launched\ttests.results_per_test\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line\n' > "${INTEROP_CALLS}"
fi

runner_dir=$(cd "$(dirname "$0")/.." && pwd)
PATH="${runner_dir}/node_modules/.bin:${PATH}"

cd "$1" || exit 1

# abaplint --fix rewrites files, so the build works on a copy and leaves the program's files alone.
rm -rf build
mkdir build || exit 1
cp ./*.abap build/ || exit 1
cp -r "${runner_dir}/deps" build/deps || exit 1
cp "${runner_dir}/dist/abaplint.json" build/abaplint.json || exit 1
cd build || exit 1

# The source maps let Node name the ABAP line of each frame in a stack trace.
cat > abap_transpile.json <<JSON
{
  "input_folder": ".",
  "input_filter": [],
  "output_folder": "compiled",
  "write_source_map": true,
  "write_unit_tests": false,
  "options": {
    "ignoreSyntaxCheck": false,
    "addFilenames": true,
    "addCommonJS": true,
    "unknownTypes": "runtimeError"
  }
}
JSON

# abaplint writes the same errors to _abaplint.json, with where each one starts and ends.
if ! abaplint --fix --outformat json --outfile _abaplint.json > _abaplint.txt 2>&1; then
    grep -e '^[^ ]*\[[0-9]*, [0-9]*\] - ' -e '^abaplint: ' _abaplint.txt | sed 's/, [0-9]* file(s) analyzed$//' >&2
    node "${runner_dir}/bin/build-errors.mjs" abaplint _abaplint.json _abaplint.txt
    exit 1
fi

# The transpiler adds a line hook before each statement of zcl_main, so bin/run-program.mjs can report each line.
if ! node "${runner_dir}/bin/transpile-traced.cjs" zcl_main.clas.abap > _transpile.txt 2>&1; then
    sed '/at Transpiler.validate/,$d' _transpile.txt >&2
    node "${runner_dir}/bin/build-errors.mjs" transpiler _transpile.txt
    exit 1
fi

# The compiled files import @abaplint/runtime, and Node looks for it from their folder upwards.
mkdir -p node_modules/@abaplint || exit 1
ln -s "${runner_dir}/node_modules/@abaplint/runtime" node_modules/@abaplint/runtime
