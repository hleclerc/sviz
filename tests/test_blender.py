"""Pictures by Blender: what is left by the cut, the server, and the page that asks it. Blender itself only where it is installed."""
import json
import socket
import struct
import subprocess
import sys
import threading
import time
import types
import urllib.error
import urllib.request
import zlib
from http.server import HTTPServer
from pathlib import Path

import numpy as np
import pytest

import browser as of_tests
import sviz
from sviz.blender import geometry, launch as launching

PROGRAM = launching.program()
ASK     = "[ ...document.querySelectorAll( 'button' ) ].find( e => e.textContent === 'picture of this view' )"
OVER    = "document.querySelectorAll( '.sviz-blender' ).length"
CUT     = { "at": [ 0, 0, 0 ], "side": [ 1, 1, 1 ] }


def packed( o ):
    """what the page sends ( `packed` in blender.js )"""
    arrays = []
    def said( v ):
        if isinstance( v, np.ndarray ):
            arrays.append( v.astype( "<f4" ).reshape( -1 ) )
            return { "$": [ sum( a.size for a in arrays[ :-1 ] ), list( v.shape ) ] }
        return { k: said( x ) for k, x in v.items() } if isinstance( v, dict ) else [ said( x ) for x in v ] if isinstance( v, list ) else v
    head = json.dumps( said( o ) ).encode()
    head += b" " * ( -len( head ) % 4 )
    return struct.pack( "<I", len( head ) ) + head + b"".join( a.tobytes() for a in arrays )


def png( width, height, rgb ):
    part = lambda kind, data: struct.pack( ">I", len( data ) ) + kind + data + struct.pack( ">I", zlib.crc32( kind + data ) )
    return b"\x89PNG\r\n\x1a\n" + part( b"IHDR", struct.pack( ">IIBBBBB", width, height, 8, 2, 0, 0, 0 ) ) + part( b"IDAT", zlib.compress( ( b"\0" + bytes( rgb ) * width ) * height ) ) + part( b"IEND", b"" )


def free_port():
    with socket.socket() as s:
        s.bind( ( "127.0.0.1", 0 ) )
        return s.getsockname()[ 1 ]


def post( url, body, **headers ):
    with urllib.request.urlopen( urllib.request.Request( url, body, headers ), timeout = 120 ) as r:
        return r.read()


# ── what is left by the cut ──────────────────────────────────────────────────

def test_what_the_page_sends_is_read():
    scene = { "balls": [ { "radii": np.arange( 3. ), "centres": np.arange( 9. ).reshape( 3, 3 ) } ], "cut": None, "radius": 2 }
    read  = geometry.unpacked( packed( scene ) )
    assert read[ "cut" ] is None and read[ "radius" ] == 2
    assert all( np.array_equal( read[ "balls" ][ 0 ][ k ], v ) for k, v in scene[ "balls" ][ 0 ].items() )


def test_what_is_wholly_in_the_corner_goes():
    centres, radii = np.array( [ [ 2, 2, 2 ], [ 2, 2, .5 ], [ 2, 2, -2 ] ] ), np.ones( 3 )
    assert geometry.balls_left( centres, radii, CUT ).tolist() == [ False, True, True ]
    assert geometry.balls_left( centres, radii, { **CUT, "side": [ 1, 1, -1 ] } ).tolist() == [ True, True, False ]
    assert geometry.balls_left( centres, radii, None ).all()
    triangle = np.array( [ [ 1, 1, 1 ], [ 2, 1, 1 ], [ 1, 2, 1 ] ] )
    assert geometry.triangles_left( np.array( [ triangle, triangle - [ 0, 0, 1.5 ], triangle - [ 1.5, 0, 0 ] ] ), CUT ).tolist() == [ False, True, True ]


def test_sections_are_discs_of_the_balls():
    centres, radii = np.array( [ [ 3, 3, .6 ], [ 3, 3, 5 ], [ -3, 3, .6 ] ] ), np.ones( 3 )
    corners, of = geometry.sections( centres, radii, CUT )
    assert of.tolist() == [ 0 ]                                            # the two others do not meet a face of the corner
    assert np.allclose( corners[ 0, :, 2 ], 0 ) and np.allclose( np.linalg.norm( corners[ 0 ] - centres[ 0 ], axis = 1 ), 1 )
    assert len( geometry.sections( np.zeros( ( 1, 3 ) ), np.ones( 1 ), CUT )[ 1 ] ) == 3


def test_colours_of_a_page():
    assert np.allclose( geometry.linear( [ [ 0, 1, .5, .5 ] ] ), [ [ 0, 1, .21404, .5 ] ], atol = 1e-4 )


