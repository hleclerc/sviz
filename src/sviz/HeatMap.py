from __future__ import annotations

from . import arrays
from .along import Along
from .Item import Item
from .Picture import MAPS


class HeatMap( Item ):
    """Values over two axes, as colours: an error for every pair of parameters, a histogram at every pass, a matrix. Under the curves of its chart.

    map       the colours: "grey", "viridis", "inferno", "coolwarm", whose middle is 0 unless `between` says otherwise, or "cyclic", the same at both ends: for angles
    log       the colours follow the logarithm of the values; those that are not positive are left out
    between   ( a, b ), the values of the two ends of the colours; by default the extreme ones, of all the instants
    numbers   each value is written in its cell, where there is room
    """
    kind = "heatmap"

    def __init__( self, chart, name = "", *, map = "viridis", log = False, between = None, numbers = False ):
        if map not in MAPS:
            raise ValueError( f"map: one of { MAPS } is expected, not { map!r}" )
        self.x, self.ny = None, 0                    # the cells along x, the number of values along y
        super().__init__( chart, name, map = map, log = log, between = None if between is None else [ float( v ) for v in between ], numbers = numbers )

    def set( self, values, x = None, y = None, at = None ):
        """these values in place of the ones before; with `at`, from this instant on, until the next `set`

        values   [ nx, ny ], the one at x[ i ] and y[ j ] in values[ i, j ]; what is not finite is a hole
        x, y     for each axis, increasing: as many values as there are cells, their middles; one more, their edges; or names. By default 0, 1, 2…
                 Names along y are read downwards, as the rows of a table
        """
        a = arrays.array( values, None, None, name = "values" )
        along_x, along_y = Along( "x", x, a.shape[ 0 ] ), Along( "y", y, a.shape[ 1 ] )
        self._set( { **self._part( a ), **along_x.journal( self.view ), **along_y.journal( self.view ) }, at )
        self.x, self.ny = along_x, a.shape[ 1 ]

    def add( self, values, x = None, y = None ):
        """one more column, [ ny ], at `x`; or several, [ n, ny ]. `x` is said as it was before: the next middle, edge or name; `y` the first time only"""
        a = arrays.array( values )
        a = a[ None ] if a.ndim == 1 else arrays.array( a, None, None, name = "values" )
        if self.x is None:
            Along( "x", x, len( a ), edges = False )             # ( little by little, the edges cannot be known )
            return self.set( a, x, y )
        if y is not None:
            raise ValueError( "y is said with the first values only" )
        if a.shape[ 1 ] != self.ny:
            raise ValueError( f"{ self.ny } values along y are expected, not { a.shape[ 1 ] }" )
        self.x.more( x, len( a ) )
        self._add( { **self._part( a ), **self.x.journal( self.view ) } )

    def _part( self, a ) -> dict:
        lowest, highest, least = _extremes( a )
        return { "values": self.view._array( arrays.single( a ), exact = True ), **( { } if lowest is None else { "range": [ lowest, highest ] } ), **( { } if least is None else { "least": least } ) }


def _extremes( a ):
    """the lowest and the highest of what is finite, and the least of what is positive when the lowest is not: where a log scale begins"""
    import numpy as np
    a = a[ np.isfinite( a ) ]
    if not a.size:
        return None, None, None
    lowest, highest = float( a.min() ), float( a.max() )
    return lowest, highest, float( a[ a > 0 ].min() ) if lowest <= 0 < highest else None
