"""Numbers as the page reads them: a few in the journal itself, many in a file of `data/`.

numpy is never imported here: what numpy ( torch, jax… ) holds is read through it, the rest with the standard library.
"""
from __future__ import annotations

import math
import sys
from array import array

INLINE = 256          # up to that many numbers are written in the journal

TYPES  = { "d": "f8", "f": "f4" }


def column( values ) -> array:
    """`values` ( a list, a range, an iterator, or what has `__array__` ) as doubles, in one dimension"""
    if isinstance( values, array ) and values.typecode == "d":
        return values
    if hasattr( values, "detach" ):                  # a torch tensor, maybe on a card and in a graph
        values = values.detach().cpu()
    if hasattr( values, "__array__" ):
        import numpy as np
        values = np.ascontiguousarray( values, np.float64 )
        if values.ndim > 1:
            raise ValueError( f"one dimension expected, not an array of shape { values.shape }" )
        return array( "d", values.tobytes() )
    return array( "d", values )


def is_scalar( value ) -> bool:
    """a number, or an array without dimension"""
    return not hasattr( value, "__len__" ) and not hasattr( value, "__next__" ) or getattr( value, "ndim", None ) == 0


def number( value: float ):
    """JSON has neither nan nor infinity: both are said null, a hole in the curve"""
    value = float( value )
    return value if math.isfinite( value ) else None


def little_endian( values: array ) -> bytes:
    if sys.byteorder == "big":
        values = array( values.typecode, values )
        values.byteswap()
    return values.tobytes()
