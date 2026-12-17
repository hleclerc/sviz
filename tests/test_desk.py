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
BOX    = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '%s' ).getBoundingClientRect() )"
TOOL   = "( ( k, t ) => { const w = document.querySelectorAll( '.sviz-window' )[ k ]; if ( !w.querySelector( '.sviz-panel' ) ) w.querySelector( '.sviz-title' ).click(); w.querySelector( `[data-tool=${ t }]` ).click(); } )"
LIST   = "( () => { const all = document.querySelector( '.sviz-all' ); if ( !document.querySelector( '.sviz-top .sviz-panel' ) ) all.click(); return document.querySelector( '.sviz-top .sviz-panel' ); } )()"
AWAY   = f"[ ...{ LIST }.querySelectorAll( 'label' ) ].filter( l => l.querySelector( '[type=checkbox]' ) && !l.querySelector( 'input' ).checked ).map( l => l.textContent )"
FIRST  = f"[ ...{ LIST }.querySelectorAll( 'button' ) ].find( b => b.textContent === 'layout of the start' ).click()"
SHOWN  = "[ ...document.querySelectorAll( '.sviz-scene' ) ].every( e => e.dataset.settled === 'true' ) && document.querySelectorAll( '.sviz-scene' ).length === %d && document.querySelectorAll( '.sviz-plot svg path' ).length >= %d"
SAVED  = """( async ( k, kind, o ) => { const pin = JSON.parse( document.getElementById( 'sviz' ).textContent ), url = f => new URL( 'modules/' + pin.modules[ f ].file, document.baseURI ).href, { made } = await import( url( 'export' ) ), all = [ ...window.svizView.frames.values() ];
    const b = await made( k === 'page' ? window.svizView.band : all[ k ], kind, { scale: 1, axis: 0, say() { }, ...o } ), a = new Uint8Array( await b.arrayBuffer() ); let t = ''; for ( let i = 0; i < a.length; i += 8192 ) t += String.fromCharCode( ...a.subarray( i, i + 8192 ) ); return btoa( t ); } )"""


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
    browser.drag( *hold( "B", q ), q[ "C" ][ 0 ] + 60, q[ "C" ][ 1 ] + 150 ); time.sleep( .3 ); q = browser.js( PLACES )           # to the left of C
    assert q[ "B" ][ 1 ] == q[ "C" ][ 1 ] == q[ "A" ][ 1 ] and q[ "B" ][ 0 ] < q[ "C" ][ 0 ] < q[ "A" ][ 0 ] and q[ "D" ][ 2 ] > 1100
    x = q[ "C" ][ 0 ] - 4; browser.drag( x, q[ "C" ][ 1 ] + 100, x + 60, q[ "C" ][ 1 ] + 100 ); time.sleep( .3 ); r = browser.js( PLACES )      # the gap between them
    assert abs( r[ "B" ][ 2 ] - q[ "B" ][ 2 ] - 60 ) < 1 and abs( r[ "A" ][ 2 ] - q[ "A" ][ 2 ] ) < 1
    assert again( browser ) == r                                                                                                # kept by the browser
    browser.js( FIRST ); time.sleep( .3 ); assert browser.js( PLACES ) == p
    assert again( browser ) == p and browser.said() == []


