"""What the page shows, in a browser."""
import math
import os
import time

import pytest

import sviz

ENDED = "document.documentElement.dataset.sviz === 'ended' && !!document.querySelector( '.sviz-plot svg path' )"
PLOT  = "( r => [ r.x, r.y, r.width, r.height ] )( document.querySelector( '.sviz-plot svg' ).getBoundingClientRect() )"
XS    = "[ ...document.querySelectorAll( '.sviz-plot svg text[text-anchor=middle]' ) ].map( t => +t.textContent )"


def curve( path, n = 50, **options ):
    with sviz.View( path, "T" ) as view:
        chart = view.chart( "Convergence", log = True, xlabel = "passes", **options )
        chart.line( "gap" ).set( range( n ), [ .9 ** i for i in range( n ) ] )
        chart.line( "loss" ).set( range( n ), [ 2 * .95 ** i for i in range( n ) ] )
    return view


@pytest.mark.parametrize( "ranges", [ True, False ] )
def test_follows_a_program( tmp_path, browser, serve, ranges ):
    view = sviz.View( tmp_path, "T" )
    gap  = view.chart( "Convergence" ).line( "gap" )
    gap.add( 0, 1 ); gap.add( 1, 2 )
    browser.open( serve( tmp_path, ranges ) )
    points = "( document.querySelector( '.sviz-plot svg path' )?.getAttribute( 'd' ) || '' ).split( /[ML]/ ).length - 1"
    browser.until( f"{ points } === 2" )
    assert browser.js( "document.querySelector( '.sviz-news' ).textContent" ) == "running"
    for i in range( 2, 6 ):
        gap.add( i, i )
        time.sleep( .1 )
    browser.until( f"{ points } === 6" )
    with open( tmp_path / "view.jsonl", "a" ) as f:              # a line caught in the middle of its writing
        f.write( '{"to":2,"add":[6,' ); f.flush(); time.sleep( .8 )
        assert browser.js( points ) == 6
        f.write( '3]}\n' )
    browser.until( f"{ points } === 7" )
    view.close()
    browser.until( ENDED )
    assert browser.js( "document.querySelector( '.sviz-news' ).textContent" ) == ""
    assert browser.said() == []


def test_only_what_is_new_is_asked( tmp_path, browser, serve ):
    view = sviz.View( tmp_path, "T" )
    gap  = view.chart().line( "gap" )
    for i in range( 5000 ):
        gap.add( i, i )
    browser.open( serve( tmp_path ) )
    browser.until( "!!document.querySelector( '.sviz-plot svg path' )" )
    before = serve.server.sent
    for i in range( 5 ):
        gap.add( 5000 + i, 0 ); time.sleep( .3 )
    view.close()
    browser.until( ENDED )
    assert before > 100_000 and serve.server.sent - before < 3000


def test_tooltip_log_table_zoom( tmp_path, browser, serve ):
    curve( tmp_path )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    x, y, w, h = browser.js( PLOT )
    browser.move( x + w / 2, y + h / 2 )
    tip = browser.until( "getComputedStyle( document.querySelector( '.sviz-tip' ) ).display === 'block' && document.querySelector( '.sviz-tip' ).innerText" )
    assert "passes 2" in tip and "gap" in tip and "loss" in tip
    button = "[ ...document.querySelectorAll( '.sviz-window button' ) ].find( b => b.textContent === %r )"
    ticks = "[ ...document.querySelectorAll( '.sviz-plot svg text[text-anchor=end]' ) ].map( t => +t.textContent )"
    assert min( browser.js( ticks ) ) > 0
    browser.js( "document.querySelector( '.sviz-title' ).click()" )
    browser.js( button % "log" + ".click()" )
    browser.until( f"{ ticks }.includes( 0 )" )
    browser.drag( x + w * .7, y + h / 2, x + w * .9, y + h / 2 )
    browser.until( f"Math.min( ...{ XS } ) > 33 && Math.max( ...{ XS } ) < 46" )
    browser.js( button % "whole" + ".click()" )
    browser.until( f"Math.min( ...{ XS } ) === 0" )
    browser.js( button % "table" + ".click()" )
    assert browser.until( "document.querySelectorAll( '.sviz-table tbody tr' ).length" ) == 50
    assert browser.js( "document.querySelector( '.sviz-table tbody tr' ).innerText" ).split() == [ "0", "1", "2" ]
    assert browser.said() == []


