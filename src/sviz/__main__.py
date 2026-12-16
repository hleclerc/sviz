"""python -m sviz show VIEW               in the browser
python -m sviz vtk VIEW DIRECTORY      what the scenes of a view show, for ParaView"""
import sys

from .show import show
from .vtk import write_vtk

match sys.argv[ 1: ]:
    case [ "show", view ]:
        show( view )
    case [ "vtk", view, directory ]:
        for file in write_vtk( view, directory ):
            print( file )
    case _:
        sys.exit( __doc__ )
