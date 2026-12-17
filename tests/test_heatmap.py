"""The maps of values of a chart: what is written, and what the page shows."""
import json
import math

import pytest

import sviz

np = pytest.importorskip( "numpy" )

ENDED = "document.documentElement.dataset.sviz === 'ended' && !!document.querySelector( '.sviz-cells *' )"
CELLS = "document.querySelectorAll( '.sviz-cells rect' ).length"
TIP   = "getComputedStyle( document.querySelector( '.sviz-tip' ) ).display === 'block' && document.querySelector( '.sviz-tip' ).innerText"
AREA  = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '.sviz-cells' ).getBoundingClientRect() )"
BOXES = "[ ...document.querySelectorAll( '.sviz-cells rect' ) ].map( r => [ 'x', 'y', 'width', 'height' ].map( a => +r.getAttribute( a ) ) )"
FILLS = "[ ...document.querySelectorAll( '.sviz-cells rect' ) ].map( r => r.getAttribute( 'fill' ) )"
OF    = "window.svizView.frames.values().next().value.module"


def said( view ):
    return [ json.loads( l ) for l in ( view.path / "view.jsonl" ).read_text().splitlines() ]


def shown( tmp_path, browser, serve, fill, **options ):
    with sviz.View( tmp_path, instant = options.pop( "instant", "at" ) ) as view:
        fill( view.chart( "M", **options ) )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )


def test_what_is_written( tmp_path ):
    with sviz.View( tmp_path ) as view:
        h = view.chart().heatmap( "h", log = True )
        h.set( [ [ 0, 1, math.nan ], [ 2, 3, 4 ] ], [ 10, 20 ], [ 0, 1, 2, 3 ] )
        h.add( [ 5, 6, 7 ], 30 )
    item, whole, more = said( view )[ 2:5 ]
    assert item[ "item" ] == "heatmap" and item[ "map" ] == "viridis" and item[ "log" ]
    assert whole[ "set" ] == { "values": [ [ 0, 1, None ], [ 2, 3, 4 ] ], "range": [ 0, 4 ], "least": 1, "x": [ 10, 20 ], "y": [ 0, 1, 2, 3 ] }
    assert more[ "add" ] == { "values": [ [ 5, 6, 7 ] ], "range": [ 5, 7 ], "x": [ 30 ] }


def test_errors( tmp_path ):
    c = sviz.View( tmp_path ).chart()
    with pytest.raises( ValueError, match = "map: one of" ):           c.heatmap( map = "jet" )
    with pytest.raises( ValueError, match = "3 values are expected" ): c.heatmap().set( np.ones( ( 3, 2 ) ), [ 1, 2 ] )
    with pytest.raises( ValueError, match = "2 names are expected" ):  c.heatmap().set( np.ones( ( 3, 2 ) ), y = [ "a" ] )
    with pytest.raises( ValueError, match = "increasing" ):            c.heatmap().set( np.ones( ( 2, 2 ) ), [ 2, 1 ] )
    h = c.heatmap(); h.add( [ 1, 2 ], 5 )
    with pytest.raises( ValueError, match = "more than 5" ):           h.add( [ 1, 2 ], 5 )
    with pytest.raises( ValueError, match = "2 values along y" ):      h.add( [ 1, 2, 3 ], 6 )
    with pytest.raises( ValueError, match = "said by centres" ):       h.add( [ 1, 2 ] )


def test_edges_and_the_value_under_the_pointer( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap( "h" ).set( [ [ 1, 2 ], [ 3, math.nan ] ], [ 0, 1, 4 ], [ 0, 1, 2 ] ), xlabel = "time" )
    assert browser.js( CELLS ) == 3                                    # ( the hole has no colour )
    x, y, w, h = browser.js( AREA )
    widths = [ b[ 2 ] for b in browser.js( BOXES ) ]
    assert abs( widths[ 0 ] * 3 - widths[ 2 ] ) < .1 and abs( widths[ 0 ] * 4 - w ) < .1
    browser.move( x + w * .6, y + h * .75 )
    tip = browser.until( TIP )
    assert "time 1 … 4" in tip and "y 0 … 1" in tip and tip.splitlines()[ 2: ] == [ "3", "h" ]
    browser.move( x + w * .6, y + h * .25 )
    browser.until( TIP + ".includes( '—' )" )
    assert browser.said() == []


def test_a_rank_is_a_whole_number( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap().set( np.ones( ( 3, 2 ) ) ) )
    assert browser.js( "[ ...document.querySelectorAll( '.sviz-plot > svg > text' ) ].map( t => t.textContent )" ) == [ "0", "1", "0", "1", "2" ]


def test_log_axes( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap( "h" ).set( np.ones( ( 3, 3 ) ), [ 1, 10, 100 ], [ 1, 10, 100 ] ), xlog = True, log = True )
    assert len( { round( b[ 2 ], 1 ) for b in browser.js( BOXES ) } ) == 1       # middles that multiply: cells of the same width


