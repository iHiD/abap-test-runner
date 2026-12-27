CLASS zcl_main DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
  PRIVATE SECTION.
    METHODS walk.
ENDCLASS.

CLASS zcl_main IMPLEMENTATION.
  METHOD if_oo_adt_classrun~main.
    out->write( `Starting` ).
    walk( ).
    zcl_maze=>turn_left( ).
    out->write( `Finished` ).
  ENDMETHOD.

  METHOD walk.
    WHILE zcl_maze=>can_move( ) = abap_true.
      zcl_maze=>move( ).
    ENDWHILE.
  ENDMETHOD.
ENDCLASS.
