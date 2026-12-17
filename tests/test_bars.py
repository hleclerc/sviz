"""The bars of a chart: what is written, and what the page shows."""
import json

import pytest

import sviz

np = pytest.importorskip( "numpy" )

ENDED = "document.documentElement.dataset.sviz === 'ended' && !!document.querySelector( '.sviz-standing' )"
OF    = "window.svizView.frames.values().next().value.module"
TIP   = "getComputedStyle( document.querySelector( '.sviz-tip' ) ).display === 'block' && document.querySelector( '.sviz-tip' ).innerText"
PLOT  = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '.sviz-plot > svg > svg' ).getBoundingClientRect() )"
BARS  = """[ ...document.querySelectorAll( '.sviz-standing' ) ].map( p => p.getAttribute( 'd' ).split( 'Z' ).filter( t => t ).map( t => {
            const q = document.createElementNS( 'http://www.w3.org/2000/svg', 'path' ); q.setAttribute( 'd', t ); p.parentNode.append( q );
            const b = q.getBBox(); q.remove(); return [ b.x, b.y, b.width, b.height ] } ) )"""          # for each item, the box of each bar
NAMES = "[ ...document.querySelectorAll( '.sviz-plot > svg > text' ) ].map( t => t.textContent )"


def said( view ):
    return [ json.loads( l ) for l in ( view.path / "view.jsonl" ).read_text().splitlines() ]


def shown( tmp_path, browser, serve, fill, **options ):
    with sviz.View( tmp_path, instant = "at" ) as view:
        fill( view.chart( "B", **options ) )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )


def test_what_is_written( tmp_path ):
    with sviz.View( tmp_path ) as view:
        b = view.chart( stacked = True ).bars( "b", numbers = True )
        b.set( [ 1, 2 ], [ "u", "v" ], err = .5 )
        b.add( 3, "w", low = 2, high = 5 )
    window, item, whole, more = said( view )[ 1:5 ]
    assert window[ "stacked" ] and item[ "item" ] == "bars" and item[ "numbers" ]
    assert whole[ "set" ] == { "values": [ 1, 2 ], "low": [ .5, 1.5 ], "high": [ 1.5, 2.5 ], "xnames": [ "u", "v" ] }
    assert more[ "add" ] == { "values": [ 3 ], "low": [ 2 ], "high": [ 5 ], "xnames": [ "w" ] }


def test_errors( tmp_path ):
    c = sviz.View( tmp_path ).chart()
    with pytest.raises( ValueError, match = "3 values are expected, or 4 edges" ): c.bars().set( [ 1, 2, 3 ], [ 1, 2 ] )
    with pytest.raises( ValueError, match = "increasing" ):     c.bars().set( [ 1, 2 ], [ 2, 1 ] )
    with pytest.raises( ValueError, match = "'a' is given twice" ): c.bars().set( [ 1, 2 ], [ "a", "a" ] )
    b = c.bars(); b.add( 1, "a" )
    with pytest.raises( ValueError, match = "'a' is given twice" ): b.add( 2, "a" )
    with pytest.raises( ValueError, match = "said by names" ):  b.add( 2, 3 )
    with pytest.raises( ValueError, match = "1 values are expected" ): c.bars().add( 1, [ 0, 1 ] )


def test_side_by_side_from_zero( tmp_path, browser, serve ):
    def fill( c ):
        c.bars( "p" ).set( [ 1, 2 ], [ "a", "b" ] ); c.bars( "q" ).set( [ 3, -1 ], [ "b", "c" ] )
    shown( tmp_path, browser, serve, fill )
    ( a, b ), ( b2, c ) = browser.js( BARS )
    zero = a[ 1 ] + a[ 3 ]
    assert abs( b[ 3 ] - 2 * a[ 3 ] ) < .3 and abs( b2[ 3 ] - 3 * a[ 3 ] ) < .3 and abs( c[ 3 ] - a[ 3 ] ) < .3
    assert abs( b[ 1 ] + b[ 3 ] - zero ) < .3 and abs( c[ 1 ] - zero ) < .3      # what is negative goes down from 0
    assert b[ 0 ] + b[ 2 ] < b2[ 0 ] < b[ 0 ] + b[ 2 ] + 4 and c[ 0 ] > b2[ 0 ] + b2[ 2 ]      # the same name, the same place
    assert [ n for n in browser.js( NAMES ) if n in "abc" ] == [ "a", "b", "c" ]
    assert browser.said() == []


def test_stacked( tmp_path, browser, serve ):
    def fill( c ):
        c.bars( "p" ).set( [ 1, 2 ] ); c.bars( "q" ).set( [ 3, -1 ] )
    shown( tmp_path, browser, serve, fill, stacked = True )
    ( p0, p1 ), ( q0, q1 ) = browser.js( BARS )
    assert p0[ 0 ] == q0[ 0 ] and abs( p0[ 1 ] - ( q0[ 1 ] + q0[ 3 ] ) - 2 ) < .3      # one on the other, a line of the page between
    assert q1[ 1 ] >= p1[ 1 ] + p1[ 3 ] - .3                                         # what is negative is under 0
    x, y, w, h = browser.js( PLOT )
    browser.move( x + w * .25, y + h * .5 )
    assert browser.until( TIP ).split() == [ "x", "0", "1", "p", "3", "q", "4", "total" ]


