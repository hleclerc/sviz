from __future__ import annotations

from . import arrays
from .Picture import Picture


class Image( Picture ):
    """Values on a grid of the plane, or a photograph; under everything else in 2D. With corners in 3D, equal along one axis, it is a slice
    across this axis."""
    kind = "image"

    def set( self, values, at = None ):
        """this image in place of the one before; with `at`, from this instant on, until the next `set`

        values   [ nx, ny ], the one of the column i along x and of the row j along y, upwards, in values[ i, j ] ( what is read from a
                 file of image is `a[ ::-1 ].T` ); or [ nx, ny, 3 ], bytes: red, green, blue
        """
        a = arrays.array( values )
        if a.ndim == 3 and a.shape[ 2 ] == 3 and a.dtype.str[ 1: ] == "u1":
            return self._set( { "values": self.view._array( a, exact = True ) }, at )
        a = arrays.array( values, None, None )
        self._set( self._values( a, arrays.extent( a, 0.005 ) ), at )