def test_hide_a_series_keeps_the_colours( tmp_path, browser, serve ):
    curve( tmp_path )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    colours = "[ ...document.querySelectorAll( '.sviz-plot svg path' ) ].map( p => p.getAttribute( 'stroke' ) ).join()"
    assert browser.js( colours ) == "var(--sviz-1),var(--sviz-2)"
    browser.js( "document.querySelector( '.sviz-legend button' ).click()" )
    browser.until( f"{ colours } === 'var(--sviz-2)'" )


def test_errors_and_holes( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        c = view.chart()
        c.line( "a" ).set( range( 5 ), [ 1, 2, math.nan, 2, 1 ], err = .5 )
        c.points( "b" ).set( range( 5 ), [ 3 ] * 5, err = .2 )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    line = browser.js( "document.querySelectorAll( '.sviz-plot svg path[fill=none]' )[ 0 ].getAttribute( 'd' )" )
    assert line.count( "M" ) == 2 and line.count( "L" ) == 2
    assert browser.js( "document.querySelectorAll( '.sviz-band' ).length" ) == 1
    assert browser.js( "document.querySelector( '.sviz-dots' ).getAttribute( 'd' ).split( 'M' ).length - 1" ) == 5


def test_a_million_samples( tmp_path, browser, serve ):
    np = pytest.importorskip( "numpy" )
    x = np.arange( 1_000_000 ); y = np.sin( x / 5e4 ); y[ 777_777 ] = 40.
    with sviz.View( tmp_path ) as view:
        view.chart().line( "a" ).set( x, y )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    d = browser.js( "document.querySelector( '.sviz-plot svg path' ).getAttribute( 'd' )" )
    assert len( d ) < 100_000
    assert min( float( p.split()[ 1 ] ) for p in d.replace( "M", "L" ).split( "L" )[ 1: ] ) < 60       # the one that stands out is still seen


def test_instants( tmp_path, browser, serve ):
    with sviz.View( tmp_path, instant = "pass" ) as view:
        a = view.chart().line( "a" )
        for p in ( 0, 10, 20 ):
            a.set( [ 0, 1 ], [ p, p ], at = p )
        c = view.chart( "gap", x_is_instant = True ).line( "gap" )
        c.set( [ 0, 10, 20 ], [ 3, 2, 1 ] )
    browser.open( serve( tmp_path ) )
    browser.until( ENDED )
    assert browser.js( "document.querySelectorAll( '.sviz-bar input' ).length" ) == 1
    label = "document.querySelector( '.sviz-bar output' ).textContent"
    assert browser.js( label ) == "pass 20"
    browser.js( "( s => { s.value = 1; s.dispatchEvent( new Event( 'input' ) ) } )( document.querySelector( '.sviz-bar input' ) )" )
    assert browser.js( label ) == "pass 10"
    ticks = "[ ...document.querySelector( '.sviz-plot svg' ).querySelectorAll( 'text[text-anchor=end]' ) ].map( t => +t.textContent )"
    browser.until( f"{ ticks }.includes( 10 ) && !{ ticks }.includes( 20 )" )
    assert browser.js( "!!document.querySelector( '.sviz-now' )" )


def test_a_changed_module_is_refused( tmp_path, browser, serve ):
    curve( tmp_path )
    f = next( ( tmp_path / "modules" ).glob( "chart-*.js" ) )
    f.write_bytes( f.read_bytes() + b"\n" )
    browser.open( serve( tmp_path ) )
    assert 'module "chart"' in browser.until( "document.querySelector( '.sviz-said' )?.textContent" )


def test_modules_shared_by_several_views( tmp_path, browser, serve ):
    """the first address has another content, the second one is right"""
    sviz.View.copy_modules( tmp_path / "wrong" ); sviz.View.copy_modules( tmp_path / "shared" )
    for f in ( tmp_path / "wrong" ).iterdir():
        f.write_text( "document.body.textContent = 'taken'" )
    with sviz.View( tmp_path / "a", modules_from = [ "../wrong/", "../shared/" ] ) as view:
        view.chart().line().set( [ 0, 1 ], [ 0, 1 ] )
    browser.open( serve( tmp_path ) + "a/" )
    browser.until( ENDED )
    assert browser.js( "document.body.textContent" ) != "taken"


def test_module_of_a_project( tmp_path, browser, serve ):
    js = tmp_path / "word.js"
    js.write_text( "export const open = w => ( { item() {}, draw() { w.body.textContent = w.options.word + ' ' + w.settings.mark; } } );" )
    sviz.modules.add( "word", js, kinds = [ "word" ] )
    try:
        class Word( sviz.Window ):
            kind = "word"
        with sviz.View( tmp_path / "a", profile = { "word": { "mark": "!" } } ) as view:
            Word( view, "W", word = "hello" )
    finally:
        del sviz.modules[ "word" ]
    browser.open( serve( tmp_path ) + "a/" )
    browser.until( "document.querySelector( '.sviz-body' )?.textContent === 'hello !'" )


def test_written_again( tmp_path, browser, serve ):
    curve( tmp_path, 20 )
    view = sviz.View( tmp_path ); view.chart( "first" ).line().set( [ 0, 1 ], [ 0, 1 ] )
    browser.open( serve( tmp_path ) )
    title = "document.querySelector( '.sviz-title' )?.textContent"
    browser.until( f"{ title } === 'first'" )
    view.close = lambda: None                                # the program was killed, and launched again
    again = sviz.View( tmp_path ); again.chart( "second, with a longer title" ).line().set( [ 0, 1 ], [ 0, 1 ] )
    browser.until( f"{ title }?.startsWith( 'second' )" )


def test_formulas_without_the_network( tmp_path, browser, serve ):
    with sviz.View( tmp_path ) as view:
        view.chart( r"Error of \( \rho^2 \)", ylabel = r"\( \| x \| \)" ).line( r"\( \alpha \)" ).set( [ 0, 1 ], [ 0, 1 ] )
    browser.open( serve( tmp_path ) )
    browser.until( "document.querySelectorAll( '.sviz-window .katex' ).length === 3" )
    assert browser.until( "document.fonts.ready.then( () => document.fonts.check( '16px KaTeX_Math' ) )" )
    assert browser.js( "performance.getEntriesByType( 'resource' ).every( r => r.name.startsWith( location.origin ) || r.name.startsWith( 'data:' ) )" )


def test_in_a_page_written_by_someone_else( tmp_path, browser, serve ):
    view = sviz.View( tmp_path, embedded = True, lang = "fr" )
    a, b = view.chart( "A" ), view.chart( "B" )
    line = a.line( "a" )
    for p in ( 1, 2 ):
        line.set( [ 0, 1 ], [ 0, p ], at = p )
    b.line( "b" ).set( [ 0, 1 ], [ 0, 1 ] )
    page = lambda: ( tmp_path / "index.html" ).write_text( f"<!doctype html><meta charset=utf-8><p>one</p>{ b.place() }<p>two</p>{ a.place() }{ view.head() }" )
    page()
    browser.open( serve( tmp_path ) )
    browser.until( "document.querySelectorAll( '.sviz-plot > svg' ).length === 2" )
    assert browser.js( "document.body.innerText" ).split()[ 0 ] == "one"
    assert browser.js( "[ ...document.querySelectorAll( '.sviz-title' ) ].map( t => t.textContent ).join()" ) == "B,A"
    bars = "[ ...document.querySelectorAll( '.sviz-bar' ) ].map( b => getComputedStyle( b ).display ).join()"
    browser.until( f"{ bars } === 'none,flex'" )             # the instants of A are A's
    assert browser.js( "document.querySelector( '.sviz-news' ).textContent" ) == "en cours"
    view = sviz.View( tmp_path, embedded = True, lang = "fr" )
    a, b = view.chart( "A2" ), view.chart( "B2" )
    page()                                                   # a page being answered is never loaded again by itself
    assert "réécrite" in browser.until( "document.querySelector( '.sviz-again' )?.textContent" )


def test_opened_without_a_server( tmp_path, browser ):
    curve( tmp_path )
    browser.open( ( tmp_path / "index.html" ).as_uri() )
    assert "errand open" in browser.until( "document.querySelector( '.sviz-said' )?.textContent" )