def test_float_away_twin( tmp_path, browser, serve ):
    four( tmp_path, layout = [ [ "C", "A" ], "D" ] ); url = serve( tmp_path ); p = ready( browser, url )
    assert p[ "C" ][ 0 ] < p[ "A" ][ 0 ] and p[ "C" ][ 1 ] == p[ "A" ][ 1 ] < p[ "D" ][ 1 ] < p[ "B" ][ 1 ] and p[ "D" ][ 2 ] > 1100
    browser.js( TOOL + "( 2, 'float' )" ); time.sleep( .3 ); q = browser.js( PLACES ); assert q[ "A" ][ 2 ] > 1100 and q[ "C" ][ 2 ] < 500      # C floats
    browser.js( "document.querySelectorAll( '.sviz-window' )[ 2 ].querySelector( '.sviz-title' ).click()" )
    browser.drag( q[ "C" ][ 0 ] + 18, q[ "C" ][ 1 ] + 16, q[ "C" ][ 0 ] + 318, q[ "C" ][ 1 ] + 116 ); time.sleep( .3 ); r = browser.js( PLACES )
    assert [ round( b - a ) for a, b in zip( q[ "C" ], r[ "C" ] ) ] == [ 300, 100, 0, 0 ] and r[ "A" ] == q[ "A" ]
    browser.js( TOOL + "( 3, 'away' )" ); time.sleep( .3 ); assert "D" not in browser.js( PLACES )
    browser.js( f"[ ...{ LIST }.querySelectorAll( 'label' ) ].find( l => l.textContent === 'D' ).querySelector( 'input' ).click()" ); time.sleep( .3 ); assert "D" in browser.js( PLACES )
    browser.js( TOOL + "( 0, 'twin' )" ); browser.until( SHOWN % ( 3, 2 ) ); same = "[ ...document.querySelectorAll( '.sviz-title' ) ].filter( t => t.textContent === 'A' ).length"
    assert browser.js( same ) == 2; again( browser, 3 ); assert browser.js( same ) == 2                                      # it is kept too
    browser.js( TOOL + "( [ ...document.querySelectorAll( '.sviz-window' ) ].findLastIndex( w => w.querySelector( '.sviz-title' ).textContent === 'A' ), 'gone' )" ); time.sleep( .3 )
    assert browser.js( same ) == 1 and browser.said() == []


def test_beside_a_tile_a_group_or_all( tmp_path, browser, serve ):
    four( tmp_path, layout = [ [ "A", "B" ], [ "C", "D" ] ] ); url = serve( tmp_path ); p = ready( browser, url ); H = p[ "C" ][ 1 ] + p[ "C" ][ 3 ] - p[ "A" ][ 1 ]; right = p[ "D" ][ 0 ] + p[ "D" ][ 2 ]
    def drop( w, where ):
        """`w` let go at the place `where` says, from the windows as they are seen while it is in the hand; what was shown there is what it takes"""
        x, y = browser.js( PLACES )[ w ][ :2 ]; browser.hold( x + 18, y + 16, 600, 400 ); time.sleep( .2 ); seen = browser.js( PLACES ); at = where( seen )
        browser._mouse( ( "mouseMove", *at ) ); time.sleep( .2 ); shown = browser.js( BOX % ".sviz-target" ); assert all( browser.js( PLACES )[ k ] == r for k, r in seen.items() if k != w )      # the others do not move under the pointer
        browser.let_go( *at ); time.sleep( .3 ); q = browser.js( PLACES ); assert max( abs( a - b ) for a, b in zip( shown, q[ w ] ) ) < 1
        return seen, q
    seen, q = drop( "A", lambda s: ( right - 4, s[ "D" ][ 1 ] + 150 ) ); assert seen[ "B" ][ 2 ] > 1100 and seen[ "A" ][ 2: ] == [ 260, 150 ]      # at the very edge: all the height
    assert abs( q[ "A" ][ 3 ] - H ) < 1 and abs( q[ "A" ][ 0 ] + q[ "A" ][ 2 ] - right ) < 1 and q[ "B" ][ 2 ] == q[ "C" ][ 2 ] + q[ "D" ][ 2 ] + 8
    _, r = drop( "A", lambda s: ( right - 60, s[ "D" ][ 1 ] + 150 ) )                                                        # farther in: beside that one only
    assert r[ "A" ][ 3 ] == r[ "D" ][ 3 ] < H / 2 and r[ "D" ][ 0 ] < r[ "A" ][ 0 ] and abs( r[ "A" ][ 2 ] - r[ "D" ][ 2 ] ) < 1
    _, s = drop( "A", lambda s: ( 108, s[ "B" ][ 1 ] - 5 ) ); assert s[ "A" ][ 2 ] > 1100 and s[ "A" ][ 1 ] < s[ "B" ][ 1 ]             # above all, even let go a little outside
    _, t = drop( "B", lambda s: ( s[ "C" ][ 0 ] + 4, s[ "C" ][ 1 ] + 100 ) ); assert abs( t[ "B" ][ 3 ] - H ) < 1 and t[ "B" ][ 0 ] < t[ "A" ][ 0 ] and browser.said() == []


