"""What a view writes."""
import json
import math
import os
import subprocess
import sys
from array import array
from pathlib import Path

import pytest

import sviz

SRC = str( Path( sviz.__file__ ).resolve().parent.parent )


def lines( path ):
    return [ json.loads( l ) for l in ( path / "view.jsonl" ).read_text().splitlines() ]


def test_journal_in_order_and_at_once( tmp_path ):
    view  = sviz.View( tmp_path / "a.view", "A" )
    chart = view.chart( "Gap", log = True, xlabel = "passes" )
    gap   = chart.line( "gap" )
    gap.add( 0, 1.5 )
    header, window, item, sample = lines( view.path )          # readable before the end
    assert header == { "sviz": 1, "id": view.journal.id }
    assert window == { "id": 1, "window": "chart", "title": "Gap", "log": True, "xlabel": "passes" }
    assert item   == { "id": 2, "item": "line", "of": 1, "name": "gap" }
    assert sample == { "to": 2, "add": [ 0, 1.5 ] }
    gap.set( [ 1, 2 ], [ 3, 4 ], at = 7 )
    view.close()
    assert lines( view.path )[ -2: ] == [ { "to": 2, "set": { "x": [ 1, 2 ], "y": [ 3, 4 ] }, "at": 7 }, { "end": True } ]
    with pytest.raises( ValueError, match = "closed" ):
        gap.add( 1, 1 )


def test_not_finite_is_a_hole( tmp_path ):
    with sviz.View( tmp_path / "a.view" ) as view:
        line = view.chart().line()
        line.add( 0, math.nan )
        line.set( [ 0, 1 ], [ math.inf, 2 ] )
    assert [ l for l in lines( view.path ) if "to" in l ] == [ { "to": 2, "add": [ 0, None ] }, { "to": 2, "set": { "x": [ 0, 1 ], "y": [ None, 2 ] } } ]


def test_errors( tmp_path ):
    with sviz.View( tmp_path / "a.view" ) as view:
        p = view.chart().points()
        p.add( 0, 1, err = .5 )
        p.add( 0, 1, low = 0, high = 3 )
        p.set( [ 0, 1 ], [ 1, 1 ], err = [ .5, .25 ] )
        for wrong in ( { "err": 1, "low": 0, "high": 1 }, { "low": 0 }, { "err": [ 1, 2, 3 ] } ):
            with pytest.raises( ValueError ):
                p.set( [ 0, 1 ], [ 1, 1 ], **wrong )
        with pytest.raises( ValueError, match = "2 in x, 1 in y" ):
            p.set( [ 0, 1 ], [ 1 ] )
    a, b, c = [ l for l in lines( view.path ) if "to" in l ]
    assert a[ "add" ] == [ 0, 1, .5, 1.5 ] and b[ "add" ] == [ 0, 1, 0, 3 ]
    assert c[ "set" ][ "low" ] == [ .5, .75 ] and c[ "set" ][ "high" ] == [ 1.5, 1.25 ]


def test_large_arrays_are_files_written_before_their_line( tmp_path ):
    np = pytest.importorskip( "numpy" )
    with sviz.View( tmp_path / "a.view" ) as view:
        x = np.arange( 1000, dtype = np.float32 )
        view.chart().line().set( x, x[ ::-1 ] ** 2 )           # ( neither contiguous nor doubles )
    y = lines( view.path )[ 3 ][ "set" ][ "y" ]
    assert y == { "file": "data/000002.bin", "type": "f8", "shape": [ 1000 ] }
    got = array( "d", ( view.path / y[ "file" ] ).read_bytes() )
    assert got[ 0 ] == 999. ** 2 and got[ 999 ] == 0


def test_scalars_of_numpy( tmp_path ):
    np = pytest.importorskip( "numpy" )
    with sviz.View( tmp_path / "a.view" ) as view:
        line = view.chart().line()
        line.add( np.int64( 3 ), np.float32( .5 ) )
        line.add( np.array( 4 ), np.array( .25 ) )
    assert [ l[ "add" ] for l in lines( view.path ) if "add" in l ] == [ [ 3, .5 ], [ 4, .25 ] ]


