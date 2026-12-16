from __future__ import annotations


class Window:
    """What is seen in one place of a view. A kind of window is a subclass that says its `kind`, and the module that draws it."""

    kind = None

    def __init__( self, view, title: str = "", **options ):
        self.view  = view
        self.title = title
        self.id    = view._new_window( self.kind, title, options )

    def place( self ) -> str:
        """the HTML that says where this window goes, in a page written by someone else ( `View( embedded = True )` )"""
        return f"<div class=sviz-place data-window={ self.id }></div>"