def test_escape_puts_it_back( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ) ); browser.hold( p[ "A" ][ 0 ] + 18, p[ "A" ][ 1 ] + 16, 900, 550 ); time.sleep( .3 ); assert browser.js( PLACES ) != p
    browser.js( "dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) )" ); browser.let_go( 900, 550 ); time.sleep( .3 )
    assert browser.js( PLACES ) == p and browser.js( f"{ LIST }.innerText" ).count( "layout of the start" ) == 0 and browser.said() == []      # nothing was chosen


def test_the_corner( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ) ); tick = lambda name: ( browser.js( f"[ ...{ LIST }.querySelectorAll( 'label' ) ].find( l => l.textContent === '{ name }' ).querySelector( 'input' ).click()" ), time.sleep( .3 ) )
    inside = "( r => r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight )( %s.getBoundingClientRect() )"; assert browser.js( inside % LIST ) and browser.js( AWAY ) == []
    tick( "B" ); assert "B" not in browser.js( PLACES ) and browser.js( AWAY ) == [ "B" ] and browser.js( "document.querySelector( '.sviz-all' ).textContent" ) == "1"
    tick( "B" ); assert "B" in browser.js( PLACES ) and browser.js( AWAY ) == []
    browser.js( FIRST ); time.sleep( .3 ); assert browser.js( PLACES ) == p
    page = base64.b64decode( browser.js( f"{ SAVED }( 'page', 'png', {{ scale: 2 }} )" ) ); w, h = browser.js( "( e => [ e.clientWidth, e.clientHeight ] )( document.querySelector( '.sviz-grid' ) )" )
    assert [ int.from_bytes( page[ i : i + 4 ], "big" ) for i in ( 16, 20 ) ] == [ 2 * w, 2 * h ]
    gif = base64.b64decode( browser.js( f"{ SAVED }( 'page', 'gif', {{}} )" ) ); assert gif[ :6 ] == b"GIF89a" and gif.count( b"\x21\xf9\x04\x04" ) == 4 and browser.said() == []


def test_what_a_window_shows( tmp_path, browser, serve ):
    four( tmp_path ); url = serve( tmp_path ); p = ready( browser, url )
    chosen = "( ( t, what ) => { const w = [ ...document.querySelectorAll( '.sviz-window' ) ].find( w => w.style.display !== 'none' && w.querySelector( '.sviz-title' ).textContent === t ); if ( !w.querySelector( '.sviz-panel' ) ) w.querySelector( '.sviz-title' ).click(); const s = w.querySelector( '[aria-label=shows]' ); s.value = [ ...s.options ].find( o => o.textContent === what ).value; s.onchange(); } )"
    seen = "[ ...document.querySelectorAll( '.sviz-window' ) ].filter( w => w.style.display !== 'none' ).map( w => w.querySelector( '.sviz-title' ).textContent + Math.round( w.getBoundingClientRect().x / 600 ) + Math.round( w.getBoundingClientRect().y / 400 ) ).sort()"
    assert browser.js( seen ) == [ "A00", "B10", "C01", "D11" ]
    browser.js( chosen + "( 'B', 'C' )" ); time.sleep( .5 ); assert browser.js( seen ) == [ "A00", "C01", "C10", "D11" ] and browser.js( AWAY ) == [ "B" ]      # another window on C, where B was
    browser.js( chosen + "( 'D', 'B' )" ); time.sleep( .5 ); assert browser.js( seen ) == [ "A00", "B11", "C01", "C10" ] and browser.js( AWAY ) == [ "D" ]      # B comes back, in the place of D
    again( browser ); assert browser.js( seen ) == [ "A00", "B11", "C01", "C10" ] and browser.said() == []


def test_a_narrow_page_scrolls( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ), width = 500, height = 450 )
    assert len( { round( r[ 0 ] ) for r in p.values() } ) == 1 and all( r[ 3 ] >= 139 for r in p.values() ) and browser.js( "document.documentElement.scrollHeight" ) > 560