def test_a_histogram_under_a_curve( tmp_path, browser, serve ):
    def fill( c ):
        c.bars( "h" ).set( [ 1, 4, 2 ], [ 0, 1, 2, 6 ] ); c.line( "l" ).set( [ 0, 6 ], [ 1, 2 ] )
    shown( tmp_path, browser, serve, fill, xlabel = "v" )
    widths = [ b[ 2 ] for b in browser.js( BARS )[ 0 ] ]
    assert abs( widths[ 2 ] - 4 * widths[ 0 ] ) < 8
    x, y, w, h = browser.js( PLOT )
    browser.move( x + w * .6, y + h * .5 )
    assert "v 2 … 6" in browser.until( TIP )
    assert browser.js( f"{ OF }.csv()" ) == "v low,v high,h\n0,1,1\n1,2,4\n2,6,2\n\nv,l\n0,1\n6,2\n"
    order = browser.js( "[ ...document.querySelectorAll( '.sviz-standing, .sviz-plot path[stroke*=sviz-2]' ) ].map( e => e.getAttribute( 'class' ) )" )
    assert order == [ "sviz-standing", None ]


def test_numbers_errors_and_saving( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.bars( "p", numbers = True ).set( [ 1.5, -2 ], [ "a,b", "c" ], err = [ .5, 0 ] ) )
    assert browser.js( "[ ...document.querySelectorAll( '.sviz-plot > svg > svg text' ) ].map( t => t.textContent )" ) == [ "1.5", "-2" ]
    assert browser.js( "document.querySelector( '.sviz-errors' ).getAttribute( 'd' ).split( 'M' ).length" ) == 2       # no error, no line
    assert browser.js( f"{ OF }.csv()" ) == 'x,p,p low,p high\n"a,b",1.5,1,2\nc,-2,-2,-2\n'
    svg = browser.js( f"{ OF }.svg( {{ light: true }} )" )
    assert "var(" not in svg and "sviz-mark" not in svg and "sviz-standing" in svg


def test_a_log_scale_starts_under_the_least( tmp_path, browser, serve ):
    shown( tmp_path, browser, serve, lambda c: c.bars( "p" ).set( [ 100, .01, 0 ] ), log = True )
    tall, small = browser.js( BARS )[ 0 ]
    assert abs( tall[ 1 ] + tall[ 3 ] - small[ 1 ] - small[ 3 ] ) < .3 and small[ 3 ] > 10
    note, plot = browser.js( "[ '.sviz-note', '.sviz-plot > svg' ].map( s => document.querySelector( s ).getBoundingClientRect() ).map( r => [ r.top, r.bottom ] )" )
    assert note[ 0 ] >= plot[ 1 ] - .5 and browser.js( "document.querySelector( '.sviz-note' ).textContent" ).startswith( "1 " )


def test_many_bars_hide_nothing( tmp_path, browser, serve ):
    a = np.zeros( 100_000 ); a[ 50_000 ] = 1
    shown( tmp_path, browser, serve, lambda c: c.bars( "p" ).set( a ) )
    boxes = browser.js( BARS )[ 0 ]
    x, y, w, h = browser.js( PLOT )
    assert len( boxes ) <= w + 2 and sum( b[ 3 ] > h / 2 for b in boxes ) == 1


def test_bars_come_one_by_one( tmp_path, browser, serve ):
    view = sviz.View( tmp_path )
    b    = view.chart().bars( "b" )
    b.add( 1, "u" )
    browser.open( serve( tmp_path ) )
    browser.until( f"{ BARS }[ 0 ]?.length === 1" )
    b.add( [ 2, 3 ], [ "v", "w" ] )
    browser.until( f"{ BARS }[ 0 ]?.length === 3" )
    view.close()
    browser.until( ENDED )
    assert browser.said() == []


def test_the_panel_stacks( tmp_path, browser, serve ):
    def fill( c ):
        c.bars( "p" ).set( [ 1, 2 ] ); c.bars( "q" ).set( [ 3, 1 ] )
    shown( tmp_path, browser, serve, fill )
    ( p, _ ), ( q, _ ) = browser.js( BARS )
    assert p[ 0 ] != q[ 0 ]
    browser.js( "document.querySelector( '.sviz-title' ).click()" )
    browser.until( "[ ...document.querySelectorAll( 'label' ) ].some( l => l.textContent.includes( 'one on the other' ) )" )
    browser.js( "[ ...document.querySelectorAll( 'label' ) ].find( l => l.textContent.includes( 'one on the other' ) ).querySelector( 'input' ).click()" )
    browser.until( f"( b => b[ 0 ][ 0 ][ 0 ] === b[ 1 ][ 0 ][ 0 ] )( { BARS } )" )
