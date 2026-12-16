"""python -m sviz vtk VIEW DIRECTORY      what the scenes of a view show, for ParaView"""
import sys

from .vtk import write_vtk

if len( sys.argv ) != 4 or sys.argv[ 1 ] != "vtk":
    sys.exit( __doc__ )
for file in write_vtk( sys.argv[ 2 ], sys.argv[ 3 ] ):
    print( file )