def test_in_a_text( tmp_path, browser, serve ):
    view = sviz.View( tmp_path, embedded = True ); c = view.chart( "C" ); c.line( "c" ).set( [ 0, 1 ], [ 1, 2 ], err = [ 0, 1 ] ); s = view.scene( "S", height = 150 ); s.cloud( "b" ).set( [ [ 0, 0, 0 ], [ 1, 1, 1 ] ], radius = .4 )
    ( tmp_path / "index.html" ).write_text( f"<meta charset=utf-8><body><p>text</p>{ c.place() }{ s.place() }<p>more</p>{ view.head() }" ); view.close(); p = ready( browser, serve( tmp_path ), 1, width = 900, height = 700 )
    title = browser.js( "( r => [ r.x, r.y ] )( document.querySelectorAll( '.sviz-title' )[ 1 ].getBoundingClientRect() )" ); browser.drag( title[ 0 ] + 8, title[ 1 ] + 8, title[ 0 ] + 10, title[ 1 ] - 200 ); time.sleep( .3 ); assert browser.js( PLACES ) == p
    browser.js( "document.querySelectorAll( '.sviz-title' )[ 1 ].click()" ); time.sleep( .2 ); panel = "document.querySelector( '.sviz-panel' )"
    assert browser.js( panel + ".querySelectorAll( '.sviz-tool' ).length" ) == 2 and browser.js( panel + ".clientHeight" ) > 250                # past a low window, not cut by it
    assert browser.js( f"( r => r.bottom <= innerHeight )( { panel }.getBoundingClientRect() )" ) and browser.said() == []


def test_icons_and_panel( tmp_path, browser, serve ):
    four( tmp_path ); p = ready( browser, serve( tmp_path ) ); seen = "[ ...document.querySelectorAll( '.sviz-window' ) ].map( w => [ ...w.querySelectorAll( '.sviz-icon' ) ].map( b => getComputedStyle( b ).display === 'none' ? 0 : +getComputedStyle( b ).opacity ).join( '' ) )"
    browser.move( 600, 795 ); time.sleep( .4 ); assert browser.js( seen ) == [ "0" ] * 4 and browser.js( "+getComputedStyle( document.querySelector( '.sviz-top .sviz-nav' ) ).opacity" ) == 1                                        # only the titles
    browser.move( p[ "A" ][ 0 ] + 200, p[ "A" ][ 1 ] + 200 ); time.sleep( .4 ); assert browser.js( seen ) [ 1: ] == [ "0" ] * 3
    browser.js( TOOL + "( 0, 'large' )" ); time.sleep( .3 ); large = browser.js( PLACES )[ "A" ]; band = browser.js( BOX % ".sviz-top" ); assert large[ 2 ] == 1184 and abs( large[ 1 ] - band[ 1 ] - band[ 3 ] - 8 ) < 1      # under the instants, which still move it
    browser.js( "window.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) )" ); time.sleep( .3 ); assert browser.js( PLACES )[ "A" ] == p[ "A" ]


def test_the_band_is_at_the_top( tmp_path, browser, serve ):
    four( tmp_path ); url = serve( tmp_path ); p = ready( browser, url ); band = browser.js( BOX % ".sviz-top" ); switch = "getComputedStyle( document.querySelector( '.sviz-nav' ) ).display"
    assert band[ 1 ] + band[ 3 ] <= p[ "A" ][ 1 ] and browser.js( switch ) == "none"                                            # all is seen: the wheel has nothing else to do
    p = ready( browser, url, width = 500, height = 450 ); browser.js( "scrollTo( 0, 200 )" ); time.sleep( .2 )
    assert browser.js( BOX % ".sviz-top" )[ 1 ] == 8 and browser.js( switch ) != "none" and browser.said() == []                # it stays there while the page scrolls
    with sviz.View( tmp_path / "still.view" ) as view:
        for name in "AB": view.scene( name ).cloud( "b", field = "z" ).set( [ [ 0, 0, 0 ], [ 1, 1, 1 ] ], radius = .4, fields = { "z": [ 0, 1 ] } )
    browser.open( url + "still.view/index.html", width = 900, height = 500 ); browser.until( SHOWN % ( 2, 0 ) ); icons = browser.js( BOX % ".sviz-common" )      # no instants: over the windows, and no line for them
    assert min( r[ 1 ] for r in browser.js( PLACES ).values() ) == 8 and icons[ 1 ] < 20 and browser.js( "[ ...document.querySelectorAll( '.sviz-window' ) ].map( w => w.classList.contains( 'corner' ) ).join()" ) == "false,true"


