"""sviz: what a program computes, seen while it computes.

    import sviz

    view  = sviz.View( "run.view", "My run" )          # a directory, shown by any HTTP server
    chart = view.chart( "Convergence", log = True, xlabel = "passes" )
    gap   = chart.line( "gap" )

    for p in range( 100 ):
        gap.add( p, 0.9 ** p )                          # one more sample: the open page gets it

Three levels: the view ( the directory ), its windows ( `Chart` ), their items ( `Line`, `Points` ). Each call gives back what it
made. Two verbs for the data: `add` makes it longer, `set` replaces it, from the instant `at` on when there is one.
"""
from .Chart   import Chart
from .Item    import Item
from .Module  import Module, modules
from .Samples import Line, Points, Samples
from .View    import View
from .Window  import Window

__all__ = [ "Chart", "Item", "Line", "Module", "Points", "Samples", "View", "Window", "modules" ]
