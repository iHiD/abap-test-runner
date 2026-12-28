CLASS zcl_main DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
  PRIVATE SECTION.
    METHODS share IMPORTING total TYPE i RETURNING VALUE(each) TYPE i.
ENDCLASS.

CLASS zcl_main IMPLEMENTATION.
  METHOD if_oo_adt_classrun~main.
    out->write( share( 6 ) ).
  ENDMETHOD.

  METHOD share.
    each = total / 0.
  ENDMETHOD.
ENDCLASS.