def test_saving_has_its_own_window( tmp_path, browser, serve ):
    four( tmp_path ); ready( browser, serve( tmp_path ) ); kinds = "[ ...document.querySelectorAll( '.sviz-panel button' ) ].map( b => b.textContent ).filter( t => /^(PNG|SVG|CSV|GIF|WebM)$/.test( t ) ).join()"
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); time.sleep( .2 ); assert browser.js( kinds ) == ""
    browser.js( TOOL + "( 0, 'save' )" ); time.sleep( .2 ); assert browser.js( kinds ) == "PNG,GIF,WebM"
    browser.drag( 900, 600, 901, 600 ); time.sleep( .2 ); assert browser.js( kinds ) == ""                                     # a click elsewhere closes it
    browser.js( f"{ LIST }.querySelector( '[data-tool=save]' ).click()" ); time.sleep( .2 ); assert browser.js( kinds ) == "PNG,GIF,WebM" and browser.said() == []


def test_scales_move_and_choose( tmp_path, browser, serve ):
    four( tmp_path ); ready( browser, serve( tmp_path ) ); bar = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '.sviz-scale' ).getBoundingClientRect() )"; text = "document.querySelector( '.sviz-scale' ).textContent"
    x, y, w, h = browser.js( bar ); browser.drag( x + 20, y + h / 2, x + 220, y + h / 2 + 150 ); time.sleep( .3 ); q = browser.js( bar )
    assert abs( q[ 0 ] - x - 200 ) < 1 and abs( q[ 1 ] - y - 150 ) < 1 and not browser.js( "!!document.querySelector( '.sviz-panel' )" )
    browser.js( "document.querySelector( '.sviz-scale' ).dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true } ) )" )
    assert browser.js( text ).endswith( "z" ); browser.js( "( e => { e.value = '=w'; e.onchange(); } )( document.querySelector( '.sviz-panel select' ) )" ); browser.until( f"{ text }.endsWith( 'w' )" )
    x, y, w, h = browser.js( bar ); click = lambda: ( browser.drag( x + 20, y + h / 2, x + 21, y + h / 2 ), time.sleep( .2 ) ); click(); assert not browser.js( "!!document.querySelector( '.sviz-panel' )" )      # a click on it again closes it
    click(); assert browser.js( "!!document.querySelector( '.sviz-panel' )" )
    browser.drag( 560, 380, 562, 380 ); time.sleep( .2 ); assert not browser.js( "!!document.querySelector( '.sviz-panel' )" )      # a click elsewhere closes it
    x, y, w, h = browser.js( bar ); title = browser.js( BOX % ".sviz-title" ); browser.drag( x + 20, y + h / 2, title[ 0 ] + title[ 2 ] + 60, title[ 1 ] + 6 ); time.sleep( .3 )
    assert browser.js( "!!document.querySelector( '.sviz-head .sviz-scale' )" ) and browser.said() == []      # dropped beside the title, it is a part of it again


def test_the_title_opens_the_panel( tmp_path, browser, serve ):
    four( tmp_path ); before = ready( browser, serve( tmp_path ) ); open_ = "!!document.querySelector( '.sviz-panel' )"; x, y, w, h = browser.js( BOX % ".sviz-title" )
    click = lambda: ( browser.drag( x + 8, y + 8, x + 9, y + 8 ), time.sleep( .25 ) )
    click(); assert browser.js( open_ ) and browser.js( "document.querySelector( '.sviz-grip select' ).selectedOptions[ 0 ].textContent" ) == "A"; click(); assert not browser.js( open_ )
    browser.drag( x + 8, y + 8, x + 8, y + 160 ); time.sleep( .3 ); assert not browser.js( open_ )      # moving it opens nothing
    scale, title = browser.js( BOX % ".sviz-head .sviz-scale" ), browser.js( BOX % ".sviz-title" ); assert scale[ 0 ] >= title[ 0 ] + title[ 2 ] and abs( scale[ 1 ] - title[ 1 ] ) < 6 and browser.said() == []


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
