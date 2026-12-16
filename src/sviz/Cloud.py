from __future__ import annotations

from . import arrays
from .columns import is_scalar
from .Shape import Shape


class Cloud( Shape ):
    """Points, discs, ellipses or balls.

    density   the name of a field ( or a number ): each ball is then a particle of density `density ( 1 - r² / R² )^power` inside its radius, and
              the scene can show the sum of them, in the plane, on the faces of the cut, or integrated along the lines of sight
    """
    kind = "cloud"

    def __init__( self, scene, name = "", *, density = None, power = 1.0, **options ):
        super().__init__( scene, name, density = density, power = None if power == 1 else float( power ), **options )

    def set( self, positions, radius = None, *, matrices = None, colors = None, fields = None, box = Shape.OWN, at = None ):
        """these points in place of the ones before; with `at`, from this instant on, until the next `set`

        positions   [ n, d ]
        radius      in the units of the positions, one for all or one per point; without it they are dots, whose size is set in the page
        matrices    [ n, 2, 2 ], ellipses: each maps the unit disc onto its ellipse, in the plane
        colors, fields, box   see `Shape`
        """
        self._set( self._points( positions, radius, matrices, colors, fields, box ), at )

    def add( self, positions, radius = None, *, matrices = None, colors = None, fields = None ):
        """more points, given as in `set`"""
        self._add( self._points( positions, radius, matrices, colors, fields ) )

    def _points( self, positions, radius, matrices, colors, fields, box = Shape.OWN ):
        import numpy as np
        p = arrays.array( positions, None, None, name = "positions" )
        m = None if matrices is None else arrays.array( matrices, len( p ), 2, 2, name = "matrices" ).astype( "f4" ).reshape( -1, 4 )
        if m is not None and radius is None:             # the largest half-axis: what a pointer aims at
            radius = np.linalg.norm( m.reshape( -1, 2, 2 ), ord = 2, axis = ( 1, 2 ) ) if len( m ) else np.zeros( 0 )
        one  = radius is not None and is_scalar( radius )
        r    = None if radius is None or one else arrays.single( arrays.array( radius, len( p ), name = "radius" ) )
        line = self._said( len( p ), p, colors, fields, box, radius = r, matrix = m )
        if one:
            line[ "radius" ] = float( radius )
        if box is self.OWN and line[ "box" ] and radius is not None:
            top = float( radius ) if one else float( np.max( r, initial = 0 ) )
            line[ "box" ] = [ [ v - top for v in line[ "box" ][ 0 ] ], [ v + top for v in line[ "box" ][ 1 ] ] ]
        return line
