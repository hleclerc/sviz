"""A view shown at once, to the one who runs the program."""
from __future__ import annotations

import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

from .Server import Server

SERVERS = { }            # directory -> the server that shows it, as long as the program runs


def show( view, height = 500 ):
    """Shows a view ( a `View`, or its directory ), also while it is still being written.

    In a notebook, in a frame of `height` pixels: the kernel serves it, so the browser must be on the same machine. Elsewhere, by `errand open` where
    errand is; else in the browser, served by this program: a script then waits, as `plt.show()` does, until Ctrl-C.
    """
    path = Path( getattr( view, "path", view ) ).resolve()
    if not ( path / "index.html" ).is_file():
        raise ValueError( f"{ path } is not a view: it has no index.html" )
    if _in_notebook():
        from IPython.display import IFrame, display
        return display( IFrame( served( path ), width = "100%", height = height ) )
    if shutil.which( "errand" ) and subprocess.run( [ "errand", "open", str( path ) ] ).returncode == 0:
        return
    url = served( path )
    webbrowser.open( url )
    if not _interactive():
        print( f"{ url } shows { path.name }; Ctrl-C to go on", file = sys.stderr )
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            pass


def served( path ) -> str:
    """the address of this directory, served by this program from now on"""
    path = Path( path ).resolve()
    if path not in SERVERS:
        SERVERS[ path ] = Server( path )
    return SERVERS[ path ].url


def _interactive():
    return hasattr( sys, "ps1" ) or bool( sys.flags.interactive )


def _in_notebook():
    """under the kernel of a notebook; not in the IPython of a terminal"""
    shell = sys.modules[ "IPython" ].get_ipython() if "IPython" in sys.modules else None
    return getattr( shell, "kernel", None ) is not None
