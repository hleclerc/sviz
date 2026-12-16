from __future__ import annotations

import argparse
import os
import shutil
import sys
from pathlib import Path

PLACES = ( "/Applications/Blender.app/Contents/MacOS/Blender", r"C:\Program Files\Blender Foundation\Blender\blender.exe" )


def program():
    """$SVIZ_BLENDER, the one of the PATH, or where it installs itself; None when there is none"""
    return os.environ.get( "SVIZ_BLENDER" ) or shutil.which( "blender" ) or next( ( p for p in PLACES if os.path.exists( p ) ), None )


def launch( args ):
    """Blender in the place of this process. `args`: --port P [ --blender PROGRAM ]"""
    parser = argparse.ArgumentParser( prog = "sviz blender" )
    parser.add_argument( "--port", type = int, required = True )
    parser.add_argument( "--blender", help = "the program; else $SVIZ_BLENDER, the one of the PATH, or where it installs itself" )
    said   = parser.parse_args( args )
    chosen = said.blender or program()
    if not chosen:
        sys.exit( "Blender was not found: put it on the PATH, or say --blender PROGRAM" )
    command = [ chosen, "--background", "--factory-startup", "--python-exit-code", "1", "--python", str( Path( __file__ ).with_name( "serve.py" ) ), "--", "--port", str( said.port ) ]
    sys.stdout.flush()
    if os.name == "nt":                      # ( there, a program put in the place of this one would be a process of its own )
        import subprocess
        sys.exit( subprocess.call( command ) )
    os.execv( chosen, command )
