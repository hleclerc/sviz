"""sviz: what a program computes, seen while it computes.

    import sviz

    view  = sviz.View( "run.view", "My run" )          # a directory, shown by any HTTP server
    chart = view.chart( "Convergence", log = True, xlabel = "passes" )
    gap   = chart.line( "gap" )
    balls = view.scene( "The balls" ).cloud( "balls" )

    for p in range( 100 ):
        gap.add( p, 0.9 ** p )                          # one more sample: the open page gets it
        balls.set( positions, radius = radii, at = p )  # what is seen from this instant on

Three levels: the view ( the directory ), its windows ( `Chart`, `Scene` ), their items ( `Line`, `Points`, `Bars`, `HeatMap`; `Cloud`, `Image`, `Edges`, `Faces`,
`Cells`, `Volume` ). Each call gives back what it made. Two verbs for the data: `add` makes it longer, `set` replaces it, from the instant
`at` on when there is one.
"""
from .Bars    import Bars
from .Cells   import Cells
from .Chart   import Chart
from .Cloud   import Cloud
from .Edges   import Edges
from .Faces   import Faces
from .HeatMap import HeatMap
from .Image   import Image
from .Item    import Item
from .Module  import Module, modules
from .Record  import Record
from .Samples import Line, Points, Samples
from .Scene   import Scene
from .Shape   import Shape
from .show    import show
from .View    import View
from .Volume  import Volume
from .Window  import Window
from .vtk     import write_vtk

__all__ = [ "Bars", "Cells", "Chart", "Cloud", "Edges", "Faces", "HeatMap", "Image", "Item", "Line", "Module", "Points", "Record", "Samples", "Scene", "Shape", "View", "Volume", "Window", "modules", "show", "write_vtk" ]
