CLASS zcl_main DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
ENDCLASS.

CLASS zcl_main IMPLEMENTATION.
  METHOD if_oo_adt_classrun~main.
    out->write( `Starting` ).
    steps = 2.
  ENDMETHOD.
ENDCLASS.