# ── the program ──────────────────────────────────────────────────────────────

def test_blender_takes_the_place_of_the_process( monkeypatch, tmp_path ):
    ran = []
    monkeypatch.setattr( launching.os, "name", "posix" ); monkeypatch.setattr( launching.os, "execv", lambda program, command: ran.append( command ) )
    launching.launch( [ "--port", "81", "--blender", "/opt/blender" ] )
    monkeypatch.setenv( "SVIZ_BLENDER", "/mine/blender" ); launching.launch( [ "--port", "82" ] )
    assert [ c[ 0 ] for c in ran ] == [ "/opt/blender", "/mine/blender" ] and [ c[ -1 ] for c in ran ] == [ "81", "82" ]
    assert Path( ran[ 0 ][ ran[ 0 ].index( "--python" ) + 1 ] ).is_file()
    monkeypatch.delenv( "SVIZ_BLENDER" ); monkeypatch.setenv( "PATH", str( tmp_path ) ); monkeypatch.setattr( launching, "PLACES", () )
    with pytest.raises( SystemExit, match = "not found" ): launching.launch( [ "--port", "83" ] )


# ── the server and the page, with a Blender that only says what it got ───────

class Told:
    """in the place of `stage.Stage`"""
    scenes, asked = [], []
    def __init__( self, scene ): Told.scenes.append( scene )
    def picture( self, camera, width, height, samples ):
        Told.asked.append( { "camera": camera, "width": width, "height": height, "samples": samples } )
        return png( width, height, ( 255, 0, 255 ) )


@pytest.fixture
def answers( monkeypatch ):
    """( its address, the class that answers )"""
    Told.scenes, Told.asked = [], []
    monkeypatch.setitem( sys.modules, "stage", types.SimpleNamespace( Stage = Told ) ); monkeypatch.setattr( sys, "path", sys.path[ : ] )
    for name in ( "sviz.blender.serve", "geometry" ):
        monkeypatch.delitem( sys.modules, name, raising = False )
    from sviz.blender import serve
    server = HTTPServer( ( "127.0.0.1", 0 ), serve.Answers ); threading.Thread( target = server.serve_forever, daemon = True ).start()
    yield f"http://127.0.0.1:{ server.server_port }", serve.Answers
    server.shutdown(); server.server_close()
    for name in ( "sviz.blender.serve", "geometry" ):
        sys.modules.pop( name, None )


def refused( code, *args, **headers ):
    with pytest.raises( urllib.error.HTTPError ) as e: post( *args, **headers )
    assert e.value.code == code


def test_only_the_pages_of_this_machine_are_answered( answers ):
    url, _ = answers; scene = packed( { "radius": 1 } )
    refused( 403, url + "/scene", scene, Origin = "https://example.org" ); assert not Told.scenes
    name = json.loads( post( url + "/scene", scene, Origin = "http://localhost:81" ) )[ "scene" ]
    asked = json.dumps( { "camera": {}, "width": 2, "height": 2, "samples": 1 } ).encode()
    assert post( f"{ url }/picture/{ name }", asked ).startswith( b"\x89PNG" )
    refused( 409, url + "/picture/older", asked )
    refused( 500, f"{ url }/picture/{ name }", b"{}" )
    refused( 404, url + "/other", b"" )


