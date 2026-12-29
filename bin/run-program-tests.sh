#!/usr/bin/env sh

# Synopsis:
# Test bin/build-program.sh and bin/run-program.sh by building the programs in
# program-tests/ and running them with a stand-in for the caller on the other
# end of the two named pipes.

# Output:
# Outputs what differs from the expected calls, output and exit codes.

# Example:
# ./bin/run-program-tests.sh

exit_code=0
work_dir=$(mktemp -d)

# Copies a program's folder to a place the build can write to, and builds it.
# $1: program folder
build_program() {
    rm -rf "${work_dir}/program"
    cp -r "$1" "${work_dir}/program"
    INTEROP_CALLS="${work_dir}/build-calls" bin/build-program.sh "${work_dir}/program" > "${work_dir}/build-output" 2>&1
    build_exit_code=$?
}

# Runs the built program, records each call as name:line, and answers each one.
# The program can move twice, and the test chooses the reply to turn_left.
# $1: reply to turn_left
run_program() {
    rm -f "${work_dir}/calls" "${work_dir}/replies"
    mkfifo "${work_dir}/calls" "${work_dir}/replies"
    : > "${work_dir}/received"

    INTEROP_CALLS="${work_dir}/calls" INTEROP_REPLIES="${work_dir}/replies" \
        bin/run-program.sh "${work_dir}/program" > "${work_dir}/output" 2> "${work_dir}/error-output" &
    program=$!

    # A program that never opens the pipes would leave these opens waiting, so they run in the background.
    (
        exec 3< "${work_dir}/calls" 4> "${work_dir}/replies"
        moves=0
        while IFS= read -r event <&3; do
            name=$(printf '%s' "${event}" | cut -f 1)
            line=$(printf '%s' "${event}" | cut -s -f 2-)
            # A variable's name and value are recorded too, as @variable_changed:12:total\t2.
            case "${name}" in
                @variable_changed) printf '%s:%s:%s\n' "${name}" "$(printf '%s' "${event}" | cut -f 2)" "$(printf '%s' "${event}" | cut -f 3-)" >> "${work_dir}/received" ;;
                *) printf '%s:%s\n' "${name}" "${line}" >> "${work_dir}/received" ;;
            esac
            case "${name}" in @*) continue ;; esac
            case "${name}" in
                can_move)
                    if [ "${moves}" -lt 2 ]; then printf 'ok\ttrue\n' >&4; else printf 'ok\tfalse\n' >&4; fi
                    ;;
                move)
                    moves=$((moves + 1))
                    printf 'ok\n' >&4
                    ;;
                turn_left) printf '%b\n' "$1" >&4 ;;
                *) printf 'ok\n' >&4 ;;
            esac
        done
    ) &
    caller=$!

    wait "${program}"
    program_exit_code=$?
    # The caller stops once it has read everything the program sent, unless the program never opened the pipes.
    tries=0
    while kill -0 "${caller}" 2> /dev/null && [ "${tries}" -lt 20 ]; do
        sleep 0.1
        tries=$((tries + 1))
    done
    kill "${caller}" 2> /dev/null
    wait "${caller}" 2> /dev/null
    received=$(tr '\n' ' ' < "${work_dir}/received")
    output=$(tr '\n' ' ' < "${work_dir}/output")
}

check() {
    if [ "$2" != "$3" ]; then
        echo "$1: expected '$3', got '$2'"
        exit_code=1
    fi
}

launched="$(printf '@launched:tests.results_per_test\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line')"
# Each print arrives with its line, and its new line escaped as \n.
expected_calls="${launched} program_started:0 @line_started:10 $(printf '@stdout_written:10\tStarting\\n') @line_started:11 @line_started:17 can_move:17 @line_started:18 move:18 @line_started:17 can_move:17 @line_started:18 move:18 @line_started:17 can_move:17 @line_started:12 turn_left:12 "

echo "maze: one build, then three runs of it"
build_program program-tests/maze
check "maze: build exit code" "${build_exit_code}" 0
check "maze: build output" "$(cat "${work_dir}/build-output")" ""
# The runs below would fail if they needed the code, because only the built files are left.
rm "${work_dir}"/program/*.abap

run_program 'ok'
check "maze, ok: calls" "${received}" "${expected_calls}@line_started:13 $(printf '@stdout_written:13\tFinished\\n') "
check "maze, ok: output" "${output}" "Starting Finished "
check "maze, ok: exit code" "${program_exit_code}" 0

run_program 'done'
check "maze, done: calls" "${received}" "${expected_calls}"
check "maze, done: output" "${output}" "Starting "
check "maze, done: exit code" "${program_exit_code}" 0

run_program 'error\tYou walked into a wall'
check "maze, error: calls" "${received}" "${expected_calls}"
check "maze, error: output" "${output}" "Starting "
check "maze, error: exit code" "${program_exit_code}" 1

echo "lines: each line that runs, and each variable it changes"
build_program program-tests/lines
check "lines: build exit code" "${build_exit_code}" 0
run_program 'ok'
tab="$(printf '\t')"
check "lines: calls" "${received}" "${launched} program_started:0 @line_started:12 \
@line_started:22 @variable_changed:22:steps${tab}3 @line_started:23 can_move:23 @line_started:24 move:24 @line_started:25 @variable_changed:25:moved${tab}1 \
@line_started:22 @line_started:23 can_move:23 @line_started:24 move:24 @line_started:25 @variable_changed:25:moved${tab}2 \
@line_started:22 @line_started:23 can_move:23 \
@variable_changed:12:total${tab}2 @line_started:13 @line_started:15 @line_started:16 turn_left:16 @line_started:17 @variable_changed:17:turns${tab}1 "
check "lines: exit code" "${program_exit_code}" 0

echo "does-not-compile: the build fails and names the line"
build_program program-tests/does-not-compile
check "does-not-compile: build exit code" "${build_exit_code}" 1
if ! grep -q '^zcl_main.clas.abap\[9, ' "${work_dir}/build-output"; then
    echo "does-not-compile: the build's output doesn't name line 9"
    cat "${work_dir}/build-output"
    exit_code=1
fi

tab="$(printf '\t')"
check "does-not-compile: build events" "$(cat "${work_dir}/build-calls")" "$(printf '@launched\ttests.results_per_test\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line')
@error_raised${tab}compile${tab}9${tab}check_syntax${tab}\"steps\" not found, Target${tab}file${tab}zcl_main.clas.abap${tab}start_column${tab}5${tab}end_line${tab}9${tab}end_column${tab}10${tab}raw${tab}zcl_main.clas.abap[9, 5] - \"steps\" not found, Target (check_syntax)"

echo "does-not-compile: a run of a program that was never built"
run_program 'ok'
check "does-not-compile: run exit code" "${program_exit_code}" 1
check "does-not-compile: calls" "${received}" ""

echo "runtime-error: the error, with each place in zcl_main that was running"
build_program program-tests/runtime-error
check "runtime-error: build exit code" "${build_exit_code}" 0
run_program 'ok'
check "runtime-error: run exit code" "${program_exit_code}" 1
check "runtime-error: calls" "${received}" "${launched} program_started:0 @line_started:10 @line_started:14 @variable_changed:14:total${tab}6 \
@error_raised:runtime${tab}14${tab}cx_sy_zerodivide${tab}Division by zero. \
@error_frame_added:14${tab}zcl_main.clas.abap${tab}share \
@error_frame_added:10${tab}zcl_main.clas.abap${tab}if_oo_adt_classrun~main "

if [ ${exit_code} -eq 0 ]; then
    echo "run-program tests passed"
fi

exit ${exit_code}
