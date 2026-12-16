"""python -m sviz show VIEW               in the browser
python -m sviz vtk VIEW DIRECTORY      what the scenes of a view show, for ParaView
python -m sviz refresh DIRECTORY        the views under it, with the JavaScript of this sviz
python -m sviz blender --port P        Blender, for the pictures that a page asks for: ?blender=http://127.0.0.1:P; --blender PROGRAM says which one"""
import sys

from .refresh import refresh
from .show import show
from .vtk import write_vtk

match sys.argv[ 1: ]:
    case [ "show", view ]:
        show( view )
    case [ "vtk", view, directory ]:
        for file in write_vtk( view, directory ):
            print( file )
    case [ "refresh", directory ]:
        for page in refresh( directory ):
            print( page )
    case [ "blender", *args ]:
        from .blender.launch import launch
        launch( args )
    case _:
        sys.exit( __doc__ )
