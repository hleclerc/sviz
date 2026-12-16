"""The windows one moves, their panel, and what is saved from them."""
import base64
import csv
import io
import json
import time
import xml.etree.ElementTree as xml

import numpy as np
import pytest

import sviz

PLACES = "Object.fromEntries( [ ...document.querySelectorAll( '.sviz-window' ) ].filter( w => w.style.display !== 'none' ).map( w => [ w.querySelector( '.sviz-title' ).textContent, ( r => [ r.x, r.y, r.width, r.height ] )( w.getBoundingClientRect() ) ] ) )"
BUTTON = "( ( k, t ) => { const w = document.querySelectorAll( '.sviz-window' )[ k ]; if ( !w.querySelector( '.sviz-panel' ) ) w.querySelector( '.sviz-set' ).click(); [ ...w.querySelectorAll( '.sviz-panel button' ) ].find( b => b.textContent.includes( t ) ).click(); } )"
SHOWN  = "[ ...document.querySelectorAll( '.sviz-scene' ) ].every( e => e.dataset.settled === 'true' ) && document.querySelectorAll( '.sviz-scene' ).length === %d && document.querySelectorAll( '.sviz-plot svg path' ).length >= %d"
SAVED  = """( async ( k, kind, o ) => { const pin = JSON.parse( document.getElementById( 'sviz' ).textContent ), url = f => new URL( 'modules/' + pin.modules[ f ].file, document.baseURI ).href, { made } = await import( url( 'export' ) ), all = [ ...window.svizView.frames.values() ];
    const b = await made( all[ k ], kind, { scale: 1, axis: 0, say() { }, ...o } ), a = new Uint8Array( await b.arrayBuffer() ); let t = ''; for ( let i = 0; i < a.length; i += 8192 ) t += String.fromCharCode( ...a.subarray( i, i + 8192 ) ); return btoa( t ); } )"""


def four( path, **options ):
    with sviz.View( path, "Desk", **options ) as view:
        balls = view.scene( "A" ).cloud( "balls", field = "z" )
        for k in range( 4 ):
            balls.set( [ [ 0, 0, 0 ], [ 1, k, 1 ] ], radius = .5, fields = { "z": [ 0, 1 ], "w": [ 3, 4 ] }, at = k )
        view.scene( "B" ).image( "im" ).set( np.arange( 12. ).reshape( 3, 4 ) )
        view.chart( "C", log = True, xlabel = "passes, all" ).line( "c" ).set( [ 0, 1, 2 ], [ 1, .1, .01 ], err = [ 0, .05, 0 ] )
        view.chart( "D", x_is_instant = True ).points( "d" ).set( [ 0, 1, 3 ], [ 1, 2, 1.5 ] )


def ready( browser, url, nb = 2, **size ):
    browser.open( url, **( size or { "width": 1200, "height": 800 } ) ); browser.until( SHOWN % ( nb, 2 ) )
    return browser.js( PLACES )


def again( browser, nb = 2 ):
    browser.js( "setTimeout( () => location.reload() ), delete window.svizView" ); time.sleep( .5 ); browser.until( SHOWN % ( nb, 2 ) )
    return browser.js( PLACES )


def test_tiles( tmp_path, browser, serve ):
    four( tmp_path ); url = serve( tmp_path ); p = ready( browser, url )
    assert p[ "A" ][ 1 ] == p[ "B" ][ 1 ] < p[ "C" ][ 1 ] == p[ "D" ][ 1 ] and p[ "A" ][ 0 ] == p[ "C" ][ 0 ] < p[ "B" ][ 0 ]
    hold = lambda n, p: ( p[ n ][ 0 ] + 18, p[ n ][ 1 ] + 16 ); middle = lambda n, p: ( p[ n ][ 0 ] + p[ n ][ 2 ] / 2, p[ n ][ 1 ] + p[ n ][ 3 ] / 2 )
    browser.drag( *hold( "A", p ), *middle( "D", p ) ); time.sleep( .3 ); q = browser.js( PLACES )                                # they change places
    assert q[ "A" ] == p[ "D" ] and q[ "D" ] == p[ "A" ] and q[ "B" ] == p[ "B" ]
    browser.drag( *hold( "B", q ), q[ "C" ][ 0 ] + 10, q[ "C" ][ 1 ] + 150 ); time.sleep( .3 ); q = browser.js( PLACES )           # to the left of C
    assert q[ "B" ][ 1 ] == q[ "C" ][ 1 ] == q[ "A" ][ 1 ] and q[ "B" ][ 0 ] < q[ "C" ][ 0 ] < q[ "A" ][ 0 ] and q[ "D" ][ 2 ] > 1100
    x = q[ "C" ][ 0 ] - 4; browser.drag( x, q[ "C" ][ 1 ] + 100, x + 60, q[ "C" ][ 1 ] + 100 ); time.sleep( .3 ); r = browser.js( PLACES )      # the gap between them
    assert abs( r[ "B" ][ 2 ] - q[ "B" ][ 2 ] - 60 ) < 1 and abs( r[ "A" ][ 2 ] - q[ "A" ][ 2 ] ) < 1
    assert again( browser ) == r                                                                                                # kept by the browser
    browser.js( BUTTON + "( 2, 'layout of the start' )" ); time.sleep( .3 ); assert browser.js( PLACES ) == p
    assert again( browser ) == p and browser.said() == []


