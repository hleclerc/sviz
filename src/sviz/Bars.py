from __future__ import annotations

from .along import Along
from .columns import column, is_scalar
from .Item import Item
from .Samples import bounds


class Bars( Item ):
    """Values as bars that start from 0: one per name, per number, or per interval ( a histogram ). Several in a chart stand side by side, or one on
    the other when the chart is `stacked`.

    numbers   each value is written at the end of its bar, where there is room
    """
    kind = "bars"

    def __init__( self, chart, name = "", *, color = None, numbers = False ):
        self.x, self.names = None, set()             # the cells along x; the names already given
        super().__init__( chart, name, color = color, numbers = numbers )

    def set( self, values, x = None, err = None, low = None, high = None, at = None ):
        """these values in place of the ones before; with `at`, from this instant on, until the next `set`

        x     names, or increasing numbers: as many as there are values, the middles of the bars; one more, their edges, as `numpy.histogram` gives
              them: `set( *numpy.histogram( data ) )`. By default 0, 1, 2…
        err   on each side of the value; or its two bounds, `low` and `high`
        """
        values  = column( values )
        columns = self._columns( values, err, low, high )
        x       = Along( "x", x, len( values ) )
        names   = _once( x, set() )
        self._set( { **columns, **x.journal( self.view ) }, at )
        self.x, self.names = x, names

    def add( self, values, x = None, err = None, low = None, high = None ):
        """one more bar, at `x`; or several. `x` is said as it was before: the next name, middle or edge"""
        values = column( [ values ] if is_scalar( values ) else values )
        if self.x is None:
            Along( "x", x, len( values ), edges = False )        # ( little by little, the edges cannot be known )
            return self.set( values, x, err, low, high )
        columns = self._columns( values, err, low, high )
        self.x.more( x, len( values ) )
        self.names = _once( self.x, self.names )
        self._add( { **columns, **self.x.journal( self.view ) } )

    def _columns( self, values, err, low, high ) -> dict:
        low, high = bounds( values, err, low, high )
        return { n: self.view._numbers( c ) for n, c in ( ( "values", values ), ( "low", low ), ( "high", high ) ) if c is not None }


def _once( x: Along, before: set ) -> set:
    """the names given so far: a name has one bar"""
    if x.how != "names":
        return before
    names = before | set( x.said )
    if len( names ) < len( before ) + len( x.said ):
        twice = next( n for k, n in enumerate( x.said ) if n in before or n in x.said[ : k ] )
        raise ValueError( f"x: { twice!r } is given twice" )
    return names
