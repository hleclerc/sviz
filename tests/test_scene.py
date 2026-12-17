"""What a scene says in the journal, and what the page draws of it."""
import json
import math
import sys
import threading
import time
import types

import numpy as np
import pytest

import sviz
from sviz import arrays
from sviz.Followed import Followed

DRAWN = "[ ...document.querySelectorAll( '.sviz-scene' ) ].every( e => e.dataset.settled === 'true' ) && document.querySelectorAll( '.sviz-scene' ).length === %d"
SEEN  = """( k => { const c = document.querySelectorAll( '.sviz-scene canvas' )[ k ], a = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data; let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for ( let i = 0; i < a.length; i += 4 ) if ( a[ i ] + a[ i + 1 ] + a[ i + 2 ] > 30 ) { const x = i / 4 % c.width, y = Math.floor( i / 4 / c.width ); n++; x0 = Math.min( x0, x ); x1 = Math.max( x1, x ); y0 = Math.min( y0, y ); y1 = Math.max( y1, y ); }
    return { n, w: x1 - x0 + 1, h: y1 - y0 + 1, x: ( x0 + x1 + 1 ) / 2, y: ( y0 + y1 + 1 ) / 2, W: c.width, H: c.height }; } )"""
PIXEL = "( ( k, x, y ) => { const c = document.querySelectorAll( '.sviz-scene canvas' )[ k ], s = c.width / c.clientWidth; return [ ...c.getContext( '2d' ).getImageData( Math.round( x * s ), Math.round( y * s ), 1, 1 ).data ].slice( 0, 3 ); } )"
PLACE = "( k => ( r => [ r.x, r.y, r.width, r.height ] )( document.querySelectorAll( '.sviz-scene canvas' )[ k ].getBoundingClientRect() ) )"


def lines( path ):
    return [ json.loads( l ) for l in ( path / "view.jsonl" ).read_text().splitlines() ]


def shown( browser, url, nb = 1, **size ):
    browser.open( url, **size )
    browser.until( DRAWN % nb )


def apart( a, b ):
    return max( abs( x - y ) for x, y in zip( a, b ) )


# ── the journal ──────────────────────────────────────────────────────────────

def test_what_a_cloud_says( tmp_path ):
    with sviz.View( tmp_path ) as view:
        c = view.scene( "S", cut = True ).cloud( "c", color = "#fff", field = "t" )
        c.set( [ [ 0, 0, 1 ], [ 1, 2, 3 ] ], radius = .5, fields = { "t": [ 1, float( "nan" ) ] }, colors = [ [ 1, 0, 0 ], [ 0, 1, .5 ] ], at = 3 )
        c.add( np.zeros( ( 1000, 3 ) ) )
    _, w, i, a, b, _ = lines( tmp_path )
    assert w == { "id": 1, "window": "scene", "title": "S", "cut": True } and i == { "id": 2, "item": "cloud", "of": 1, "name": "c", "color": "#fff", "field": "t" }
    assert a[ "at" ] == 3 and a[ "set" ] == { "position": [ [ 0, 0, 1 ], [ 1, 2, 3 ] ], "radius": .5, "box": [ [ -.5, -.5, .5 ], [ 1.5, 2.5, 3.5 ] ], "fields": { "t": [ 1, None ] }, "range": { "t": [ 1, 1 ] }, "color": [ [ 255, 0, 0, 255 ], [ 0, 255, 128, 255 ] ] }
    assert b[ "add" ][ "position" ] == { "file": "data/000001.bin", "type": "f4", "shape": [ 1000, 3 ] } and ( tmp_path / "data/000001.bin" ).stat().st_size == 12000


@pytest.mark.parametrize( "wrong, said", [
    ( lambda s: s.cloud().set( [ 1, 2, 3 ] ), "shape" ),
    ( lambda s: s.cloud().set( np.zeros( ( 4, 3 ) ), radius = [ 1, 2 ] ), "radius" ),
    ( lambda s: s.cloud().set( np.zeros( ( 4, 3 ) ), fields = { "rho": [ 1 ] } ), "rho" ),
    ( lambda s: s.edges().set( np.zeros( ( 4, 3 ) ), [ [ 0, 4 ] ] ), "between 0 and 3" ),
    ( lambda s: s.faces().set( np.zeros( ( 4, 3 ) ), [ [ 0, 1, 2 ], [ 0, 1, 2, 9 ] ] ), "between 0 and 3" ),
    ( lambda s: s.image().set( np.zeros( ( 4, 4, 4 ) ) ), "shape" ),
    ( lambda s: s.image( map = "rainbow" ), "map" ),
    ( lambda s: s.cells().set( [ ( np.eye( 3 ), [ 1, 2 ] ) ] ), "offsets" ),
    ( lambda s: s.view.scene( show = "inside" ), "show" ),
    ( lambda s: s.view.scene( octant = "+" ), "octant" ),
] )
def test_wrong_arrays_are_refused( tmp_path, wrong, said ):
    with sviz.View( tmp_path ) as view, pytest.raises( ValueError, match = said ):
        wrong( view.scene() )


