"""The pictures that a page asks for. Runs in Blender: blender --background --python serve.py -- --port P

    GET  /health               ok
    POST /scene                what is shown ( see `geometry.unpacked` and `stage.Stage` ) -> { "scene": its name }
    POST /picture/NAME         { camera, width, height, samples } -> PNG; 409 when this scene is no longer there: it has to be sent again

One scene is kept, the last one, and one request is answered at a time: Blender does one thing at once.
"""
from __future__ import annotations

import argparse
import json
import sys
import traceback
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert( 0, str( Path( __file__ ).resolve().parent ) )
from geometry import unpacked
from stage import Stage

LOCAL = ( "127.0.0.1", "localhost", "::1" )


class Answers( BaseHTTPRequestHandler ):
    name, stage = None, None                 # the scene that is kept

    def log_message( self, *args ):
        pass

    def _allowed( self ):
        """a page of this machine, or no page: any site may send a request to a port of the machine of who reads it"""
        origin = self.headers.get( "Origin" )
        return not origin or urlsplit( origin ).hostname in LOCAL

    def _answer( self, code, body = b"", kind = "text/plain; charset=utf-8" ):
        self.send_response( code )
        self.send_header( "Content-Type", kind )
        self.send_header( "Content-Length", str( len( body ) ) )
        if self.headers.get( "Origin" ) and self._allowed():
            self.send_header( "Access-Control-Allow-Origin", self.headers[ "Origin" ] )
            self.send_header( "Access-Control-Allow-Headers", "Content-Type" )
        self.end_headers()
        self.wfile.write( body )

    def do_OPTIONS( self ):
        self._answer( 204 if self._allowed() else 403 )

    def do_GET( self ):
        self._answer( *( ( 200, b"ok" ) if self.path.rstrip( "/" ) == "/health" else ( 404, b"POST /scene, then /picture/NAME" ) ) )

    def do_POST( self ):
        body, what = self.rfile.read( int( self.headers.get( "Content-Length", 0 ) ) ), self.path.strip( "/" ).split( "/" )
        if not self._allowed():
            return self._answer( 403, b"not for this page" )
        try:
            if what == [ "scene" ]:
                Answers.name, Answers.stage = None, None
                Answers.stage, Answers.name = Stage( unpacked( body ) ), uuid.uuid4().hex[ :12 ]
                return self._answer( 200, json.dumps( { "scene": Answers.name } ).encode(), "application/json" )
            if len( what ) == 2 and what[ 0 ] == "picture":
                if what[ 1 ] != Answers.name:
                    return self._answer( 409, b"another scene is there" )
                return self._answer( 200, Answers.stage.picture( **json.loads( body ) ), "image/png" )
        except Exception as e:
            traceback.print_exc()
            return self._answer( 500, f"{ type( e ).__name__ }: { e }".encode() )
        self._answer( 404 )


if __name__ == "__main__":
    parser = argparse.ArgumentParser( prog = "sviz blender" )
    parser.add_argument( "--port", type = int, required = True )
    port = parser.parse_args( sys.argv[ sys.argv.index( "--" ) + 1 : ] ).port
    server = HTTPServer( ( "127.0.0.1", port ), Answers )
    print( f"sviz: Blender answers on http://127.0.0.1:{ port }", flush = True )
    server.serve_forever()
