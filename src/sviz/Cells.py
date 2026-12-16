from __future__ import annotations

from . import arrays
from .Shape import Shape


class Cells( Shape ):
    """Convex cells given by what bounds them: the points x such that `directions @ x <= offsets`. A cell may be open: it is then shown as
    far as the box of the scene. In dimension 4 and above, the page shows the cut of each one by the subspace one looks at."""
    kind  = "cells"
    EXACT = ( "direction", "offset" )

    def __init__( self, scene, name = "", *, edges = True, **options ):
        super().__init__( scene, name, bare = not edges, **options )

    def set( self, cells, *, box = None, colors = None, fields = None, at = None ):
        """these cells in place of the ones before; with `at`, from this instant on, until the next `set`

        cells    a list of ( directions [ m, d ], offsets [ m ] )
        box      ( the lowest corner, the highest one ): what they take up, when nothing else of the scene says it
        colors, fields   see `Shape`, one per cell
        """
        import numpy as np
        both = [ ( arrays.array( d, None, None, name = "directions" ), arrays.array( o, len( d ), name = "offsets" ) ) for d, o in cells ]
        if len( { d.shape[ 1 ] for d, _ in both } ) > 1:
            raise ValueError( "the cells of one item have the same dimension" )
        line = self._said( len( both ), None, colors, fields,
            direction = np.concatenate( [ d for d, _ in both ] ).astype( "f4" ) if both else np.zeros( ( 0, 3 ), "f4" ),
            offset    = np.concatenate( [ o for _, o in both ] ).astype( "f4" ) if both else np.zeros( 0, "f4" ),
            start     = np.cumsum( [ 0, *( len( o ) for _, o in both ) ] ).astype( "i4" ) )
        if box is not None:
            line[ "box" ] = [ [ float( v ) for v in corner ] for corner in box ]
        self._set( line, at )
