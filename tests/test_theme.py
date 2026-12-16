"""Dark and light, the arrays in one file, what is hidden at the start, the items seen in several windows."""
import json
import time

import numpy as np
import pytest

import sviz
from test_scene import DRAWN, PIXEL, apart, lines, shown

THEME = "document.documentElement.dataset.svizTheme"


def square( path, **options ):
    with sviz.View( path, "Square", **options ) as view:
        s = view.scene( "S" ); p = np.array( [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ] ], float )
        s.faces( "f" ).set( p, [ [ 0, 1, 2 ], [ 0, 2, 3 ] ], colors = ( [ [ 1., 0, 0 ], [ 1., 0, 0 ] ], [ [ 0, 1., 0 ], [ 0, 0, 1. ] ] ) )
        s.edges( "e", color = "light-dark( #ffff00, #ff00ff )", width = 20 ).set( p[ [ 0, 2 ] ] )


def test_light_and_dark( tmp_path, browser, serve ):
    square( tmp_path, theme = "auto" ); url = serve( tmp_path ); x, y = 450, 290
    for theme, edge, above, page in ( ( "light", [ 255, 255, 0 ], [ 255, 0, 0 ], [ 255 ] * 3 ), ( "dark", [ 255, 0, 255 ], [ 0, 0, 255 ], [ 0 ] * 3 ) ):
        shown( browser, f"{ url }?theme={ theme }" ); browser.until( "[ ...document.querySelectorAll( '.sviz-scene' ) ][ 0 ].dataset.drawn > 0" )
        W, H = browser.js( "( c => [ c.clientWidth, c.clientHeight ] )( document.querySelector( '.sviz-scene canvas' ) )" )
        assert apart( browser.js( f"{ PIXEL }( 0, { W / 2 }, { H / 2 } )" ), edge ) < 3 and apart( browser.js( f"{ PIXEL }( 0, { W / 2 - H / 4 }, { H / 2 - H / 8 } )" ), above ) < 3
        assert browser.js( f"{ PIXEL }( 0, 4, { H / 2 } )" ) == page and browser.js( THEME ) == theme and browser.said() == []
        assert browser.js( "getComputedStyle( document.documentElement ).backgroundColor + getComputedStyle( document.body ).backgroundColor" ) == f"rgb({ ', '.join( map( str, page ) ) })rgba(0, 0, 0, 0)"


def test_that_of_the_page_around( tmp_path, browser, serve ):
    square( tmp_path / "v", theme = "auto" )
    ( tmp_path / "index.html" ).write_text( "<!doctype html><style>body{background:#fff} .dark body{background:#1b1b1f}</style><body><iframe src='v/index.html' style='width:600px;height:400px'></iframe>" )
    browser.open( serve( tmp_path ) ); inside = "frames[ 0 ].document.documentElement.dataset.svizTheme"; browser.until( f"frames[ 0 ].document.querySelector( '.sviz-scene' )?.dataset.drawn > 0" )
    assert browser.js( inside ) == "light"; corner = "( c => [ ...c.getContext( '2d' ).getImageData( 8, c.height / 2, 1, 1 ).data ].slice( 0, 3 ) )( frames[ 0 ].document.querySelector( '.sviz-scene canvas' ) )"
    assert browser.js( corner ) == [ 255 ] * 3; browser.js( "document.documentElement.classList.add( 'dark' )" ); browser.until( f"{ inside } === 'dark'" ); browser.until( f"{ corner }.join() === '27,27,31'" )      # followed, drawn again, and on the very background of this page


def test_a_page_stays_dark_unless_it_is_said( tmp_path, browser, serve ):
    square( tmp_path ); shown( browser, serve( tmp_path ) ); assert browser.js( THEME ) == "dark"
    with pytest.raises( ValueError, match = "theme" ): sviz.View( tmp_path, theme = "blue" )


@pytest.mark.parametrize( "ranges", [ True, False ] )
@pytest.mark.parametrize( "compact", [ True, False ] )
def test_one_file( tmp_path, browser, serve, ranges, compact ):
    rng = np.random.default_rng( 0 ); sets = [ rng.random( ( 500, 3 ) ) for _ in range( 12 ) ]
    with sviz.View( tmp_path, one_file = True, compact = compact ) as view:
        c = view.scene( "S" ).cloud( "c", field = "t" )
        for k, p in enumerate( sets ): c.set( p, radius = .02, fields = { "t": p[ :, 0 ] }, at = k )
        view.chart( "C" ).line( "l" ).set( np.arange( 3000. ), rng.random( 3000 ) )
    files = list( ( tmp_path / "data" ).iterdir() ); assert len( files ) == 1 and files[ 0 ].name == lines( tmp_path )[ 0 ][ "id" ] + ".bin"
    record = sviz.Record( tmp_path ); assert all( np.abs( record.array( parts[ 0 ][ "position" ] ) - p ).max() < 1e-4 for p, ( _, parts ) in zip( sets, record.items[ 0 ].states ) )
    url = serve( tmp_path, ranges ); shown( browser, url ); browser.until( "document.querySelectorAll( '.sviz-plot svg path' ).length > 0" )
    browser.js( "window.svizView.clock.go( 0, 3 )" ); browser.until( DRAWN % 1 ); time.sleep( .2 ); browser.until( DRAWN % 1 )
    place = browser.js( "( f => [ ...f.items[ 0 ].frames[ 0 ].items[ 0 ].states[ 3 ].set.position.shape ] )( [ ...window.svizView.frames.values() ][ 0 ] )" ); assert place == [ 500, 3 ]
    got = browser.js( "[ ...window.svizView.array( [ ...window.svizView.frames.values() ][ 0 ].items[ 0 ].states[ 3 ].set.position ).a.slice( 0, 6 ) ]" ); assert np.abs( np.array( got ) - sets[ 3 ][ :2 ].reshape( -1 ) ).max() < 1e-4
    if ranges: assert 0 < serve.server.parts < .8 * files[ 0 ].stat().st_size                          # only what is seen
    assert browser.said() == []
    sviz.View( tmp_path ).close(); assert list( ( tmp_path / "data" ).iterdir() ) == []                    # written again: the old file goes


