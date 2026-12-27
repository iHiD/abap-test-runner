CLASS zcl_interop DEFINITION PUBLIC FINAL CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS class_constructor.
    CLASS-METHODS exec
      IMPORTING name          TYPE string
                args          TYPE string OPTIONAL
      RETURNING VALUE(result) TYPE string.
  PRIVATE SECTION.
    CLASS-DATA calls TYPE i.
    CLASS-DATA replies TYPE i.
    CLASS-METHODS send
      IMPORTING name          TYPE string
                line          TYPE i
                args          TYPE string OPTIONAL
      RETURNING VALUE(result) TYPE string.
ENDCLASS.

CLASS zcl_interop IMPLEMENTATION.
  METHOD class_constructor.
    WRITE '@KERNEL const fs = await import("fs");'.
    WRITE '@KERNEL zcl_interop.calls.set(fs.openSync(process.env.INTEROP_CALLS, "w"));'.
    WRITE '@KERNEL zcl_interop.replies.set(fs.openSync(process.env.INTEROP_REPLIES, "r"));'.
    send( name = `program_started` line = 0 ).
  ENDMETHOD.

  METHOD exec.
    DATA line TYPE i.
    " Three frames up is the student's code: it called the generated method, which called this.
    " The frame names a line of the JavaScript that the ABAP was turned into, and that file's source map gives the ABAP line.
    " Only the line is looked up, because the columns in the source maps don't match the JavaScript.
    WRITE '@KERNEL const frame = /(file:\/\/.+):(\d+):\d+\)?$/.exec((new Error().stack || "").split("\n")[3] || "");'.
    WRITE '@KERNEL try {'.
    WRITE '@KERNEL   const fs = await import("fs");'.
    WRITE '@KERNEL   const {SourceMap} = await import("module");'.
    WRITE '@KERNEL   const map = new SourceMap(JSON.parse(fs.readFileSync(new URL(frame[1] + ".map"), "utf8")));'.
    WRITE '@KERNEL   line.set(map.findEntry(frame[2] - 1, 1e9).originalLine + 1);'.
    WRITE '@KERNEL } catch { line.set(0); }'.
    result = send( name = name line = line args = args ).
  ENDMETHOD.

  METHOD send.
    DATA call TYPE string.
    DATA status TYPE string.
    call = |{ name }\t{ line }|.
    IF args IS NOT INITIAL.
      call = |{ call }\t{ args }|.
    ENDIF.
    " The reply is read a byte at a time, so nothing of the next reply is taken.
    WRITE '@KERNEL const fs = await import("fs");'.
    WRITE '@KERNEL fs.writeSync(zcl_interop.calls.get(), call.get() + "\n");'.
    WRITE '@KERNEL const byte = Buffer.alloc(1);'.
    WRITE '@KERNEL const bytes = [];'.
    WRITE '@KERNEL while (fs.readSync(zcl_interop.replies.get(), byte, 0, 1, null) === 1 && byte[0] !== 10) { bytes.push(byte[0]); }'.
    WRITE '@KERNEL const reply = Buffer.from(bytes).toString("utf8");'.
    WRITE '@KERNEL const tab = reply.indexOf("\t");'.
    WRITE '@KERNEL status.set(tab < 0 ? reply : reply.slice(0, tab));'.
    WRITE '@KERNEL result.set(tab < 0 ? "" : reply.slice(tab + 1));'.
    IF status = `done`.
      WRITE '@KERNEL process.exit(0);'.
    ELSEIF status <> `ok`.
      WRITE '@KERNEL process.exit(1);'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
