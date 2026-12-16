"""Convex cells, from the half-spaces that bound them to their faces."""
from __future__ import annotations


def faces( directions, offsets, box ) -> list:
    """The faces of { x in the box : directions @ x <= offsets }, each one the corners [ k, 3 ] in order around it; in the plane, the cell
    itself, [ k, 2 ]. The box is cut by one half-space after the other, so that those that do not touch the cell cost almost nothing."""
    import numpy as np
    lo, hi = np.array( box, "f8" )
    d      = len( lo )
    if d not in ( 2, 3 ):
        raise ValueError( f"the faces of a cell are found in dimension 2 or 3, not { d }" )
    if d == 2:
        polygons = [ np.array( [ [ lo[ 0 ], lo[ 1 ] ], [ hi[ 0 ], lo[ 1 ] ], [ hi[ 0 ], hi[ 1 ] ], [ lo[ 0 ], hi[ 1 ] ] ] ) ]
    else:
        polygons = []
        for k in range( 3 ):
            i, j = ( k + 1 ) % 3, ( k + 2 ) % 3
            for end in ( lo, hi ):
                p = np.empty( ( 4, 3 ) )
                p[ :, k ], p[ :, i ], p[ :, j ] = end[ k ], [ lo[ i ], hi[ i ], hi[ i ], lo[ i ] ], [ lo[ j ], lo[ j ], hi[ j ], hi[ j ] ]
                polygons.append( p )
    directions, offsets = np.asarray( directions, "f8" ), np.asarray( offsets, "f8" )
    size = np.linalg.norm( directions, axis = 1 )
    tiny = 1e-9 * float( np.max( hi - lo ) )
    for k in np.argsort( ( offsets - directions @ ( lo + hi ) / 2 ) / np.where( size > 0, size, 1 ) ):
        if not size[ k ] > 0:
            if offsets[ k ] < 0:
                return []
            continue
        n, o = directions[ k ] / size[ k ], offsets[ k ] / size[ k ]
        out  = np.concatenate( polygons ) @ n - o
        if out.max() <= tiny:
            continue
        kept, rim, at = [], [], 0
        for p in polygons:
            v = out[ at : at + len( p ) ]; at += len( p )
            q = []
            for a, b, va, vb in zip( p, np.roll( p, -1, axis = 0 ), v, np.roll( v, -1 ) ):
                if va <= tiny:
                    q.append( a )
                    if va >= -tiny:
                        rim.append( a )
                if ( va < -tiny and vb > tiny ) or ( va > tiny and vb < -tiny ):
                    q.append( a + ( b - a ) * va / ( va - vb ) )
                    rim.append( q[ -1 ] )
            if len( q ) > 2 and np.min( np.array( q ) @ n - o ) < -tiny:      # ( else it is in the plane of the cut, or nothing is left of it )
                kept.append( np.array( q ) )
        polygons = kept
        if not polygons:
            return []
        if d == 3 and ( lid := _around( np.array( rim ), n, 10 * tiny ) ) is not None:
            polygons.append( lid )
    return polygons


def _around( points, normal, tiny ):
    """points of a plane, each one once, in order around their centre; None when they make no face"""
    import numpy as np
    _, first = np.unique( np.round( points / tiny ), axis = 0, return_index = True )
    p = points[ np.sort( first ) ]
    if len( p ) < 3:
        return None
    r = p - p.mean( axis = 0 )
    u = r[ np.argmax( ( r ** 2 ).sum( axis = 1 ) ) ]
    p = p[ np.argsort( np.arctan2( r @ np.cross( normal, u ), r @ u ) ) ]
    away = np.linalg.norm( p - np.roll( p, 1, axis = 0 ), axis = 1 ) > tiny      # two copies of a corner, on both sides of a rounding
    return p[ away ] if away.sum() > 2 else None
