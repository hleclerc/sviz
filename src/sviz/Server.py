"""A small server of one directory, on this machine alone."""
from __future__ import annotations

import functools
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RANGE = re.compile( r"bytes=(\d+)-(\d*)" )


class Files( SimpleHTTPRequestHandler ):
    """That of Python, with the two things it does not do: parts of files ( `Range` ), and refusing a name that is not of this machine
    ( a site whose name has been made to lead here )"""

    def log_message( self, *_ ):
        pass

    def send_head( self ):
        if self.headers.get( "Host", "" ).rsplit( ":", 1 )[ 0 ] not in ( "127.0.0.1", "localhost" ):
            return self.send_error( 403 )
        wanted, path = RANGE.fullmatch( self.headers.get( "Range", "" ) ), self.translate_path( self.path )
        if not wanted or not os.path.isfile( path ):
            return super().send_head()
        with open( path, "rb" ) as f:
            size  = os.fstat( f.fileno() ).st_size
            start = int( wanted[ 1 ] )
            f.seek( start )
            body  = f.read( int( wanted[ 2 ] or size ) + 1 - start ) if start < size else b""
            last  = self.date_time_string( os.fstat( f.fileno() ).st_mtime )
        self.send_response( 206 if body else 416 )
        self.send_header( "Content-Range", f"bytes { start }-{ start + len( body ) - 1 }/{ size }" if body else f"bytes */{ size }" )
        self.send_header( "Content-Length", str( len( body ) ) )
        self.send_header( "Last-Modified", last )
        self.end_headers()
        self.wfile.write( body )

    def end_headers( self ):
        self.send_header( "Cache-Control", "no-cache" )          # a view may be written again
        super().end_headers()


class Server( ThreadingHTTPServer ):
    """`directory`, at `url`, until `close`, or until the program ends"""
    daemon_threads = True

    def __init__( self, directory, files = Files ):
        super().__init__( ( "127.0.0.1", 0 ), functools.partial( files, directory = os.fspath( directory ) ) )
        self.url = f"http://127.0.0.1:{ self.server_address[ 1 ] }/"
        threading.Thread( target = self.serve_forever, daemon = True ).start()

    def close( self ):
        self.shutdown()
        self.server_close()
