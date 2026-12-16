from __future__ import annotations

from . import arrays
from .Edges import _indices
from .Shape import Shape


class Faces( Shape ):
    """Flat polygons, with any number of corners. `edges` draws their contours too."""
    kind = "faces"

    def __init__( self, scene, name = "", *, edges = False, **options ):
        super().__init__( scene, name, edges = edges, **options )

    def set( self, positions, faces, *, colors = None, fields = None, box = Shape.OWN, at = None ):
        """these faces in place of the ones before; with `at`, from this instant on, until the next `set`

        positions   [ n, d ]
        faces       the positions of the corners of each one, in order around it: [ m, k ], or lists of any lengths
        colors, fields, box   see `Shape`, one per face
        """
        import numpy as np
        p = arrays.array( positions, None, None, name = "positions" )
        if hasattr( faces, "shape" ) or len( { len( f ) for f in faces } ) == 1:
            f = _indices( faces, len( p ), None )
            start, nb = np.arange( len( f ) + 1 ) * f.shape[ 1 ], len( f )
        else:
            start, nb = np.cumsum( [ 0, *( len( f ) for f in faces ) ] ), len( faces )
            f = _indices( np.concatenate( [ np.asarray( f ) for f in faces ] ) if nb else np.zeros( 0, "i4" ), len( p ) )
        self._set( self._said( nb, p, colors, fields, box, corner = f.reshape( -1 ).astype( "i4" ), start = start.astype( "i4" ) ), at )