def test_pictures_are_stored_on_two_bytes( ):
    a, unit = arrays.picture( np.array( [ [ 3e8, -1e8, np.nan ] ] ) )
    assert a.dtype == np.float16 and unit == 3e8 and abs( float( a[ 0, 1 ] ) * unit + 1e8 ) < 1e5 and a[ 0, 2 ] == -2
    b = np.zeros( ( 2, 2 ), np.uint8 )
    assert arrays.picture( b )[ 0 ] is b


def test_codes_of_a_compact_view( ):
    a = np.random.default_rng( 0 ).normal( size = ( 500, 3 ) ).astype( "f4" ) * [ 1, 100, 0 ]; a[ 7, 1 ] = np.nan
    q, lo, step = arrays.codes( a )
    back = np.where( q == 65535, np.nan, q * np.array( step ) + lo )
    assert np.nanmax( np.abs( back - a ) / [ 1, 100, 1 ] ) < 1e-4 and np.isnan( back[ 7, 1 ] ) and np.isnan( back ).sum() == 1


def test_instants_on_several_axes( tmp_path ):
    with sviz.View( tmp_path, instant = ( "mass", "iteration" ) ) as view:
        c = view.scene().cloud()
        c.set( [ [ 0, 0 ] ], at = ( .1, 30 ) ); c.set( [ [ 0, 0 ] ], at = { "iteration": 2 } )
        for wrong in ( 3, ( 1, 2, 3 ), { "masse": 1 }, { } ):
            with pytest.raises( ValueError ):
                c.set( [ [ 0, 0 ] ], at = wrong )
    assert [ l[ "at" ] for l in lines( tmp_path ) if "at" in l ] == [ [ .1, 30 ], [ None, 2 ] ]


def test_a_run_names_its_view_again( tmp_path, monkeypatch ):
    said = []
    fake = types.SimpleNamespace( view = lambda path, **more: said.append( ( path, more, ( tmp_path / "view.jsonl" ).read_text().count( "\n" ) ) ), Static = lambda page: page )
    monkeypatch.setitem( sys.modules, "errand", fake ); monkeypatch.setenv( "ERRAND_STEPS", "x" )
    view = sviz.View( tmp_path, "T" ); gap = view.chart().line()
    assert len( said ) == 1 and said[ 0 ][ 0 ] == str( tmp_path ) and said[ 0 ][ 1 ] == { "title": "T", "last": "view.jsonl", "open": "index.html" }
    for i in range( 500 ):
        gap.add( i, i )
    assert len( said ) == 1                                      # not at each line
    view.close()
    assert len( said ) == 2 and said[ 1 ][ 2 ] == 504            # but at the end, with all of them


def test_named_again_after_a_pause( ):
    times = []; f = Followed( lambda: times.append( time.monotonic() ), pause = .2 )
    for _ in range( 50 ):
        f.grown(); time.sleep( .01 )
    time.sleep( .3 ); n = len( times )
    assert 3 <= n <= 5 and min( b - a for a, b in zip( times, times[ 1: ] ) ) > .18
    time.sleep( .3 ); assert len( times ) == n


# ── the page ─────────────────────────────────────────────────────────────────

