from __future__ import annotations

from . import arrays
from .columns import column, is_scalar
from .Item import Item
from .Picture import MAPS


class HeatMap( Item ):
    """Values over two axes, as colours: an error for every pair of parameters, a histogram at every pass, a matrix. Under the curves of its chart.

    map       the colours: "grey", "viridis", "inferno", or "coolwarm", whose middle is 0 unless `between` says otherwise
    log       the colours follow the logarithm of the values; those that are not positive are left out
    between   ( a, b ), the values of the two ends of the colours; by default the extreme ones, of all the instants
    numbers   each value is written in its cell, where there is room
    """
    kind = "heatmap"

    def __init__( self, chart, name = "", *, map = "viridis", log = False, between = None, numbers = False ):
        if map not in MAPS:
            raise ValueError( f"map: one of { MAPS } is expected, not { map!r}" )
        self.said = None                             # how x was said ( "index", "names", "centres", "edges" ), its last value, the number of values along y
        super().__init__( chart, name, map = map, log = log, between = None if between is None else [ float( v ) for v in between ], numbers = numbers )

    def set( self, values, x = None, y = None, at = None ):
        """these values in place of the ones before; with `at`, from this instant on, until the next `set`

        values   [ nx, ny ], the one at x[ i ] and y[ j ] in values[ i, j ]; what is not finite is a hole
        x, y     for each axis, increasing: as many values as there are cells, their middles; one more, their edges; or names. By default 0, 1, 2…
                 Names along y are read downwards, as the rows of a table
        """
        a = arrays.array( values, None, None, name = "values" )
        along_x, along_y = _axis( x, a.shape[ 0 ], "x" ), _axis( y, a.shape[ 1 ], "y" )
        self._set( { **self._part( a ), **self._said( "x", along_x ), **self._said( "y", along_y ) }, at )
        self.said = ( along_x[ 0 ], along_x[ 1 ][ -1 ] if along_x[ 0 ] in ( "centres", "edges" ) and len( along_x[ 1 ] ) else None, a.shape[ 1 ] )

    def add( self, values, x = None, y = None ):
        """one more column, [ ny ], at `x`; or several, [ n, ny ]. `x` is said as it was before: the next middle, edge or name; `y` the first time only"""
        a = arrays.array( values )
        a = a[ None ] if a.ndim == 1 else arrays.array( a, None, None, name = "values" )
        if isinstance( x, str ) or x is not None and is_scalar( x ):
            x = [ x ]
        if self.said is None:
            if x is not None and len( x ) != len( a ):
                raise ValueError( f"x: { len( a ) } values are expected, not { len( x ) }" )
            return self.set( a, x, y )
        how, last, ny = self.said
        if y is not None:
            raise ValueError( "y is said with the first values only" )
        if a.shape[ 1 ] != ny:
            raise ValueError( f"{ ny } values along y are expected, not { a.shape[ 1 ] }" )
        along_x = _axis( x, len( a ), "x", edges = False )
        if along_x[ 0 ] != ( "centres" if how == "edges" else how ):
            raise ValueError( f"x was said by { how }: the same is expected" )
        if last is not None and len( a ) and not along_x[ 1 ][ 0 ] > last:
            raise ValueError( f"x: more than { last } is expected, not { along_x[ 1 ][ 0 ] }" )
        self._add( { **self._part( a ), **self._said( "x", along_x ) } )
        if last is not None and len( a ):
            self.said = ( how, along_x[ 1 ][ -1 ], ny )

    def _part( self, a ) -> dict:
        lowest, highest, least = _extremes( a )
        return { "values": self.view._array( arrays.single( a ), exact = True ), **( { } if lowest is None else { "range": [ lowest, highest ] } ), **( { } if least is None else { "least": least } ) }

    def _said( self, axis, along ) -> dict:
        how, values = along
        return { } if how == "index" else { axis + "names": values } if how == "names" else { axis: self.view._numbers( values ) }


def _axis( given, n, axis, edges = True ):
    """( how the cells are placed along an axis, what says it )"""
    if given is None:
        return "index", None
    given = list( given ) if not hasattr( given, "__array__" ) else given
    if len( given ) and isinstance( given[ 0 ], str ):
        if len( given ) != n:
            raise ValueError( f"{ axis }: { n } names are expected, not { len( given ) }" )
        return "names", [ str( v ) for v in given ]
    values = column( given )
    if len( values ) != n and not ( edges and len( values ) == n + 1 ):
        raise ValueError( f"{ axis }: { n } values are expected{ f', or { n + 1 } edges' if edges else '' }, not { len( values ) }" )
    if not all( a < b for a, b in zip( values, values[ 1: ] ) ):
        raise ValueError( f"{ axis }: increasing values are expected" )
    return "centres" if len( values ) == n else "edges", values


def _extremes( a ):
    """the lowest and the highest of what is finite, and the least of what is positive when the lowest is not: where a log scale begins"""
    import numpy as np
    a = a[ np.isfinite( a ) ]
    if not a.size:
        return None, None, None
    lowest, highest = float( a.min() ), float( a.max() )
    return lowest, highest, float( a[ a > 0 ].min() ) if lowest <= 0 < highest else None
