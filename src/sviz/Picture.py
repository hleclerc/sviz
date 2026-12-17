from __future__ import annotations

from . import arrays
from .Item import Item

MAPS = ( "grey", "viridis", "inferno", "coolwarm", "cyclic" )


class Picture( Item ):
    """Values on a regular grid.

    corners   ( the lowest, the highest ) of the box the grid fills; by default one unit per value, from 0
    map       the colours: "grey", "viridis", "inferno", "coolwarm", whose middle is 0 unless `between` says otherwise, or "cyclic", the same at both ends: for angles
    between   ( a, b ), the values of the two ends of the colours; by default those found in the data
    framed, shown   see `Shape`
    """

    def __init__( self, scene, name = "", *, corners = None, map = None, between = None, opacity = 1.0, framed = True, shown = True, **options ):
        if map is not None and map not in MAPS:
            raise ValueError( f"map: one of { MAPS } is expected, not { map!r}" )
        self.corners = None if corners is None else [ [ float( v ) for v in c ] for c in corners ]
        super().__init__( scene, name, corners = self.corners, map = map,
            between = None if between is None else [ float( v ) for v in between ], opacity = None if opacity == 1 else float( opacity ), unframed = not framed, hidden = not shown, **options )

    def _values( self, a, range, **more ):
        a, unit = arrays.picture( a )
        return { "values": self.view._array( a, exact = True ), **( { } if unit == 1 else { "unit": unit } ), "range": range, **more }