def test_a_ball( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        view.scene().cloud( color = "#ff0000" ).set( [ [ 5, 5, 5 ] ], radius = 2 )
    shown( browser, serve( tmp_path ) )
    b = browser.js( SEEN + "( 0 )" )
    assert abs( b[ "w" ] - b[ "h" ] ) <= 3 and abs( b[ "x" ] - b[ "W" ] / 2 ) < 3 and abs( b[ "y" ] - b[ "H" ] / 2 ) < 3 and abs( b[ "n" ] / ( math.pi * b[ "w" ] ** 2 / 4 ) - 1 ) < .03
    assert .45 < b[ "h" ] / b[ "H" ] < .75 and browser.said() == []


def test_in_the_plane( tmp_path, browser, serve ):
    """an image, which way up it is and its values; discs and ellipses of the right size"""
    with sviz.View( tmp_path ) as view:
        s = view.scene()
        s.image( "i", corners = ( ( 0, 0 ), ( 3, 2 ) ), between = ( 0, 5 ) ).set( np.arange( 6. ).reshape( 3, 2 ) )      # values[ i, j ] = 2 i + j
        s.cloud( "disc", color = "#00ff00" ).set( [ [ .5, .5 ] ], radius = .25 )
        s.cloud( "flat", color = "#ff0000" ).set( [ [ 1.5, .5 ] ], matrices = [ [ [ .4, 0 ], [ 0, .1 ] ] ] )
    shown( browser, serve( tmp_path ) )
    x0, y0, W, H = browser.js( PLACE + "( 0 )" )
    scale = min( W / 3, H / 2 ) * .96                             # the whole in the picture, with a margin
    at = lambda x, y: ( W / 2 + ( x - 1.5 ) * scale, H / 2 - ( y - 1 ) * scale )
    colour = lambda x, y: browser.js( f"{ PIXEL }( 0, { at( x, y )[ 0 ] }, { at( x, y )[ 1 ] } )" )
    for i in range( 3 ):
        for j in range( 2 ):
            assert apart( colour( i + .1, j + .9 ), [ 51 * ( 2 * i + j ) ] * 3 ) <= 3
    assert colour( .5 + .22, .5 ) == [ 0, 255, 0 ] and colour( .5, .5 + .28 ) != [ 0, 255, 0 ]
    assert colour( 1.5 + .37, .5 ) == [ 255, 0, 0 ] and colour( 1.5, .5 + .07 ) == [ 255, 0, 0 ] and colour( 1.5, .5 + .13 ) != [ 255, 0, 0 ]
    x, y = at( 2.5, 1.5 ); browser.move( x0 + x, y0 + y )
    assert browser.until( "( t => t.style.display === 'block' && t.textContent )( document.querySelector( '.sviz-value' ) )" ).startswith( "5 " )
    x, y = at( .5, .5 ); browser.move( x0 + x, y0 + y )
    browser.until( "document.querySelector( '.sviz-value' ).textContent.startsWith( 'disc 0' )" )


def test_gestures( tmp_path, browser, serve ):
    with sviz.View( tmp_path, layout = False ) as view:                                  # ( three windows alike, one below the other )
        a = view.scene( "a" ); b = view.scene( "b", camera = a )
        for s in ( a, b, view.scene( "c" ) ):
            s.edges( "e" ).set( [ [ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 0, 2 ] ], closed = True )
    shown( browser, serve( tmp_path ), 3, width = 850, height = 1500 )
    see = lambda: [ browser.js( SEEN + f"( { k } )" ) for k in range( 3 ) ]
    before = see(); assert before[ 0 ] == before[ 1 ] == before[ 2 ]
    x, y, w, h = browser.js( PLACE + "( 0 )" )
    browser.drag( x + w / 2, y + h / 2, x + w / 2 + 90, y + h / 2 + 40 ); time.sleep( .6 )
    after = see(); assert after[ 0 ] == after[ 1 ] != before[ 0 ] and after[ 2 ] == before[ 2 ]      # the point of view of a is that of b, not that of c
    browser.js( "document.querySelector( '.sviz-scene canvas' ).dispatchEvent( new WheelEvent( 'wheel', { deltaY: -40, ctrlKey: true, clientX: %f, clientY: %f, bubbles: true, cancelable: true } ) )" % ( x + w / 2, y + h / 2 ) ); time.sleep( .6 )
    assert see()[ 0 ][ "w" ] > 1.2 * after[ 0 ][ "w" ]                          # the width: the height may reach the edges of the window
    browser.js( "document.querySelector( '.sviz-scene canvas' ).dispatchEvent( new MouseEvent( 'dblclick' ) )" ); time.sleep( .4 )
    assert see() == before


WHEEL = "( o => { const e = new WheelEvent( 'wheel', { deltaY: -40, bubbles: true, cancelable: true, ...o } ); document.querySelector( '.sviz-scene canvas' ).dispatchEvent( e ); return e.defaultPrevented; } )"
NAV   = "[ ...document.querySelectorAll( '.sviz-nav' ) ]"

def test_the_wheel_is_for_the_page_until_the_switch_is_on( tmp_path, browser, serve ):
    with sviz.View( tmp_path / "v.view" ) as view:
        for name in "ab":
            view.scene( name ).cloud().set( [ [ 0, 0, 0 ], [ 1, 1, 1 ] ], radius = .3 )
    url = serve( tmp_path )
    shown( browser, url + "v.view/", 2 )
    assert browser.js( WHEEL + "( {} )" ) and browser.js( NAV + ".every( b => b.getAttribute( 'aria-pressed' ) === 'true' )" )         # alone in its page
    ( tmp_path / "index.html" ).write_text( "<iframe src='v.view/index.html' style='width:900px;height:600px'></iframe>" )
    browser.open( url ); inside = lambda code: browser.js( f"frames[ 0 ].eval( { json.dumps( code ) } )" )
    browser.until( "frames[ 0 ].document.querySelectorAll( '.sviz-nav' ).length === 1" ); time.sleep( .5 )
    inside( "document.querySelector( '.sviz-scene canvas' ).focus()" )                  # whether one clicked there or not
    assert inside( WHEEL + "( { ctrlKey: true } )" )                                     # a pinch is always for the scene
    assert not inside( WHEEL + "( {} )" ) and inside( NAV + "[ 0 ].classList.contains( 'pulse' )" )
    inside( NAV + "[ 0 ].click()" )                                                     # one switch for the page
    assert inside( WHEEL + "( {} )" ) and inside( WHEEL + "( { ctrlKey: true } )" )
    inside( NAV + "[ 0 ].click()" ); assert not inside( WHEEL + "( {} )" )
    inside( "document.querySelector( '.sviz-title' ).click()" ); inside( "document.querySelector( '[data-tool=large]' ).click()" ); assert inside( WHEEL + "( {} )" )      # it fills the page


def test_values_and_names( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        s = view.scene()
        s.cloud( "left" , field = "t" ).set( [ [ 0, 0 ], [ 0, 1 ] ], radius = .4, fields = { "t": [ 0., 10 ] } )
        s.cloud( "right", color = "#00ff00" ).set( [ [ 2, 0 ], [ 2, 1 ] ], radius = .4 )
    shown( browser, serve( tmp_path ) )
    x0, y0, W, H = browser.js( PLACE + "( 0 )" ); scale = min( W / 2.8, H / 1.8 ) * .96
    colour = lambda x, y: browser.js( f"{ PIXEL }( 0, { W / 2 + ( x - 1 ) * scale }, { H / 2 - ( y - .5 ) * scale } )" )
    assert apart( colour( 0, 0 ), [ 53, 95, 141 ] ) < 8 and apart( colour( 0, 1 ), [ 253, 231, 37 ] ) < 8 and colour( 2, 0 ) == [ 0, 255, 0 ]
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.js( "document.querySelectorAll( '.sviz-names button' )[ 1 ].click()" ); time.sleep( .3 )
    assert colour( 2, 0 ) == [ 0, 0, 0 ]
    browser.js( "( e => { e.value = ''; e.onchange(); } )( document.querySelector( '.sviz-panel select' ) )" ); time.sleep( .3 )
    assert apart( colour( 0, 0 ), [ 0x33, 0x8c, 0xed ] ) < 3                   # its own colour


def test_the_colours_of_a_field_are_said( tmp_path, browser, serve ):
    with pytest.raises( ValueError, match = "map" ):
        sviz.View( tmp_path / "wrong" ).scene( map = "jet" )
    with sviz.View( tmp_path ) as view:             # angles: the two ends are the same colour, though only 0 and 45 are there
        s = view.scene( map = "cyclic", between = ( 0, 60 ) )
        s.faces( field = "angle" ).set( [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ], [ 2, 0 ], [ 3, 0 ], [ 3, 1 ], [ 2, 1 ], [ 4, 0 ], [ 5, 0 ], [ 5, 1 ], [ 4, 1 ] ],
                                        [ [ 0, 1, 2, 3 ], [ 4, 5, 6, 7 ], [ 8, 9, 10, 11 ] ], fields = { "angle": [ 0., 60., 30. ] } )
    shown( browser, serve( tmp_path ) )
    x0, y0, W, H = browser.js( PLACE + "( 0 )" ); scale = min( W / 5, H / 1 ) * .96
    colour = lambda x: browser.js( f"{ PIXEL }( 0, { W / 2 + ( x - 2.5 ) * scale }, { H / 2 } )" )
    assert apart( colour( .5 ), colour( 2.5 ) ) < 3 and apart( colour( .5 ), colour( 4.5 ) ) > 60


def test_two_axes( tmp_path, browser, serve ):
    with sviz.View( tmp_path, instant = ( "mass", "step" ) ) as view:
        c = view.scene().cloud( "c", color = "#fff" )
        view.scene().cloud( "still" ).set( [ [ 0, 0 ] ], radius = 1 )
        for m in ( 1, 2 ):
            for k in range( 3 * m ):
                c.set( [ [ m, k ] ], radius = .5, at = ( m, k ) )
    shown( browser, serve( tmp_path ), 2 )
    bars = "[ ...document.querySelectorAll( '.sviz-bar' ) ].map( b => b.querySelector( 'output' ).textContent + ' / ' + b.querySelector( 'input' ).max )"
    assert browser.js( bars ) == [ "mass 2 / 1", "step 5 / 5" ]
    go = lambda k, i: ( browser.js( f"( e => {{ e.value = { i }; e.oninput(); }} )( document.querySelectorAll( '.sviz-bar input' )[ { k } ] )" ), time.sleep( .3 ) )
    go( 0, 0 ); assert browser.js( bars ) == [ "mass 1 / 1", "step 2 / 2" ]
    top = browser.js( SEEN + "( 0 )" ); go( 1, 0 ); low = browser.js( SEEN + "( 0 )" )
    assert browser.js( bars )[ 1 ] == "step 0 / 2" and low[ "y" ] > top[ "y" ] and abs( low[ "x" ] - top[ "x" ] ) < 2
    go( 0, 1 ); assert browser.js( bars ) == [ "mass 2 / 1", "step 0 / 5" ] and browser.js( SEEN + "( 0 )" )[ "x" ] > low[ "x" ]


def test_cells_are_their_faces( tmp_path, browser, serve ):
    """a cube and an open cell, from what bounds them; in dimension 4, the cut of a cell"""
    with sviz.View( tmp_path ) as view:
        cube = np.array( [ [ x, y, z ] for x in ( 0, 1 ) for y in ( 0, 1 ) for z in ( 0, 1 ) ], float )
        view.scene().faces( color = "#fff" ).set( cube, [ [ 0, 1, 3, 2 ], [ 4, 5, 7, 6 ], [ 0, 1, 5, 4 ], [ 2, 3, 7, 6 ], [ 0, 2, 6, 4 ], [ 1, 3, 7, 5 ] ] )
        d, o = np.concatenate( [ np.eye( 3 ), -np.eye( 3 ) ] ), np.array( [ 1, 1, 1, 0, 0, 0. ] )
        view.scene().cells( color = "#fff", edges = False ).set( [ ( d, o ) ], box = ( ( 0, 0, 0 ), ( 1, 1, 1 ) ) )
        d4 = np.concatenate( [ np.eye( 4 ), -np.eye( 4 ) ] )
        view.scene().cells( color = "#fff", edges = False ).set( [ ( d4, np.array( [ 1, 1, 1, 1, 0, 0, 0, 0. ] ) ) ], box = ( ( 0, 0, 0, 0 ), ( 1, 1, 1, 1 ) ) )
    shown( browser, serve( tmp_path ), 3 )
    a, b, c = ( browser.js( SEEN + f"( { k } )" ) for k in range( 3 ) )
    assert a[ "n" ] > 1000 and abs( a[ "n" ] - b[ "n" ] ) < 30 and abs( a[ "n" ] - c[ "n" ] ) < 30 and browser.said() == []
    module = next( ( tmp_path / "modules" ).glob( "scene-*.js" ) ).name
    count = browser.js( f"""import( './modules/{ module }' ).then( m => {{ const {{ Box, polyhedron, polygon }} = m.inside, b = new Box().add( [ -1, -1, -1 ], [ 2, 2, 2 ] ), s = p => p && [ p.corners.length, p.faces.length, p.edges.length ];
        const cube = [ [ 1,0,0,1 ], [ 0,1,0,1 ], [ 0,0,1,1 ], [ -1,0,0,0 ], [ 0,-1,0,0 ], [ 0,0,-1,0 ] ], r = Math.SQRT1_2;
        return [ s( polyhedron( cube, b ) ), s( polyhedron( [ ...cube, [ r,r,0,r ] ], b ) ), s( polyhedron( cube.slice( 0, 3 ), b ) ), s( polyhedron( [ [ 1,0,0,-5 ] ], b ) ), s( polygon( [ [ 1,0,0,1 ], [ 0,1,0,1 ] ], b ) ) ]; }} )""" )
    assert count == [ [ 8, 6, 12 ], [ 6, 5, 9 ], [ 8, 6, 3 ], None, [ 4, 1, 2 ] ]


def density( n, R, at ):
    g = ( np.arange( n ) + .5 ) / n * 2 - 1
    x, y, z = np.meshgrid( g, g, g, indexing = "ij" )
    return np.maximum( 0, 1 - ( ( x - at[ 0 ] ) ** 2 + ( y - at[ 1 ] ) ** 2 + ( z - at[ 2 ] ) ** 2 ) / R ** 2 )


@pytest.mark.parametrize( "show", [ "cut", "through" ] )
def test_sums_are_those_of_the_volume( tmp_path, browser, serve, show ):
    """the density of a ball, summed by the card, against the same one on a grid: their difference is nothing"""
    R, at = .7, ( .1, -.1, 0 ); options = dict( show = show, cut = True, top = 1 )
    with sviz.View( tmp_path ) as view:
        s = view.scene( "cloud", source = "cloud", **options )
        c = s.cloud( "c", density = 1 ); c.set( [ at ], radius = R )
        v = s.volume( "v", corners = ( ( -1, -1, -1 ), ( 1, 1, 1 ) ), levels = [] ); v.set( density( 96, R, at ) )
        view.scene( "volume", source = "volume", items = [ c, v ], **options ); view.scene( "difference", source = "difference", items = [ c, v ], **options )
    shown( browser, serve( tmp_path ), 3, width = 1500, height = 1000 )
    light = """( k => { const c = document.querySelectorAll( '.sviz-scene canvas' )[ k ], a = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data; let n = 0, s = 0; for ( let i = 0; i < a.length; i += 4 ) { const v = Math.max( a[ i ], a[ i + 1 ], a[ i + 2 ] ); s += v; n += v > 60 && Math.max( Math.abs( a[ i ] - a[ i + 1 ] ), Math.abs( a[ i ] - a[ i + 2 ] ) ) > 12; } return [ n, s ]; } )"""
    cloud, volume, difference = ( browser.js( light + f"( { k } )" ) for k in range( 3 ) )
    assert cloud[ 0 ] > 3000 and abs( cloud[ 0 ] - volume[ 0 ] ) < .03 * cloud[ 0 ] and abs( cloud[ 1 ] - volume[ 1 ] ) < .02 * cloud[ 1 ] and difference[ 0 ] < .02 * cloud[ 0 ]


def test_a_shared_camera_and_a_cut_of_ones_own( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        a = view.scene( cut = True ); c = a.cloud( color = "#fff" ); c.set( [ [ 0, 0, 0 ] ], radius = 1 )
        view.scene( items = [ c ], camera = a ); view.scene( items = [ c ], camera = a, cut = False )
    shown( browser, serve( tmp_path ), 3 )
    browser.js( "document.querySelectorAll( '.sviz-title' ).forEach( b => b.click() )" )
    assert browser.js( "[ ...document.querySelectorAll( '.sviz-panel button' ) ].filter( b => b.textContent === 'cut' ).map( b => b.getAttribute( 'aria-pressed' ) )" ) == [ "true", "true", "false" ]


def test_the_cut_opens_the_balls( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        s = view.scene( cut = True, camera = { "toward": ( -1, -1, -1 ) } )
        s.cloud( "out", color = "#ff0000" ).set( [ [ 0, 0, 0 ] ], radius = 1 ); s.cloud( "in", color = "#00ff00" ).set( [ [ 0, 0, 0 ] ], radius = .5 )
    shown( browser, serve( tmp_path ) )
    x, y, W, H = browser.js( PLACE + "( 0 )" ); middle = f"{ PIXEL }( 0, { W / 2 }, { H / 2 + 12 } )"
    assert browser.js( middle )[ 1 ] > 120 and browser.js( middle )[ 0 ] < 60      # the inner ball, through the corner taken away
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); browser.js( "[ ...document.querySelectorAll( '.sviz-panel button' ) ].find( b => b.textContent === 'cut' ).click()" ); time.sleep( .3 )
    assert browser.js( middle )[ 0 ] > 120 and browser.js( middle )[ 1 ] < 90


def test_a_compact_view_is_the_same( tmp_path, browser, serve ):
    rng = np.random.default_rng( 0 ); p, r = rng.uniform( -1, 1, ( 3000, 3 ) ), rng.uniform( .02, .05, 3000 )
    seen, size = [], []
    for compact in ( False, True ):
        with sviz.View( tmp_path / str( compact ), compact = compact ) as view:
            view.scene().cloud( field = "t" ).set( p, radius = r, fields = { "t": p[ :, 0 ] } )
        shown( browser, serve( tmp_path / str( compact ) ) ); seen.append( browser.js( SEEN + "( 0 )" ) ); size.append( sum( f.stat().st_size for f in ( tmp_path / str( compact ) / "data" ).iterdir() ) )
    assert size[ 1 ] < .6 * size[ 0 ] and abs( seen[ 0 ][ "n" ] - seen[ 1 ][ "n" ] ) < 100


def test_a_cloud_that_grows( tmp_path, browser, serve ):
    view = sviz.View( tmp_path ); c = view.scene().cloud( color = "#fff" )
    c.set( [ [ 0, 0 ], [ 4, 4 ] ], radius = .4 )
    browser.open( serve( tmp_path ) ); browser.until( DRAWN % 1 ); a = browser.js( SEEN + "( 0 )" )[ "n" ]
    for k in range( 1, 4 ):
        c.add( [ [ k, 0 ] ], radius = .4 ); time.sleep( .1 )
    view.close(); browser.until( "document.documentElement.dataset.sviz === 'ended'" ); time.sleep( .3 )
    assert abs( browser.js( SEEN + "( 0 )" )[ "n" ] / a - 2.5 ) < .05


def test_the_points_go_from_one_instant_to_the_next( tmp_path, browser, serve ):
    with sviz.View( tmp_path, fps = 2 ) as view:
        c = view.scene( smooth = True ).cloud( color = "#fff" )
        for t in ( 0, 1 ):
            c.set( [ [ 0, 0 ], [ 10 * t, 5 ] ], radius = 1, at = t )
    shown( browser, serve( tmp_path ) )
    browser.js( "document.querySelector( '.sviz-bar button' ).click()" )
    widths = set()
    for _ in range( 12 ):
        time.sleep( .05 ); widths.add( browser.js( SEEN + "( 0 )" )[ "w" ] )
    assert len( widths ) > 4


def test_a_copy_brought_back_now_and_then( tmp_path, browser, serve ):
    """a run on another machine: the page reads a copy, whose files are replaced whole, the journal after the others"""
    import os, shutil
    there, here = tmp_path / "there", tmp_path / "here"
    def bring():
        for f in sorted( ( f for f in there.rglob( "*" ) if f.is_file() ), key = lambda f: f.name == "view.jsonl" ):
            to = here / f.relative_to( there ); to.parent.mkdir( parents = True, exist_ok = True )
            if not to.exists() or to.stat().st_size != f.stat().st_size:
                shutil.copyfile( f, str( to ) + ".part" ); os.replace( str( to ) + ".part", to )
    view = sviz.View( there, instant = "step" ); c = view.scene().cloud( color = "#fff" ); rng = np.random.default_rng( 0 )
    step = lambda k: c.set( rng.uniform( 0, 1, ( 200 * ( k + 1 ), 2 ) ), radius = .004, at = k )
    step( 0 ); bring(); browser.open( serve( here ) ); browser.until( DRAWN % 1 )
    for k in range( 1, 4 ):
        step( k ); time.sleep( .2 ); bring()
        browser.until( f"document.querySelector( '.sviz-bar output' ).textContent === 'step { k }' && document.querySelector( '.sviz-scene' ).dataset.settled === 'true'" )
    view.close(); bring(); browser.until( "document.documentElement.dataset.sviz === 'ended'" )
    assert browser.said() == []


def test_a_box_of_its_own_and_contents_written_once( tmp_path ):
    p = np.random.default_rng( 0 ).random( ( 400, 2 ) ); far = np.concatenate( [ p, [ [ 50, 50 ] ] ] ); t = np.arange( 399 ).reshape( -1, 3 )
    with sviz.View( tmp_path ) as view:
        s = view.scene( "S" ); f, e, c = s.faces( "f" ), s.edges( "e" ), s.cloud( "c" )
        for k in range( 3 ): f.set( far, t, box = ( [ 0, 0 ], [ 1, 1 ] ), at = k ); e.set( far, np.repeat( t, 2, 1 ).reshape( -1, 2 )[ :300 ], box = None, at = k )
        c.set( np.zeros( ( 802, 2 ) ), radius = far.reshape( -1 ) )                                           # the same bytes, but not the same array
    said = [ l[ "set" ] for l in lines( tmp_path ) if "set" in l ]; files = { json.dumps( v ) for l in said for v in l.values() if isinstance( v, dict ) and "file" in v }
    assert len( list( ( tmp_path / "data" ).iterdir() ) ) == len( files ) and said[ 0 ][ "position" ] == said[ 1 ][ "position" ] == said[ 4 ][ "position" ]
    assert said[ -1 ][ "radius" ][ "shape" ] == [ 802 ] and len( { v[ "file" ] for v in map( json.loads, files ) } ) == len( files )
    assert said[ 0 ][ "box" ] == [ [ 0, 0 ], [ 1, 1 ] ] and said[ 1 ][ "box" ] is None and said[ -1 ][ "box" ][ 1 ][ 0 ] == 50


def test_in_the_plane_lines_are_over_discs_and_under_dots( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        s = view.scene()
        s.edges( "line", color = "#ffffff", width = 4 ).set( [ [ 0, 0 ], [ 4, 0 ] ] )
        s.cloud( "disc", color = "#00ff00" ).set( [ [ 1, 0 ] ], radius = .5 )
        s.cloud( "dot", color = "#ff0000" ).set( [ [ 3, 0 ] ] )
        s.cloud( "frame", shown = False ).set( [ [ 0, -1 ], [ 4, 1 ] ] )
    shown( browser, serve( tmp_path ) )
    x0, y0, W, H = browser.js( PLACE + "( 0 )" ); scale = min( W / 4, H / 2 ) * .96
    colour = lambda x: browser.js( f"{ PIXEL }( 0, { W / 2 + ( x - 2 ) * scale }, { H / 2 } )" )
    assert colour( 1 ) == colour( 2 ) == [ 255, 255, 255 ] and colour( 3 ) == [ 255, 0, 0 ]


def test_dots_are_smaller_when_they_are_many( tmp_path, browser, serve ):
    """the width of the dot on the right, the others being together on the left"""
    def width( nb, name ):
        with sviz.View( tmp_path / name ) as view:
            s = view.scene(); s.cloud( "left", color = "#00ff00" ).set( np.tile( [ [ 0., 0. ] ], ( nb, 1 ) ) ); s.cloud( "right", color = "#ff0000" ).set( [ [ 1., 0. ] ] )
        shown( browser, serve( tmp_path / name ) ); x0, y0, W, H = browser.js( PLACE + "( 0 )" )
        return sum( browser.js( f"{ PIXEL }( 0, { W / 2 + .5 * .96 * W + d / 2 }, { H / 2 } )" )[ 0 ] > 128 for d in range( -10, 11 ) ) / 2
    few, many = width( 10, "few" ), width( 5000, "many" )
    assert 5 <= few <= 7 and 2 <= many <= 3.5, ( few, many )


def test_the_light_from_everywhere( tmp_path, browser, serve ):
    """on a floor, at the foot of a wall so high that it hides a quarter of the sphere, half of the light is left; far from it, all"""
    with sviz.View( tmp_path ) as view:
        floor, wall = [ [ -1, -1, 0 ], [ 1, -1, 0 ], [ 1, 1, 0 ], [ -1, 1, 0 ] ], [ [ 0, -1, 0 ], [ 0, 1, 0 ], [ 0, 1, 1 ], [ 0, -1, 1 ] ]
        a = view.scene( "A", camera = { "toward": [ 0, 0, -1 ], "up": [ 0, 1, 0 ], "parallel": True }, occlusion = True ); f = a.faces( "f", color = "#808080" ); f.set( floor + wall, [ [ 0, 1, 2, 3 ], [ 4, 5, 6, 7 ] ] )
        view.scene( "B", items = [ f ], camera = { "toward": [ 0, 0, -1 ], "up": [ 0, 1, 0 ], "parallel": True } )
    shown( browser, serve( tmp_path ), 2, width = 1000, height = 500 ); time.sleep( 1 )
    W, H = browser.js( "( c => [ c.clientWidth, c.clientHeight ] )( document.querySelector( '.sviz-scene canvas' ) )" ); k = min( W, H ) * .96 / 2; at = lambda s, x: browser.js( f"{ PIXEL }( { s }, { W / 2 + x * k }, { H / 2 } )" )[ 0 ]
    browser.js( "for ( const t of document.querySelectorAll( '.sviz-title' ) ) t.click()" )
    lit = lambda x: ( at( 0, x ) / at( 1, x ) - .12 ) / .98; assert abs( lit( .06 ) - .5 ) < .08 and abs( lit( -.06 ) - .5 ) < .08 and lit( .9 ) > .85 and lit( .06 ) < lit( .3 ) < lit( .9 ) and browser.said() == []


def test_the_cut_takes_whole_elements( tmp_path, browser, serve ):
    """two balls whose middles are on each side of the cut, which goes through both: one is there, the other is not"""
    with sviz.View( tmp_path ) as view:
        look = { "toward": [ 0, 0, -1 ], "up": [ 0, 1, 0 ], "parallel": True }; s = view.scene( "S", cut = [ 0, -2, -2 ], entire = True, camera = look ); s.cloud( "c", color = "#fff" ).set( [ [ -.1, .5, 0 ], [ .1, -.5, 0 ] ], radius = .3 )
        box = lambda x, y: ( [ [ 1, 0, 0 ], [ -1, 0, 0 ], [ 0, 1, 0 ], [ 0, -1, 0 ], [ 0, 0, 1 ], [ 0, 0, -1 ] ], [ x + .3, .3 - x, y + .3, .3 - y, .3, .3 ] )
        view.scene( "C", cut = [ 0, -2, -2 ], entire = True, camera = look ).cells( "c", color = "#fff" ).set( [ box( -.1, .5 ), box( .1, -.5 ) ], box = ( [ -1, -1, -1 ], [ 1, 1, 1 ] ) )
    shown( browser, serve( tmp_path ), 2, width = 1000, height = 500 ); time.sleep( .3 )
    seen = """( k => { const c = document.querySelectorAll( '.sviz-scene canvas' )[ k ], a = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ), n = [ 0, 0 ], right = [ 0, 0 ];
        for ( let y = 0; y < c.height; y++ ) for ( let x = 0; x < c.width; x++ ) if ( a.data[ 4 * ( y * c.width + x ) ] > 60 ) { n[ +( y > c.height / 2 ) ]++; } return n; } )"""
    for k in ( 0, 1 ):
        up, down = browser.js( f"{ seen }( { k } )" ); assert up > 1000 and down == 0, ( k, up, down )
    assert browser.said() == []