def test_float_away_twin( tmp_path, browser, serve ):
    four( tmp_path, layout = [ [ "C", "A" ], "D" ] ); url = serve( tmp_path ); p = ready( browser, url )
    assert p[ "C" ][ 0 ] < p[ "A" ][ 0 ] and p[ "C" ][ 1 ] == p[ "A" ][ 1 ] < p[ "D" ][ 1 ] < p[ "B" ][ 1 ] and p[ "D" ][ 2 ] > 1100
    browser.js( BUTTON + "( 2, '⧉' )" ); time.sleep( .3 ); q = browser.js( PLACES ); assert q[ "A" ][ 2 ] > 1100 and q[ "C" ][ 2 ] < 500      # C floats
    browser.js( "document.querySelectorAll( '.sviz-window' )[ 2 ].querySelector( '.sviz-set' ).click()" )
    browser.drag( q[ "C" ][ 0 ] + 18, q[ "C" ][ 1 ] + 16, q[ "C" ][ 0 ] + 318, q[ "C" ][ 1 ] + 116 ); time.sleep( .3 ); r = browser.js( PLACES )
    assert [ round( b - a ) for a, b in zip( q[ "C" ], r[ "C" ] ) ] == [ 300, 100, 0, 0 ] and r[ "A" ] == q[ "A" ]
    browser.js( BUTTON + "( 3, 'put away' )" ); time.sleep( .3 ); assert "D" not in browser.js( PLACES )
    browser.js( "document.querySelector( '.sviz-away button' ).click()" ); time.sleep( .3 ); assert "D" in browser.js( PLACES )
    browser.js( BUTTON + "( 0, 'duplicate' )" ); browser.until( SHOWN % ( 3, 2 ) ); same = "[ ...document.querySelectorAll( '.sviz-title' ) ].filter( t => t.textContent === 'A' ).length"
    assert browser.js( same ) == 2; again( browser, 3 ); assert browser.js( same ) == 2                                      # it is kept too
    browser.js( BUTTON + "( [ ...document.querySelectorAll( '.sviz-window' ) ].findLastIndex( w => w.querySelector( '.sviz-title' ).textContent === 'A' ), 'remove' )" ); time.sleep( .3 )
    assert browser.js( same ) == 1 and browser.said() == []


def test_a_narrow_page_scrolls( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ), width = 500, height = 600 )
    assert len( { round( r[ 0 ] ) for r in p.values() } ) == 1 and all( r[ 3 ] >= 199 for r in p.values() ) and browser.js( "document.documentElement.scrollHeight" ) > 800


def test_in_a_text( tmp_path, browser, serve ):
    view = sviz.View( tmp_path, embedded = True ); c = view.chart( "C" ); c.line( "c" ).set( [ 0, 1 ], [ 1, 2 ], err = [ 0, 1 ] ); s = view.scene( "S", height = 150 ); s.cloud( "b" ).set( [ [ 0, 0, 0 ], [ 1, 1, 1 ] ], radius = .4 )
    ( tmp_path / "index.html" ).write_text( f"<meta charset=utf-8><body><p>text</p>{ c.place() }{ s.place() }<p>more</p>{ view.head() }" ); view.close(); p = ready( browser, serve( tmp_path ), 1, width = 900, height = 700 )
    title = browser.js( "( r => [ r.x, r.y ] )( document.querySelectorAll( '.sviz-title' )[ 1 ].getBoundingClientRect() )" ); browser.drag( title[ 0 ] + 8, title[ 1 ] + 8, title[ 0 ] + 10, title[ 1 ] - 200 ); time.sleep( .3 ); assert browser.js( PLACES ) == p
    browser.js( "document.querySelectorAll( '.sviz-set' )[ 1 ].click()" ); time.sleep( .2 ); panel = "document.querySelector( '.sviz-panel' )"
    assert "duplicate" not in browser.js( panel + ".textContent" ) and browser.js( panel + ".clientHeight" ) > 300                # past a low window, not cut by it
    assert browser.js( f"( r => r.bottom <= innerHeight )( { panel }.getBoundingClientRect() )" ) and browser.said() == []