def test_hidden_and_grouped( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        s = view.scene( "S" ); s.image( "im", corners = ( [ 0, 0 ], [ 1, 1 ] ), shown = False ).set( np.ones( ( 4, 4 ) ) )
        s.cloud( "both", shown = False ).set( [ [ 0, 0 ], [ 1, 1 ] ] ); s.edges( "both", shown = False ).set( [ [ 0, 0 ], [ 1, 1 ] ] ); s.cloud( "seen" ).set( [ [ .5, .2 ] ], radius = .1 )
    shown( browser, serve( tmp_path ) ); seen = "[ ...window.svizView.frames.values() ][ 0 ].module && document.querySelector( '.sviz-scene canvas' )"
    browser.js( "document.querySelector( '.sviz-title' ).click()" ); names = "[ ...document.querySelectorAll( '.sviz-names button' ) ].map( b => [ b.textContent, b.getAttribute( 'aria-pressed' ) ] )"
    assert browser.js( names ) == [ [ "im", "false" ], [ "both", "false" ], [ "seen", "true" ] ]
    line = "( c => { const a = c.getContext( '2d' ).getImageData( c.width / 2 - 3, c.height / 2 - 3, 6, 6 ).data; return Math.max( ...a.filter( ( _, i ) => i % 4 < 3 ) ); } )( document.querySelector( '.sviz-scene canvas' ) )"
    assert browser.js( line ) == 0; browser.js( "document.querySelectorAll( '.sviz-names button' )[ 1 ].click()" ); time.sleep( .3 ); assert browser.js( line ) > 100 and browser.said() == []


def test_seen_in_another_scene_later_on( tmp_path, browser, serve ):
    with sviz.View( tmp_path, playable = False ) as view:
        a = view.scene( "A" ); b = view.scene( "B", camera = a ); c = a.cloud( "c" ); b.show( c )
        for k in range( 3 ): c.set( [ [ 0, 0 ], [ k + 1, 1 ] ], radius = .3, at = k )
        view.chart( "Later", away = True ).line( "l" ).set( [ 0, 1 ], [ 0, 1 ] )
    assert { "show": c.id, "in": b.id } in lines( tmp_path ); shown( browser, serve( tmp_path ), 2 )
    pixels = "[ ...document.querySelectorAll( '.sviz-scene canvas' ) ].map( c => c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data.reduce( ( n, v, i ) => n + ( i % 4 < 3 && v > 100 ), 0 ) )"
    n = browser.js( pixels ); assert n[ 0 ] > 1000 and abs( n[ 0 ] - n[ 1 ] ) < .02 * n[ 0 ]
    assert browser.js( "getComputedStyle( document.querySelector( '.sviz-bar button' ) ).display" ) == "none" and browser.js( "document.querySelector( '.sviz-away' ).textContent" ) == "+ Later" and browser.said() == []


def test_the_contour_of_a_cell_has_its_colour( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        box = lambda x: ( [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ], [ x + 1, -x, 1, 0 ] )
        view.scene( "S" ).cells( "c", width = 12 ).set( [ box( 0 ), box( 2 ) ], colors = [ [ 1., 0, 0 ], [ 0, 1., 0 ] ], box = ( [ 0, 0 ], [ 3, 1 ] ) )
    shown( browser, serve( tmp_path ), width = 900, height = 500 )
    W, H = browser.js( "( c => [ c.clientWidth, c.clientHeight ] )( document.querySelector( '.sviz-scene canvas' ) )" ); k = W * .96 / 3; at = lambda x: browser.js( f"{ PIXEL }( 0, { W / 2 + ( x - 1.5 ) * k }, { H / 2 } )" )
    assert apart( at( .5 ), [ 255, 0, 0 ] ) < 3 and apart( at( 2.5 ), [ 0, 255, 0 ] ) < 3 and apart( at( .01 ), [ 89, 0, 0 ] ) < 4 and apart( at( 2.99 ), [ 0, 89, 0 ] ) < 4


def test_a_curve_is_read_back( tmp_path ):
    with sviz.View( tmp_path, "t", instant = "step" ) as view:
        chart = view.chart( "c" )
        line, bars, timed = chart.line( "line" ), chart.points( "bars" ), chart.line( "timed" )
        line.set( [ 0, 1 ], [ 5, 6 ] ); line.add( 2, 7 ); line.add( [ 3, 4 ], [ 8, float( "nan" ) ] )
        bars.add( 0, 1, err = .5 ); bars.add( 1, 2 )
        timed.set( [ 0 ], [ 1 ], at = 3 )
    record = sviz.Record( tmp_path ); line, bars, timed = ( record.samples( item, at ) for item, at in zip( record.items, ( None, None, ( 3, ) ) ) )
    assert list( line ) == [ "x", "y" ] and line[ "x" ].tolist() == [ 0, 1, 2, 3, 4 ] and line[ "y" ][ :4 ].tolist() == [ 5, 6, 7, 8 ] and np.isnan( line[ "y" ][ 4 ] )
    assert bars[ "low" ][ 0 ] == .5 and bars[ "high" ][ 0 ] == 1.5 and np.isnan( bars[ "low" ][ 1 ] ) and timed[ "y" ].tolist() == [ 1 ]
