"""The server of sviz, and what `show` does where it is called."""
import http.client
import subprocess
import sys
import types

import pytest

import sviz
from sviz.Server import Server

show = sys.modules[ "sviz.show" ]


def asked( server, path, **headers ):
    c = http.client.HTTPConnection( "127.0.0.1", server.server_address[ 1 ], timeout = 5 ); c.request( "GET", path, headers = headers ); r = c.getresponse()
    return r.status, r.read(), r.getheader( "Content-Range" )


def test_parts_of_a_file( tmp_path ):
    ( tmp_path / "in" ).mkdir(); ( tmp_path / "in/a" ).write_bytes( b"0123456789" ); ( tmp_path / "out" ).write_text( "no" ); s = Server( tmp_path / "in" )
    assert asked( s, "/a" ) == ( 200, b"0123456789", None ) and asked( s, "/a", Range = "bytes=7-" ) == ( 206, b"789", "bytes 7-9/10" )
    assert asked( s, "/a", Range = "bytes=2-4" ) == ( 206, b"234", "bytes 2-4/10" ) and asked( s, "/a", Range = "bytes=10-" ) == ( 416, b"", "bytes */10" )
    assert asked( s, "/a", Host = "elsewhere.org" )[ 0 ] == 403 and { asked( s, p, Range = "bytes=0-" )[ 0 ] for p in ( "/../out", "/%2e%2e/out", "/..%2fout" ) } == { 404 }; s.close()


def test_in_a_notebook( tmp_path, monkeypatch ):
    framed = [ ]; ipython = types.ModuleType( "IPython" ); ipython.get_ipython = lambda: types.SimpleNamespace( kernel = 1 )
    inside = types.ModuleType( "IPython.display" ); inside.IFrame = lambda url, width, height: ( url, height ); inside.display = framed.append
    monkeypatch.setitem( sys.modules, "IPython", ipython ); monkeypatch.setitem( sys.modules, "IPython.display", inside )
    with sviz.View( tmp_path ) as view: sviz.show( view, height = 300 ); sviz.show( tmp_path )
    assert [ h for _, h in framed ] == [ 300, 500 ] and framed[ 0 ][ 0 ] == framed[ 1 ][ 0 ] and asked( show.SERVERS[ tmp_path.resolve() ], "/view.jsonl" )[ 0 ] == 200


@pytest.mark.parametrize( "there", [ True, False ] )
def test_elsewhere( tmp_path, monkeypatch, there ):
    ran, opened = [ ], [ ]; monkeypatch.setattr( show.shutil, "which", lambda name: name if there else None ); monkeypatch.setattr( show.webbrowser, "open", opened.append )
    monkeypatch.setattr( show.subprocess, "run", lambda c: ran.append( c ) or subprocess.CompletedProcess( c, 0 ) ); monkeypatch.setattr( show, "_interactive", lambda: True )
    sviz.View( tmp_path ).close(); sviz.show( tmp_path )
    assert ( ran, opened ) == ( ( [ [ "errand", "open", str( tmp_path.resolve() ) ] ], [ ] ) if there else ( [ ], [ show.served( tmp_path ) ] ) )
    with pytest.raises( ValueError, match = "not a view" ): sviz.show( tmp_path / "nothing" )
