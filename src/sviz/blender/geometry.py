"""What the page sends, and what is left of it by the cut. numpy alone."""
from __future__ import annotations

import json

import numpy as np

SIDES = 48                                   # of the polygon that stands for a disc


def unpacked( body: bytes ) -> dict:
    """a JSON text with its length before it ( 4 bytes ), then the arrays of real numbers it names: { "$": [ first, shape ] }"""
    size = int.from_bytes( body[ :4 ], "little" )
    data = np.frombuffer( body, "<f4", offset = 4 + size )

    def read( v ):
        if isinstance( v, dict ) and "$" in v:
            first, shape = v[ "$" ]
            return data[ first : first + int( np.prod( shape ) ) ].reshape( shape )
        return { k: read( x ) for k, x in v.items() } if isinstance( v, dict ) else [ read( x ) for x in v ] if isinstance( v, list ) else v
    return read( json.loads( body[ 4 : 4 + size ] ) )


def linear( colours ):
    """from the colours of a page ( sRGB ) to those Blender computes with; the opacity, if any, stays"""
    c = np.array( colours, "f8" )
    rgb = c[ ..., :3 ]
    c[ ..., :3 ] = np.where( rgb <= .04045, rgb / 12.92, ( ( rgb + .055 ) / 1.055 ) ** 2.4 )
    return c


def balls_left( centres, radii, cut ):
    """which balls are not wholly in the corner taken away"""
    if cut is None:
        return np.ones( len( centres ), bool )
    inside = ( centres - np.asarray( cut[ "at" ] ) ) * np.asarray( cut[ "side" ] )      # how far in the corner, along each axis
    return ~np.all( inside >= radii[ :, None ], axis = 1 )


def triangles_left( corners, cut ):
    """which triangles [ n, 3, 3 ] are not wholly in the corner taken away, which is convex"""
    if cut is None:
        return np.ones( len( corners ), bool )
    return ~np.all( ( corners - np.asarray( cut[ "at" ] ) ) * np.asarray( cut[ "side" ] ) > 0, axis = ( 1, 2 ) )


def sections( centres, radii, cut ):
    """The discs that the faces of the cut make in the balls: ( corners [ m, SIDES, 3 ], the ball of each one [ m ] ). What goes past a face of the corner is inside its ball:
    nobody sees it."""
    at, side = np.asarray( cut[ "at" ], "f8" ), np.asarray( cut[ "side" ], "f8" )
    turn = 2 * np.pi * np.arange( SIDES ) / SIDES
    inside, corners, of = ( centres - at ) * side, [], []
    for k in range( 3 ):
        i, j = ( k + 1 ) % 3, ( k + 2 ) % 3
        n = np.nonzero( ( np.abs( inside[ :, k ] ) < radii ) & ( inside[ :, i ] > -radii ) & ( inside[ :, j ] > -radii ) )[ 0 ]
        r = np.sqrt( radii[ n ] ** 2 - inside[ n, k ] ** 2 )
        p = np.zeros( ( len( n ), SIDES, 3 ) )
        p[ :, :, k ] = at[ k ] - side[ k ] * 1e-4 * radii[ n, None ] * ( n[ :, None ] % 64 )      # ( those of balls that go into one another are not in the same plane )
        p[ :, :, i ] = centres[ n, i, None ] + r[ :, None ] * np.cos( turn )
        p[ :, :, j ] = centres[ n, j, None ] + r[ :, None ] * np.sin( turn )
        corners.append( p )
        of.append( n )
    return np.concatenate( corners ), np.concatenate( of )
