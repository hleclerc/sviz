from __future__ import annotations

from . import arrays
from .Item import Item


class Shape( Item ):
    """Elements ( points, edges, faces, cells ) placed in a scene. They all take

        colors   one per element, [ n, 3 ] or [ n, 4 ]: between 0 and 1, or bytes up to 255; else the color of the item
        fields   { name: [ n ] }, values the page can colour the elements by
    """

    def __init__( self, window, name = "", *, color = None, opacity = 1.0, field = None, framed = True, **options ):
        """
        color    of CSS, for what has no other; by default one of the page
        field    the one the elements are coloured by when the page opens
        framed   False: the camera does not go back to have it in the picture
        """
        super().__init__( window, name, color = color, opacity = None if opacity == 1 else float( opacity ), field = field, unframed = not framed, **options )

    def _said( self, nb, positions, colors, fields, **arrays_ ) -> dict:
        """what the journal says of `nb` elements, from arrays already checked"""
        import numpy as np
        line = { k: self.view._array( a, exact = a.dtype.kind != "f" or k in self.EXACT ) for k, a in arrays_.items() if a is not None }
        if positions is not None:
            line[ "position" ] = self.view._array( arrays.single( positions ) )
            line[ "box" ] = arrays.box( positions )
        if colors is not None:
            c = arrays.array( colors, nb, None, name = "colors" )
            if c.shape[ 1 ] not in ( 3, 4 ):
                raise ValueError( f"colors: 3 or 4 numbers per element are expected, not { c.shape[ 1 ] }" )
            if c.dtype.kind == "f" or ( c.dtype != np.uint8 and c.max( initial = 0 ) <= 1 ):      # ( [ 1, 0, 0 ] is red, though it is made of integers )
                c = np.clip( np.round( 255 * c ), 0, 255 )
            if c.shape[ 1 ] == 3:
                c = np.concatenate( [ c, np.full( ( nb, 1 ), 255 ) ], axis = 1 )
            line[ "color" ] = self.view._array( c.astype( "u1" ) )
        if fields:
            values = { str( k ): arrays.array( v, nb, name = k ) for k, v in fields.items() }
            line[ "fields" ] = { k: self.view._array( arrays.single( v ) ) for k, v in values.items() }
            line[ "range"  ] = { k: arrays.extent( v ) for k, v in values.items() }
        return line

    EXACT = ()            # the arrays that stay as they are in a compact view
