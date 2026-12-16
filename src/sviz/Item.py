from __future__ import annotations


class Item:
    """What data is given to, in a window. A kind of item is a subclass that says its `kind` and what its `add` and `set` take."""

    kind = None

    def __init__( self, window, name: str = "", **options ):
        self.view   = window.view
        self.window = window
        self.name   = name
        self.id     = self.view._new_item( window, self.kind, name, options )

    def _add( self, value ):
        """more of it: the last state gets longer"""
        self.view._say( to = self.id, add = value )

    def _set( self, value, at = None ):
        """a new state: always the one seen without `at`, else the one seen from this instant on, until the next"""
        if at is None:
            self.view._say( to = self.id, set = value )
        else:
            if isinstance( at, dict ):
                raise NotImplementedError( "an instant on several axes is not there yet: give `at` one number" )
            self.view._say( to = self.id, set = value, at = float( at ) )
