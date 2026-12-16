from __future__ import annotations

from . import arrays
from .Shape import Shape


class Edges( Shape ):
    """Segments. `width` is in pixels; `dashed` draws them in dashes."""
    kind = "edges"

    def __init__( self, scene, name = "", *, width = None, dashed = False, **options ):
        super().__init__( scene, name, width = width, dashed = dashed, **options )

    def set( self, positions, edges = None, *, closed = False, colors = None, fields = None, box = Shape.OWN, at = None ):
        """these edges in place of the ones before; with `at`, from this instant on, until the next `set`

        positions   [ n, d ]
        edges       [ m, 2 ], the positions each one joins; without it, each position is joined to the next one ( a position that is not a
                    number interrupts the line ), and the last to the first when `closed`
        colors, fields, box   see `Shape`, one per edge
        """
        import numpy as np
        p = arrays.array( positions, None, None, name = "positions" )
        if edges is None:
            n = len( p )
            e = np.stack( [ np.arange( n ), np.roll( np.arange( n ), -1 ) ], axis = 1 )[ : n if closed and n > 2 else max( n - 1, 0 ) ]
        else:
            e = _indices( edges, len( p ), 2 )
        self._set( self._said( len( e ), p, colors, fields, box, edge = e.astype( "i4" ) ), at )


def _indices( values, nb, *width ):
    i = arrays.array( values, None, *width, name = "the indices" )
    if i.size and ( i.dtype.kind not in "iu" or i.min() < 0 or i.max() >= nb ):
        raise ValueError( f"the indices are integers between 0 and { nb - 1 }, those of the positions" )
    return i
