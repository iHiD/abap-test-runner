CLASS zcl_maze DEFINITION PUBLIC FINAL CREATE PRIVATE.
  PUBLIC SECTION.
    "! Moves the character one cell forward.
    CLASS-METHODS move.
    "! Turns the character 90 degrees to its left.
    CLASS-METHODS turn_left.
    "! Turns the character 90 degrees to its right.
    CLASS-METHODS turn_right.
    "! Says whether the cell ahead of the character is free.
    CLASS-METHODS can_move
      RETURNING VALUE(result) TYPE abap_bool.
    "! Says whether the cell to the character's left is free.
    CLASS-METHODS can_turn_left
      RETURNING VALUE(result) TYPE abap_bool.
    "! Says whether the cell to the character's right is free.
    CLASS-METHODS can_turn_right
      RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.

CLASS zcl_maze IMPLEMENTATION.
  METHOD move.
    zcl_interop=>exec( name = `move` ).
  ENDMETHOD.

  METHOD turn_left.
    zcl_interop=>exec( name = `turn_left` ).
  ENDMETHOD.

  METHOD turn_right.
    zcl_interop=>exec( name = `turn_right` ).
  ENDMETHOD.

  METHOD can_move.
    result = xsdbool( zcl_interop=>exec( name = `can_move` ) = `true` ).
  ENDMETHOD.

  METHOD can_turn_left.
    result = xsdbool( zcl_interop=>exec( name = `can_turn_left` ) = `true` ).
  ENDMETHOD.

  METHOD can_turn_right.
    result = xsdbool( zcl_interop=>exec( name = `can_turn_right` ) = `true` ).
  ENDMETHOD.
ENDCLASS.
