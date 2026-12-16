"""Pages in a real browser, for the tests: Electron's Chromium, never a browser someone uses."""
import functools
import http.server
import json
import os
import subprocess
import threading
import time
from pathlib import Path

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
        at = lambda kind, x, y, **more: { "type": kind, "x": round( x ), "y": round( y ), **more }
        left = { "button": "left", "clickCount": 1 }
        self._do( "mouse", events = [ at( "mouseMove", x0, y0 ), at( "mouseDown", x0, y0, **left ), at( "mouseMove", ( x0 + x1 ) / 2, y1, **left ), at( "mouseMove", x1, y1, **left ), at( "mouseUp", x1, y1, **left ) ] )

    def close( self ):
        self.process.stdin.close()
        self.process.wait( 10 )


class Ranges( http.server.SimpleHTTPRequestHandler ):
    """The server of Python, with the ranges it does not have ( `Range: bytes=N-` ), as errand and most servers do"""

    def log_message( self, *_ ): pass

    def send_head( self ):
        wanted, path = self.headers.get( "Range" ), self.translate_path( self.path )
        if not self.server.ranges or not wanted or not os.path.isfile( path ):
            return super().send_head()
        ( first, last ), size, f = wanted.removeprefix( "bytes=" ).split( "-" ), os.path.getsize( path ), open( path, "rb" )
        start, end = int( first ), min( int( last or size ), size - 1 )
        if start >= size:
            self.send_response( 416 ); self.send_header( "Content-Range", f"bytes */{ size }" ); self.send_header( "Content-Length", "0" ); self.end_headers(); f.close()
            return None
        f.seek( start )
        body = f.read( end + 1 - start ); f.close()
        self.server.parts += len( body ) if last else 0
        self.server.sent += len( body )
        self.send_response( 206 )
        for k, v in ( ( "Content-Range", f"bytes { start }-{ end }/{ size }" ), ( "Content-Length", len( body ) ), ( "Last-Modified", self.date_time_string( os.path.getmtime( path ) ) ) ):
            self.send_header( k, str( v ) )
        self.end_headers()
        self.wfile.write( body )
        return None


def serve( directory, ranges = True ):
    """a server of `directory`, on a port of this machine: ( its address, the server )"""
    server = http.server.ThreadingHTTPServer( ( "127.0.0.1", 0 ), functools.partial( Ranges, directory = str( directory ) ) )
    server.ranges, server.sent, server.parts, server.daemon_threads = ranges, 0, 0, True
    threading.Thread( target = server.serve_forever, daemon = True ).start()
    return f"http://127.0.0.1:{ server.server_address[ 1 ] }/", server