def test_names_numbers_and_saving( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap( "h", map = "coolwarm", numbers = True ).set( [ [ 1, -2 ], [ .5, 2 ] ], [ "a", "b,c" ], [ "up", "down" ] ) )
    names = "Object.fromEntries( [ ...document.querySelectorAll( '.sviz-plot > svg > text' ) ].map( t => [ t.textContent, t.getBoundingClientRect().y ] ) )"
    at = browser.js( names )
    assert at[ "up" ] < at[ "down" ] and "b,c" in at
    assert sorted( browser.js( "[ ...document.querySelectorAll( '.sviz-cells text' ) ].map( t => t.textContent )" ) ) == [ "-2", "0.5", "1", "2" ]
    assert browser.js( f"{ OF }.csv()" ) == 'y \\ x,a,"b,c"\nup,1,0.5\ndown,-2,2\n'
    svg = browser.js( f"{ OF }.svg( {{ light: true }} )" )
    assert "var(" not in svg and svg.count( "linearGradient" ) == 4      # that of its name, that of its scale
    assert browser.js( f"{ OF }.picture( {{ scale: 2 }} ).then( c => {{ const d = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data; return new Set( new Uint32Array( d.buffer ) ).size }} )" ) > 4


def test_the_middle_of_coolwarm_is_zero( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap( map = "coolwarm" ).set( [ [ 0, 4 ], [ 1, 2 ] ] ) )
    assert browser.js( FILLS )[ 0 ] == "rgb(221,221,221)"


def test_same_colours_for_all_the_instants( tmp_path, browser, serve ):
    def fill( c ):
        h = c.heatmap( "h", map = "grey" )
        h.set( [ [ 0, 1 ] ], at = 0 ); h.set( [ [ 0, 2 ] ], at = 1 )
    shown( tmp_path, browser, serve, fill )
    assert browser.js( FILLS ) == [ "rgb(0,0,0)", "rgb(255,255,255)" ]
    browser.js( "( s => { s.value = 0; s.dispatchEvent( new Event( 'input' ) ) } )( document.querySelector( '.sviz-bar input' ) )" )
    browser.until( f"{ FILLS }[ 1 ] === 'rgb(128,128,128)'" )


def test_many_cells_are_one_picture( tmp_path, browser, serve ):
    a = np.zeros( ( 2000, 1000 ) ); a[ 1000: ] = 1
    shown( tmp_path, browser, serve, lambda c: c.heatmap( map = "grey" ).set( a ) )
    assert browser.js( CELLS ) == 0
    left, right = browser.js( """( async () => { const i = new Image(); i.src = document.querySelector( '.sviz-cells image' ).getAttribute( 'href' ); await i.decode();
        const c = new OffscreenCanvas( i.width, i.height ).getContext( '2d' ); c.drawImage( i, 0, 0 ); return [ .25, .75 ].map( f => c.getImageData( Math.floor( f * i.width ), 20, 1, 1 ).data[ 0 ] ) } )()""" )
    assert ( left, right ) == ( 0, 255 )


def test_a_drag_takes_a_part_of_both_axes( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.heatmap( "h" ).set( np.arange( 100. ).reshape( 10, 10 ) ) )
    x, y, w, h = browser.js( AREA )
    browser.drag( x + w * .12, y + h * .12, x + w * .38, y + h * .38 )
    browser.until( CELLS + " === 9" )
    browser.js( "document.querySelector( '.sviz-plot svg' ).dispatchEvent( new MouseEvent( 'dblclick', { bubbles: true } ) )" )
    browser.until( CELLS + " === 100" )


def test_columns_come_one_by_one_under_a_curve( tmp_path, browser, serve ):
    view = sviz.View( tmp_path )
    c    = view.chart()
    h    = c.heatmap( "h" )
    l    = c.line( "l" )
    h.add( [ 1, 2, 3 ], "a", [ "u", "v", "w" ] ); l.add( 0, 0 )
    browser.open( serve( tmp_path ) )
    browser.until( CELLS + " === 3" )
    h.add( [ [ 4, 5, 6 ], [ 7, 8, 9 ] ], [ "b", "c" ] ); l.add( 2, 2 )
    browser.until( CELLS + " === 9" )
    view.close()
    browser.until( ENDED )
    order = browser.js( "[ ...document.querySelectorAll( '.sviz-cells, .sviz-plot path[stroke*=sviz-1]' ) ].map( e => e.tagName )" )
    assert order == [ "svg", "path" ]
    assert "\n\nx,l\n0,0\n2,2\n" in browser.js( f"{ OF }.csv()" )
    assert browser.said() == []


def test_twins_share_what_was_added( tmp_path, browser, serve ):
    """a second window on samples that the first one has already read"""
    with sviz.View( tmp_path ) as view:
        c = view.chart( "M" )
        h, l = c.heatmap( "h" ), c.line( "l" )
        for i in range( 3 ):
            h.add( [ i, 1 ], i ); l.add( i, i / 2 )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    browser.js( "document.querySelector( '.sviz-title' ).click()" )
    browser.until( "!!document.querySelector( '[data-tool=twin]' )" )
    browser.js( "document.querySelector( '[data-tool=twin]' ).click()" )
    browser.until( "[ ...document.querySelectorAll( '.sviz-cells' ) ].map( e => e.childElementCount ).join() === '6,6'" )
    assert browser.said() == []