def test_a_picture_over_the_scene( tmp_path, browser, serve, answers ):
    url, kept = answers
    with sviz.View( tmp_path ) as view:
        scene = view.scene( "S", cut = ( 0, 0, 0 ) )
        scene.cloud( "c", color = "#ff0000" ).set( [ [ 1, 1, 1 ], [ -1, -1, -1 ] ], radius = .5 )
        scene.faces( "f", color = "#00ff00" ).set( [ [ 0, 0, 0 ], [ 1, 0, 0 ], [ 0, 1, 0 ] ], [ [ 0, 1, 2 ] ] )
    browser.open( f"{ serve( tmp_path ) }?blender={ url }", width = 800, height = 600 )
    browser.until( "document.querySelector( '.sviz-scene' )?.dataset.settled === 'true'" )
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.until( f"!!{ ASK }" ); browser.js( f"{ ASK }.click()" )
    browser.until( "document.body.innerText.includes( '128 samples, ' )" )
    assert browser.js( OVER ) == 1 and len( Told.scenes ) == 1 and [ a[ "samples" ] for a in Told.asked ] == [ 8, 128 ]
    got = Told.scenes[ 0 ]
    assert got[ "cut" ] == { "at": [ 0, 0, 0 ], "side": [ 1, 1, 1 ] } and np.allclose( got[ "balls" ][ 0 ][ "radii" ], .5 )
    assert np.allclose( got[ "balls" ][ 0 ][ "centres" ], [ [ 1, 1, 1 ], [ -1, -1, -1 ] ] ) and np.allclose( got[ "balls" ][ 0 ][ "colours" ], [ 1, 0, 0, 1 ] )
    assert got[ "faces" ][ 0 ][ "corners" ].shape == ( 3, 3 )
    box = browser.js( "( r => [ r.width, r.height ] )( document.querySelector( '.sviz-scene' ).getBoundingClientRect() )" )
    assert abs( Told.asked[ 0 ][ "width" ] / Told.asked[ 0 ][ "height" ] - box[ 0 ] / box[ 1 ] ) < .02

    kept.name = "another"                                                  # another page sent its own meanwhile: this one is sent again
    browser.js( f"{ ASK }.click()" ); browser.until( "document.body.innerText.includes( '128 samples, ' )" ); time.sleep( .3 )
    assert len( Told.scenes ) == 2 and [ a[ "samples" ] for a in Told.asked ] == [ 8, 128, 8, 128 ]

    browser.js( "document.querySelector( '.sviz-scene canvas' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'ArrowLeft' } ) )" )
    browser.until( f"{ OVER } === 0" )                                     # it is no longer a picture of what is shown
    browser.js( f"{ ASK }.click()" ); browser.until( f"{ OVER } === 1" ); time.sleep( .3 )
    assert len( Told.scenes ) == 2 and Told.asked[ -1 ][ "camera" ] != Told.asked[ 0 ][ "camera" ]       # the camera alone changed: the scene stays there


def test_whole_elements_are_chosen_by_the_page( tmp_path, browser, serve, answers ):
    with sviz.View( tmp_path ) as view:
        view.scene( "S", cut = ( 0, 0, 0 ), entire = True ).cloud( "c" ).set( [ [ .1, .1, .1 ], [ -.1, .1, .1 ], [ 1, 1, 1 ] ], radius = .5 )
    browser.open( f"{ serve( tmp_path ) }?blender={ answers[ 0 ] }" ); browser.until( "document.querySelector( '.sviz-scene' )?.dataset.settled === 'true'" )
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.until( f"!!{ ASK }" ); browser.js( f"{ ASK }.click()" ); browser.until( f"{ OVER } === 1" )
    assert Told.scenes[ 0 ][ "cut" ] is None and np.allclose( Told.scenes[ 0 ][ "balls" ][ 0 ][ "centres" ], [ [ -.1, .1, .1 ] ] )


def test_a_picture_each_time_the_view_is_at_rest( tmp_path, browser, serve, answers ):
    with sviz.View( tmp_path ) as view:
        view.scene( "S" ).cloud( "c" ).set( np.eye( 3 ), radius = .5 )
    browser.open( f"{ serve( tmp_path ) }?blender={ answers[ 0 ] }" ); browser.until( "document.querySelector( '.sviz-scene' )?.dataset.settled === 'true'" )
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.until( f"!!{ ASK }" )
    browser.js( "[ ...document.querySelectorAll( '.sviz-row' ) ].find( e => e.textContent === 'made again at rest' ).querySelector( 'input' ).click()" ); browser.until( f"{ OVER } === 1 && document.body.innerText.includes( '128 samples, ' )" )
    for turn in range( 4 ):                                                # while it turns, none is asked
        browser.js( "document.querySelector( '.sviz-scene canvas' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'ArrowLeft' } ) )" ); time.sleep( .1 )
    assert browser.js( OVER ) == 0 and len( Told.asked ) == 2
    browser.until( f"{ OVER } === 1 && document.body.innerText.includes( '128 samples, ' )" ); assert len( Told.asked ) == 4 and len( Told.scenes ) == 1


