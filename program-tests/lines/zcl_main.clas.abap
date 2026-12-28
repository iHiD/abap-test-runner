CLASS zcl_main DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
  PRIVATE SECTION.
    DATA turns TYPE i.
    METHODS walk IMPORTING steps TYPE i RETURNING VALUE(moved) TYPE i.
ENDCLASS.

CLASS zcl_main IMPLEMENTATION.
  METHOD if_oo_adt_classrun~main.
    DATA total TYPE i.
    total = walk( 3 ).
    IF total > 5.
      total = 0.
    ELSEIF total = 2.
      zcl_maze=>turn_left( ).
      turns = turns + 1.
    ENDIF.
  ENDMETHOD.

  METHOD walk.
    DO steps TIMES.
      IF zcl_maze=>can_move( ) = abap_true.
        zcl_maze=>move( ).
        moved = moved + 1.
      ENDIF.
    ENDDO.
  ENDMETHOD.
ENDCLASS.
