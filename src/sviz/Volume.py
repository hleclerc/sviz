from __future__ import annotations

from . import arrays
from .Picture import Picture


class Volume( Picture ):
    """Values on a grid of the space, 0 around it: seen on the faces of the cut, or integrated along the lines of sight, as the densities
    of a cloud are, in the same unit, so that the two can be compared.

    levels   the values whose level lines are drawn on the faces of the cut
    """
    kind = "volume"

    def __init__( self, scene, name = "", *, levels = None, **options ):
        super().__init__( scene, name, levels = None if levels is None else [ float( v ) for v in levels ], **options )

    def set( self, values, at = None ):
        """this volume in place of the one before; with `at`, from this instant on, until the next `set`

        values   [ nx, ny, nz ], the one at i along x, j along y, k along z in values[ i, j, k ]; or [ nx, ny ], in the plane
        """
        import numpy as np
        a = arrays.array( values )
        if a.ndim not in ( 2, 3 ):
            raise ValueError( f"values: the shape [ nx, ny, nz ] or [ nx, ny ] is expected, not { list( a.shape ) }" )
        if not a.size:
            raise ValueError( "values: an empty volume" )
        lo, hi  = self.corners or ( [ 0 ] * a.ndim, a.shape )
        through = max( float( np.abs( np.nansum( a, axis = k, dtype = "f8" ) ).max() ) * ( hi[ k ] - lo[ k ] ) / a.shape[ k ] for k in range( a.ndim ) )      # the largest sum along an axis
        self._set( self._values( a, [ float( np.nanmin( a ) ), float( np.nanmax( a ) ) ], through = through ), at )
