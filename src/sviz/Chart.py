from __future__ import annotations

from .Bars import Bars
from .HeatMap import HeatMap
from .Samples import Line, Points
from .Window import Window


class Chart( Window ):
    """Curves, measures, bars and maps of values over the same two axes.

    log, xlog       the scale one starts with, for y and for x ( the page has a button for y )
    xlabel, ylabel  what the axes are; `\\( … \\)` is a formula there, as in every title and name
    stacked         the bars of several items one on the other, instead of side by side ( the page has a button )
    height          in pixels; else what the page gives
    x_is_instant    x is what `at` says elsewhere in the view: the instant shown is marked, and a click goes to another. The name of an axis when the
                    view has several; True is the last one
    """
    kind = "chart"

    def __init__( self, view, title = "", *, log = False, xlog = False, xlabel = "", ylabel = "", stacked = False, height = None, x_is_instant = False, **of_window ):
        super().__init__( view, title, log = log, xlog = xlog, xlabel = xlabel, ylabel = ylabel, stacked = stacked, height = height,
                          x_is_instant = x_is_instant, **of_window )

    def line( self, name = "", *, color = None ) -> Line:
        return Line( self, name, color = color )

    def points( self, name = "", *, color = None ) -> Points:
        return Points( self, name, color = color )

    def bars( self, name = "", *, color = None, numbers = False ) -> Bars:
        return Bars( self, name, color = color, numbers = numbers )

    def heatmap( self, name = "", *, map = "viridis", log = False, between = None, numbers = False ) -> HeatMap:
        return HeatMap( self, name, map = map, log = log, between = between, numbers = numbers )
