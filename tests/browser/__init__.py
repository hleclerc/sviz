"""Pages in a real browser, for the tests: Electron's Chromium, never a browser someone uses."""
import json
import os
import subprocess
import time
from pathlib import Path

from sviz.Server import Files, Server

HERE = Path( __file__ ).resolve().parent


def electron():
    """$SVIZ_ELECTRON, the one of this checkout ( npm install electron ), or the one of atelier beside it; None when there is none"""
    if os.environ.get( "SVIZ_ELECTRON" ):
        return os.environ[ "SVIZ_ELECTRON" ]
    root = HERE.parent.parent
    for place in ( root, root.parent / "atelier" ):
        dist = place / "node_modules/electron/dist"
        for program in ( dist / "Electron.app/Contents/MacOS/Electron", dist / "electron" ):
            if program.exists():
                return str( program )


class Browser:
    def __init__( self ):
        env = { k: v for k, v in os.environ.items() if k != "ELECTRON_RUN_AS_NODE" } | { "ELECTRON_DISABLE_SECURITY_WARNINGS": "1" }
        self.process = subprocess.Popen( [ electron(), str( HERE / "main.cjs" ) ], stdin = subprocess.PIPE, stdout = subprocess.PIPE, stderr = subprocess.DEVNULL, text = True, env = env )
        self._answer()

    def _answer( self ):
        for line in self.process.stdout:
            if line.startswith( "SVIZ " ):
                r = json.loads( line[ 5: ] )
                if not r[ "ok" ]:
                    raise RuntimeError( r[ "error" ] )
                return r.get( "value" )
        raise RuntimeError( "the browser went away" )

    def _do( self, order, **args ):
        self.process.stdin.write( json.dumps( { "do": order, **args } ) + "\n" )
        self.process.stdin.flush()
        return self._answer()

    def open( self, url, **size ): return self._do( "open", url = url, **size )
    def js( self, code ):          return self._do( "js", code = code )
    def said( self ):              return [ m for m in self._do( "said" ) if "willReadFrequently" not in str( m ) ]      # that one is about the pixels the tests read
    def shot( self, file ):        return self._do( "shot", file = str( file ) )

    def until( self, code, timeout = 8 ):
        """the value of `code` once it is true"""
        end = time.time() + timeout
        while True:
            value = self.js( code )
            if value:
                return value
            if time.time() > end:
                raise AssertionError( f"never true: { code }\nthe page: { self.js( 'document.body.innerText' )[ :800 ] }\nits console: { self.said() }" )
            time.sleep( 0.05 )

    def move( self, x, y ):
        self._do( "mouse", events = [ { "type": "mouseMove", "x": round( x ), "y": round( y ) } ] )

    def drag( self, x0, y0, x1, y1 ):
        self.hold( x0, y0, x1, y1 ); self.let_go( x1, y1 )

    def hold( self, x0, y0, x1, y1 ):
        """what is at `x0`, `y0` taken to `x1`, `y1`, the button still down"""
        self._mouse( ( "mouseMove", x0, y0 ), ( "mouseDown", x0, y0 ), ( "mouseMove", ( x0 + x1 ) / 2, y1 ), ( "mouseMove", x1, y1 ) )

    def let_go( self, x, y ):
        self._mouse( ( "mouseUp", x, y ) )

    def _mouse( self, *events ):
        self._do( "mouse", events = [ { "type": kind, "x": round( x ), "y": round( y ), "button": "left", "clickCount": 1 } for kind, x, y in events ] )

    def close( self ):
        self.process.stdin.close()
        self.process.wait( 10 )


class Counted( Files ):
    """The server of sviz, that says what it sent, and may not know the ranges"""

    def do_GET( self ):
        wanted = self.headers.get( "Range", "" )
        if not self.server.ranges:
            del self.headers[ "Range" ]
        self.part = self.server.ranges and wanted and not wanted.endswith( "-" )
        super().do_GET()

    def send_header( self, name, value ):
        if name == "Content-Length" and self.headers.get( "Range" ):
            self.server.sent  += int( value )
            self.server.parts += int( value ) if self.part else 0
        super().send_header( name, value )


def serve( directory, ranges = True ):
    """a server of `directory`, on a port of this machine: ( its address, the server )"""
    server = Server( directory, Counted )
    server.ranges, server.sent, server.parts = ranges, 0, 0
    return server.url, server
