"""The graduated axes of a scene."""
import json

import pytest

import sviz

np = pytest.importorskip( "numpy" )

SETTLED = "[ ...document.querySelectorAll( '.sviz-scene' ) ].length === %d && [ ...document.querySelectorAll( '.sviz-scene' ) ].every( e => e.dataset.settled === 'true' )"
LIT     = "( k => { const c = document.querySelectorAll( '.sviz-scene canvas' )[ k ], d = c.getContext( '2d' ).getImageData( 0, 0, c.width, c.height ).data; let n = 0; for ( let i = 0; i < d.length; i += 4 ) n += d[ i ] + d[ i + 1 ] + d[ i + 2 ] > 120; return n; } )"


def opened( tmp_path, browser, serve, nb, theme = "dark" ):
    browser.open( serve( tmp_path ), width = 1000, height = 600 ); browser.until( SETTLED % nb )


def test_what_is_written( tmp_path ):
    with sviz.View( tmp_path ) as view:
        view.scene(); view.scene( axes = True ); view.scene( axes = ( "x ( mm )", "t" ) )
    lines = [ json.loads( l ) for l in ( tmp_path / "view.jsonl" ).read_text().splitlines() ]
    assert [ l.get( "axes" ) for l in lines[ 1:4 ] ] == [ None, True, [ "x ( mm )", "t" ] ]


def test_drawn_and_put_away( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        for axes in ( False, True ):
            view.scene( axes = axes ).cloud( color = "#fff" ).set( [ [ 0, 0, 0 ], [ 1, 1, 1 ] ], radius = .1 )
        view.scene( axes = ( "u", "v" ) ).image().set( np.zeros( ( 4, 4 ) ) )
    opened( tmp_path, browser, serve, 3 )
    bare, graduated, plane = ( browser.js( f"{ LIT }( { k } )" ) for k in range( 3 ) )
    assert graduated > bare + 1500 and plane > 200
    browser.js( "document.querySelectorAll( '.sviz-title' )[ 1 ].click()" )
    row = "[ ...document.querySelectorAll( '.sviz-row' ) ].find( r => r.textContent === 'graduated axes' ).querySelector( 'input' )"
    assert browser.until( f"!!{ row }" ) and browser.js( f"{ row }.checked" )
    browser.js( f"{ row }.click()" ); browser.until( f"{ LIT }( 1 ) < { bare + 300 }" )
    assert browser.said() == []


def test_the_graduations_are_out_of_the_box( tmp_path, browser, serve ):
    """whatever the point of view, nothing of the scene is under them"""
    with sviz.View( tmp_path ) as view:
        view.scene().cloud().set( [ [ 0, 0, 0 ] ], radius = 1 )
    opened( tmp_path, browser, serve, 1 ); module = next( ( tmp_path / "modules" ).glob( "scene-*.js" ) ).name; rng = np.random.default_rng( 0 )
    for toward in rng.normal( size = ( 40, 3 ) ).tolist():
        corners, texts, marks = browser.js( f"""import( './modules/{ module }' ).then( m => {{ const {{ Box, Camera, axesOf }} = m.inside, box = new Box().add( [ -3, 0, 10 ], [ 4, 2, 11 ] ), c = new Camera( false, {{ toward: { toward } }} ); c.size = [ 600, 500 ]; c.room = 40; c.fit( box );
            const a = c.matrices( box ).all, on = q => {{ const z = a[ 3 ] * q[ 0 ] + a[ 7 ] * q[ 1 ] + a[ 11 ] * q[ 2 ] + a[ 15 ]; return [ ( ( a[ 0 ] * q[ 0 ] + a[ 4 ] * q[ 1 ] + a[ 8 ] * q[ 2 ] + a[ 12 ] ) / z + 1 ) * 300, ( 1 - ( a[ 1 ] * q[ 0 ] + a[ 5 ] * q[ 1 ] + a[ 9 ] * q[ 2 ] + a[ 13 ] ) / z ) * 250 ]; }};
            const o = axesOf( c, box, [ 'x', 'y', 'z' ], 600, 500 ); return [ box.corners.map( on ), o.texts.map( t => [ t.x, t.y ] ), o.marks ]; }} )""" )
        assert len( texts ) >= 4 and len( marks ) >= 2
        hull = outline( corners )
        for x, y in texts:
            assert not inside( hull, x, y ) and -5 < x < 605 and -5 < y < 505


def test_the_names_stay_in_the_window( tmp_path, browser, serve ):
    """whatever the point of view, in a narrow window"""
    with sviz.View( tmp_path ) as view:
        view.scene().cloud().set( [ [ 0, 0, 0 ] ], radius = 1 )
    opened( tmp_path, browser, serve, 1 ); module = next( ( tmp_path / "modules" ).glob( "scene-*.js" ) ).name; rng = np.random.default_rng( 0 )
    for toward in rng.normal( size = ( 40, 3 ) ).tolist():
        names = browser.js( f"""import( './modules/{ module }' ).then( m => {{ const {{ Box, Camera, axesOf }} = m.inside, box = new Box().add( [ -1, -1, -1 ], [ 1, 1, 1 ] ), c = new Camera( false, {{ toward: { toward } }} ); c.size = [ 300, 280 ]; c.room = 40; c.fit( box );
            const to = document.createElement( 'canvas' ).getContext( '2d' ); to.font = '600 12px -apple-system, system-ui, sans-serif';
            return axesOf( c, box, [ 'longueur ( mm )', 'temps ( s )', 'énergie' ], 300, 280 ).texts.filter( t => t.name ).map( t => {{ const w = to.measureText( t.t ).width, x = t.x - {{ left: 0, center: w / 2, right: w }}[ t.align ]; return [ x, x + w, t.y ]; }} ); }} )""" )
        assert len( names ) >= 2 and all( x0 >= 0 and x1 <= 300 and 0 < y < 280 for x0, x1, y in names ), ( toward, names )


def outline( points ):
    """the convex hull, counterclockwise"""
    points, turn = sorted( map( tuple, points ) ), lambda o, a, b: ( a[ 0 ] - o[ 0 ] ) * ( b[ 1 ] - o[ 1 ] ) - ( a[ 1 ] - o[ 1 ] ) * ( b[ 0 ] - o[ 0 ] )
    def half( points ):
        h = []
        for p in points:
            while len( h ) > 1 and turn( h[ -2 ], h[ -1 ], p ) <= 0:
                h.pop()
            h.append( p )
        return h[ :-1 ]
    return half( points ) + half( points[ ::-1 ] )


def inside( hull, x, y ):
    return all( ( b[ 0 ] - a[ 0 ] ) * ( y - a[ 1 ] ) - ( b[ 1 ] - a[ 1 ] ) * ( x - a[ 0 ] ) > 0 for a, b in zip( hull, hull[ 1: ] + hull[ :1 ] ) )
