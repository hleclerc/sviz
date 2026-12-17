"""How cells are placed along an axis: what maps and bars have in common."""
from __future__ import annotations

from .columns import column, is_scalar


class Along:
    """The cells of one axis, given at once or little by little.

    how    "index" ( 0, 1, 2… ), "names", "centres", or "edges": one more value than there are cells
    last   the last middle or edge, which the next ones are after
    """

    def __init__( self, axis: str, given, n: int, edges = True ):
        self.axis = axis
        self.how, self.last = None, None
        self.said = self._read( given, n, edges )

    def more( self, given, n: int ):
        """`n` more cells, said as the ones before: the next names, middles or edges"""
        self.said = self._read( given, n, edges = False )

    def _read( self, given, n, edges ):
        how, values = _placed( given, n, self.axis, edges )
        if self.how and how != ( "centres" if self.how == "edges" else self.how ):
            raise ValueError( f"{ self.axis } was said by { self.how }: the same is expected" )
        self.how = self.how or how
        if how in ( "index", "names" ):
            return values
        if self.last is not None and len( values ) and not values[ 0 ] > self.last:
            raise ValueError( f"{ self.axis }: more than { self.last } is expected, not { values[ 0 ] }" )
        if len( values ):
            self.last = values[ -1 ]
        return values

    def journal( self, view ) -> dict:
        """what the journal says of the cells read last"""
        return { } if self.how == "index" else { self.axis + "names": self.said } if self.how == "names" else { self.axis: view._numbers( self.said ) }


def _placed( given, n, axis, edges ):
    """( how the cells are placed, what says it )"""
    if given is None:
        return "index", None
    if isinstance( given, str ) or is_scalar( given ):
        given = [ given ]
    given = list( given ) if not hasattr( given, "__array__" ) else given
    if len( given ) and isinstance( given[ 0 ], str ):
        if len( given ) != n:
            raise ValueError( f"{ axis }: { n } names are expected, not { len( given ) }" )
        return "names", [ str( v ) for v in given ]
    values = column( given )
    if len( values ) != n and not ( edges and len( values ) == n + 1 ):
        raise ValueError( f"{ axis }: { n } values are expected{ f', or { n + 1 } edges' if edges else '' }, not { len( values ) }" )
    if not all( a < b for a, b in zip( values, values[ 1: ] ) ):
        raise ValueError( f"{ axis }: increasing values are expected" )
    return "centres" if len( values ) == n else "edges", values