def test_without_numpy( tmp_path ):
    """what page.py needs: the Python of the system, with nothing installed"""
    code = f"""
import sys
sys.modules[ "numpy" ] = None
sys.path.insert( 0, { SRC !r} )
import sviz
v = sviz.View( { str( tmp_path / 'a.view' ) !r} )
v.chart().line().set( range( 1000 ), ( i * .5 for i in range( 1000 ) ) )
"""
    subprocess.run( [ sys.executable, "-c", code ], check = True )
    assert lines( tmp_path / "a.view" )[ -1 ] == { "end": True }       # the end of the program is the end of the view


def test_written_again_leaves_the_rest_alone( tmp_path ):
    path = tmp_path / "a.view"
    ( path / "data" ).mkdir( parents = True ); ( path / "modules" ).mkdir()
    for mine in ( "data/mine.npy", "data/1.bin", "modules/mine.js", "notes.md" ):
        ( path / mine ).write_text( "mine" )
    ( path / "modules/chart-0123456789ab.js" ).write_text( "of an older sviz" )
    for _ in range( 2 ):
        with sviz.View( path ) as view:
            view.chart().line().set( range( 500 ), range( 1, 501 ) )
    assert sorted( os.listdir( path / "data" ) ) == [ "000001.bin", "000002.bin", "1.bin", "mine.npy" ]
    assert "mine.js" in os.listdir( path / "modules" ) and "chart-0123456789ab.js" not in os.listdir( path / "modules" )
    assert ( path / "notes.md" ).read_text() == "mine"


def test_modules_copied_when_needed( tmp_path ):
    names = lambda v: sorted( f.name.split( "-" )[ 0 ] for f in ( v.path / "modules" ).iterdir() )
    with sviz.View( tmp_path / "a.view" ) as view:
        assert names( view ) == [ "core", "desk", "export" ]
        view.chart( "Gap" )
        assert names( view ) == [ "chart", "core", "desk", "export" ]
        view.chart( r"of \( \rho \)" )
        assert names( view ) == [ "chart", "core", "desk", "export", "math" ]
        view.scene()
        assert names( view ) == [ "blender", "chart", "core", "desk", "export", "math", "scene" ]       # a scene may load it
    with sviz.View( tmp_path / "b.view", profile = "report" ) as view:
        assert names( view ) == [ "chart", "core", "desk", "export", "math" ]
    with sviz.View( tmp_path / "c.view", modules_from = [ "../shared/" ] ) as view:
        view.chart()
        assert not ( view.path / "modules" ).exists()


def test_modules_import_nothing():
    """a fingerprint covers one file: a module that would import another would escape it"""
    import re
    for m in sviz.modules.values():
        if m.name != "math":
            assert not re.search( rb"^\s*import\b|\bfrom\s+[\"']|\bimport\(", m.code, re.M ), m.name


def test_title_cannot_leave_its_place( tmp_path ):
    with sviz.View( tmp_path / "a.view", "</title><script>alert(1)</script>", instant = "</script><b>" ) as view:
        page = ( view.path / "index.html" ).read_text()
    assert "<script>alert" not in page and "</script><b>" not in page


def test_forked_child_does_not_end_the_view( tmp_path ):
    if not hasattr( os, "fork" ):
        pytest.skip( "no fork here" )
    code = f"""
import os, sys
sys.path.insert( 0, { SRC !r} )
import sviz
v = sviz.View( { str( tmp_path / 'a.view' ) !r} )
line = v.chart().line()
if os.fork() == 0:
    sys.exit( 0 )
os.wait()
line.add( 1, 1 )
"""
    subprocess.run( [ sys.executable, "-W", "ignore", "-c", code ], check = True )
    assert [ "end" in l for l in lines( tmp_path / "a.view" ) ] == [ False ] * 4 + [ True ]


def test_use( tmp_path ):
    view = sviz.View( tmp_path, embedded = True )
    view.use( "math" )
    assert '"profile": {"math": {}}' in view.head() and '"id": null' in view.head() and not ( tmp_path / "view.jsonl" ).exists()
    assert [ f.name.split( "-" )[ 0 ] for f in ( tmp_path / "modules" ).iterdir() if "math" in f.name ] == [ "math" ]
    with pytest.raises( ValueError, match = "unknown" ):
        view.use( "maths" )