def test_icons_and_panel( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ) ); seen = "[ ...document.querySelectorAll( '.sviz-window' ) ].map( w => [ ...w.querySelectorAll( '.sviz-icon' ) ].map( b => getComputedStyle( b ).display === 'none' ? 0 : +getComputedStyle( b ).opacity ).join( '' ) )"
    browser.move( 600, 795 ); time.sleep( .4 ); assert browser.js( seen ) == [ "000" ] * 4                                        # only the titles
    browser.move( p[ "A" ][ 0 ] + 200, p[ "A" ][ 1 ] + 200 ); time.sleep( .4 ); assert browser.js( seen ) == [ "110" ] + [ "000" ] * 3
    browser.js( BUTTON + "( 0, '⤢' )" ); time.sleep( .3 ); assert browser.js( PLACES )[ "A" ][ 2 ] == 1184
    browser.js( "window.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) )" ); time.sleep( .3 ); assert browser.js( PLACES )[ "A" ] == p[ "A" ]


def test_scales_move_and_choose( tmp_path, browser, serve ):
    four( tmp_path ); ready( browser, serve( tmp_path ) ); bar = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '.sviz-scale' ).getBoundingClientRect() )"; text = "document.querySelector( '.sviz-scale' ).textContent"
    x, y, w, h = browser.js( bar ); browser.drag( x + 20, y + h / 2, x + 220, y + h / 2 - 150 ); time.sleep( .3 ); q = browser.js( bar )
    assert abs( q[ 0 ] - x - 200 ) < 1 and abs( q[ 1 ] - y + 150 ) < 1 and not browser.js( "!!document.querySelector( '.sviz-panel' )" )
    browser.js( "document.querySelector( '.sviz-scale' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } ) )" )
    assert browser.js( text ).endswith( "z" ); browser.js( "( e => { e.value = '=w'; e.onchange(); } )( document.querySelector( '.sviz-panel select' ) )" ); browser.until( f"{ text }.endsWith( 'w' )" )
    browser.drag( 300, 200, 302, 200 ); time.sleep( .2 ); assert not browser.js( "!!document.querySelector( '.sviz-panel' )" ) and browser.said() == []      # a click elsewhere closes it


def test_what_is_saved( tmp_path, browser, serve ):
    four( tmp_path ); url = serve( tmp_path ); ready( browser, url ); get = lambda k, kind, **o: base64.b64decode( browser.js( f"{ SAVED }( { k }, { json.dumps( kind ) }, { json.dumps( o ) } )" ) )
    size = browser.js( "( c => [ c.clientWidth, c.clientHeight ] )( document.querySelector( '.sviz-scene canvas' ) )" )
    png = get( 0, "png", scale = 2 ); assert png[ :4 ] == b"\x89PNG" and [ int.from_bytes( png[ i : i + 4 ], "big" ) for i in ( 16, 20 ) ] == [ 2 * v for v in size ]
    rows = list( csv.reader( io.StringIO( get( 2, "csv" ).decode() ) ) ); assert rows[ 0 ] == [ "passes, all", "c", "c low", "c high" ] and rows[ 2 ] == [ "1", "0.1", "0.05", "0.15000000000000002" ] and len( rows ) == 4
    svg = get( 2, "svg", light = True ).decode(); root = xml.fromstring( svg ); assert "var(" not in svg and "#ffffff" in svg and "passes, all" in svg and root.tag.endswith( "svg" ) and "sviz-mark" not in svg
    assert "var(" not in get( 3, "svg" ).decode() and get( 3, "png", scale = 1 )[ :4 ] == b"\x89PNG"
    now = browser.js( "document.querySelector( '.sviz-bar output' ).textContent" )
    gif = get( 0, "gif" ); assert gif[ :6 ] == b"GIF89a" and gif[ -1 ] == 0x3b and gif.count( b"\x21\xf9\x04\x04" ) == 4
    film = get( 0, "webm" ); assert film[ :4 ] == b"\x1a\x45\xdf\xa3"
    played = browser.js( """( async t => { const v = document.createElement( 'video' ); v.muted = true; v.src = URL.createObjectURL( new Blob( [ Uint8Array.from( atob( t ), c => c.charCodeAt( 0 ) ) ], { type: 'video/webm' } ) );
        await new Promise( ( ok, no ) => { v.onloadeddata = ok; v.onerror = () => no( new Error( v.error.message ) ); } ); v.currentTime = 1; await new Promise( ok => { v.onseeked = ok; } ); return [ v.duration, v.videoWidth, v.videoHeight, v.currentTime ]; } )""" + f"( { json.dumps( base64.b64encode( film ).decode() ) } )" )
    assert abs( played[ 0 ] - 4 / 3 ) < .01 and played[ 1: ] == [ size[ 0 ] + size[ 0 ] % 2, size[ 1 ] + size[ 1 ] % 2, 1 ]
    assert browser.js( "document.querySelector( '.sviz-bar output' ).textContent" ) == now and browser.said() == []             # back where it was
    four( tmp_path / "grid", layout = False ); assert '"desk"' not in ( tmp_path / "grid/index.html" ).read_text().split( '"profile"' )[ 1 ][ :60 ]
