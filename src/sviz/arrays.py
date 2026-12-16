"""Arrays as a scene shows them: single precision at most, since they are looked at. numpy is needed from here on, and imported only then."""
from __future__ import annotations

import zlib

INLINE = 64           # up to that many numbers are written in the journal
CODES  = 65534        # ( 65535 says: not a number )


def array( values, *shape, name = "values" ):
    """`values` as an array whose shape is `shape`, None there standing for any length"""
    import numpy as np
    if hasattr( values, "detach" ):                  # a torch tensor, maybe on a card and in a graph
        values = values.detach().cpu()
    a = np.asarray( values )
    if a.dtype.kind not in "fiub":
        raise ValueError( f"{ name }: numbers are expected, not { a.dtype }" )
    if len( shape ) and ( a.ndim != len( shape ) or any( n is not None and n != m for n, m in zip( shape, a.shape ) ) ):
        raise ValueError( f"{ name }: the shape { _said( shape ) } is expected, not { list( a.shape ) }" )
    return a


def _said( shape ):
    return "[ " + ", ".join( "n" if n is None else str( n ) for n in shape ) + " ]"


def single( a ):
    """what is stored of real numbers: 2 bytes when they came so, else 4"""
    return a if a.dtype.str[ 1: ] == "f2" else a.astype( "f4" )


def picture( a ):
    """( what is stored of an image or of a volume, its unit ): bytes as they are, the rest on 2 bytes, in a unit that brings it between -1 and 1;
    -2 is what is not a number"""
    import numpy as np
    if a.dtype == np.uint8:
        return a, 1.0
    a = a.astype( "f8" )
    ok  = np.isfinite( a )
    top = float( np.max( np.abs( a ), initial = 0, where = ok ) ) or 1.0
    return np.where( ok, np.where( ok, a, 0 ) / top, -2 ).astype( "f2" ), top


def box( positions ):
    """[ the lowest corner, the highest one ] of what is finite, or None"""
    import numpy as np
    ok = np.isfinite( positions ).all( axis = 1 )
    if not ok.any():
        return None
    p = positions if ok.all() else positions[ ok ]
    return [ [ float( v ) for v in p.min( axis = 0 ) ], [ float( v ) for v in p.max( axis = 0 ) ] ]


def extent( a, part = 0.01 ):
    """the values between which a colour scale goes, without the extreme ones; None when there are none"""
    import numpy as np
    a = a[ np.isfinite( a ) ]
    if a.size == 0:
        return None
    if a.size > 1_000_000:
        a = a.reshape( -1 )[ :: a.size // 1_000_000 + 1 ]
    lo, hi = ( float( v ) for v in np.quantile( a.astype( "f8" ), [ part, 1 - part ] ) )
    if not hi > lo:
        lo, hi = float( a.min() ), float( a.max() )
    return [ lo, hi ]


def codes( a ):
    """( 2-byte codes, the lowest value, the step ) of real numbers, column by column when `a` has two dimensions"""
    import numpy as np
    a  = a.astype( "f8" )
    ok = np.isfinite( a )
    lo = np.where( ok, a,  np.inf ).min( axis = 0, initial =  np.inf )
    hi = np.where( ok, a, -np.inf ).max( axis = 0, initial = -np.inf )
    lo, hi = np.where( np.isfinite( lo ), lo, 0.0 ), np.where( np.isfinite( hi ), hi, 0.0 )
    step = np.where( hi > lo, ( hi - lo ) / CODES, 1.0 )
    q = np.where( ok, np.round( ( np.where( ok, a, lo ) - lo ) / step ), CODES + 1 ).astype( "u2" )
    return q, lo.reshape( -1 ).tolist(), step.reshape( -1 ).tolist()


def little_endian( a ) -> bytes:
    return a.astype( a.dtype.newbyteorder( "<" ) ).tobytes()


def packed( a ) -> bytes:
    """deflated, the first byte of every number, then the second…: what is alike side by side"""
    import numpy as np
    b = np.frombuffer( little_endian( a ), np.uint8 ).reshape( -1, a.itemsize )
    return zlib.compress( b.T.tobytes(), 6 )


def listed( a ):
    """nested lists, for the journal: null where it is not finite, and no more digits than there are"""
    if a.ndim:
        return [ listed( v ) for v in a ]
    if a.dtype.kind != "f":
        return int( a )
    v = float( a )
    return None if v - v != 0 else float( f"{ v:.8g}" )