def test_errand_is_found_above_a_view_in_a_frame( tmp_path, browser, serve, monkeypatch ):
    """it answers in the directory that was opened, not in that of the view"""
    with sviz.View( tmp_path / "some/run.view" ) as view:
        view.scene( "S" ).cloud( "c" ).set( np.eye( 3 ), radius = .5 )
    ( tmp_path / ".errand" ).mkdir(); ( tmp_path / ".errand/machines" ).write_text( json.dumps( [ { "here": True, "id": "a", "name": "here" } ] ) ); asked = []
    def do_POST( self ):
        body = self.rfile.read( int( self.headers[ "Content-Length" ] ) ); asked.append( self.path )
        said = { "/.errand/srv": ( authorized, b'{"url":".errand/srv/a/b/"}' if authorized == 200 else b'{"error":"not authorized","html":"<p>to set up</p>"}' ), "/.errand/srv/a/b/scene": ( 200, b'{"scene":"s"}' ), "/.errand/srv/a/b/picture/s": ( 200, png( 4, 4, ( 255, 0, 255 ) ) ) }[ self.path ]
        self.send_response( said[ 0 ] ); self.end_headers(); self.wfile.write( said[ 1 ] )
    monkeypatch.setattr( of_tests.Counted, "do_POST", do_POST, raising = False )
    for authorized in ( 403, 200 ):
        browser.open( serve( tmp_path ) + "some/run.view/index.html" ); browser.until( "document.querySelector( '.sviz-scene' )?.dataset.settled === 'true'" )
        browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.until( "[ ...document.querySelectorAll( 'summary' ) ].some( e => e.textContent === 'Blender' )" )
        browser.js( "[ ...document.querySelectorAll( 'summary' ) ].find( e => e.textContent === 'Blender' ).click()" ); browser.until( f"!!{ ASK }" ); browser.js( f"{ ASK }.click()" )
        browser.until( f"{ OVER } === 1" if authorized == 200 else "document.querySelector( '.sviz-asked' ).textContent === 'to set up'" )
        assert browser.js( "( ( p, a ) => a.bottom <= p.bottom + 1 )( document.querySelector( '.sviz-panel' ).getBoundingClientRect(), document.querySelector( '.sviz-asked' ).getBoundingClientRect() )" )      # what is said is seen
    assert asked[ 0 ] == "/.errand/srv" and "/.errand/srv/a/b/scene" in asked; browser.said()


def test_without_errand_the_page_says_how( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        view.scene( "S" ).cloud( "c" ).set( np.eye( 3 ), radius = .5 )
    browser.open( serve( tmp_path ) ); browser.until( "document.querySelector( '.sviz-scene' )?.dataset.settled === 'true'" )
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.until( "[ ...document.querySelectorAll( 'summary' ) ].some( e => e.textContent === 'Blender' )" )
    browser.js( "[ ...document.querySelectorAll( 'summary' ) ].find( e => e.textContent === 'Blender' ).click()" ); browser.until( f"!!{ ASK }" ); browser.js( f"{ ASK }.click()" )
    browser.until( "document.querySelector( '.sviz-asked' )?.textContent.includes( 'errand open' )" ); browser.said()


# ── Blender ──────────────────────────────────────────────────────────────────

@pytest.mark.skipif( not PROGRAM, reason = "no Blender here" )
def test_blender_draws( tmp_path ):
    port = free_port(); url = f"http://127.0.0.1:{ port }"
    said = open( tmp_path / "said.txt", "w+" )
    process = subprocess.Popen( [ sys.executable, "-m", "sviz", "blender", "--port", str( port ), "--blender", PROGRAM ], stdout = said, stderr = subprocess.STDOUT, env = { **launching.os.environ, "PYTHONPATH": str( Path( sviz.__file__ ).parents[ 1 ] ) } )
    try:
        for _ in range( 120 ):
            try: urllib.request.urlopen( url + "/health" ); break
            except OSError: time.sleep( .5 ); assert process.poll() is None, ( tmp_path / "said.txt" ).read_text()
        scene = { "faces": [], "edges": [], "cut": None, "background": [ 0, 0, 0 ], "radius": 1,
                  "balls": [ { "centres": np.zeros( ( 1, 3 ) ), "radii": np.ones( 1 ), "colours": np.array( [ [ 1., 0, 0, 1 ] ] ) } ] }
        name   = json.loads( post( url + "/scene", packed( scene ) ) )[ "scene" ]
        camera = { "eye": [ 0, -4, 0 ], "right": [ 1, 0, 0 ], "up": [ 0, 0, 1 ], "front": [ 0, 1, 0 ], "parallel": True, "half": 2, "opening": .785 }
        picture = post( f"{ url }/picture/{ name }", json.dumps( { "camera": camera, "width": 80, "height": 80, "samples": 4 } ).encode() )
    finally:
        process.terminate(); process.wait( 20 ); said.close()
    image = pytest.importorskip( "PIL.Image" )
    import io
    p = np.asarray( image.open( io.BytesIO( picture ) ).convert( "RGB" ) ).astype( int )
    assert p.shape == ( 80, 80, 3 ) and p[ 40, 40, 0 ] > 100 and p[ 40, 40, 0 ] > 2 * p[ 40, 40, 1 ] and p[ 3, 3 ].max() < 30
    assert abs( ( p[ :, :, 0 ] > 40 ).sum() / 6400 - np.pi / 16 ) < .04       # half of the height is 2, the radius is 1
