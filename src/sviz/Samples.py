from __future__ import annotations

from array import array

from .columns import column, is_scalar, number
from .Item import Item


class Samples( Item ):
    """Values `y` at `x`, with or without an error: `err` on each side, or the two bounds `low` and `high`. A value that is not finite
    is a hole."""

    def add( self, x, y, err = None, low = None, high = None ):
        """one more sample, or several when `x` and `y` are arrays"""
        if is_scalar( x ) and is_scalar( y ):
            low, high = _bounds( array( "d", [ float( y ) ] ), err, low, high )
            return self._add( [ number( v ) for v in ( x, y, *( low or () ), *( high or () ) ) ] )
        self._add( self._columns( x, y, err, low, high ) )

    def set( self, x, y, err = None, low = None, high = None, at = None ):
        """these samples in place of the ones before; with `at`, from this instant on, until the next `set`"""
        self._set( self._columns( x, y, err, low, high ), at )

    def _columns( self, x, y, err, low, high ):
        x, y = column( x ), column( y )
        low, high = _bounds( y, err, low, high )
        columns = { "x": x, "y": y, **( { } if low is None else { "low": low, "high": high } ) }
        if len( { len( c ) for c in columns.values() } ) > 1:
            raise ValueError( "as many values in each are expected, not " + ", ".join( f"{ len( c ) } in { n }" for n, c in columns.items() ) )
        return { n: self.view._numbers( c ) for n, c in columns.items() }


class Line( Samples ):
    """Samples joined by a line, in the order they are given; their errors are a band around it"""
    kind = "line"


class Points( Samples ):
    """Samples drawn one by one, each with its error bar"""
    kind = "points"


def _bounds( y: array, err, low, high ):
    """the two bounds as columns, or ( None, None ) when there is no error"""
    if err is not None:
        if low is not None or high is not None:
            raise ValueError( "an error is said by `err`, or by `low` and `high`, not both" )
        err = _as_long( err, y )
        return array( "d", map( float.__sub__, y, err ) ), array( "d", map( float.__add__, y, err ) )
    if ( low is None ) != ( high is None ):
        raise ValueError( "`low` and `high` go together" )
    return ( None, None ) if low is None else ( _as_long( low, y ), _as_long( high, y ) )


def _as_long( value, y: array ) -> array:
    value = array( "d", [ float( value ) ] ) * len( y ) if is_scalar( value ) else column( value )
    if len( value ) != len( y ):
        raise ValueError( f"{ len( y ) } errors are expected, not { len( value ) }" )
    return value
