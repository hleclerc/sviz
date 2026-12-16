"""A view read back, and written for ParaView ( read here as its XML reader does )."""
import re
import struct
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np
import pytest

import sviz
from sviz.polytope import faces


def content( path ):
    """{ name: array } of a file, and its text"""
    raw  = path.read_bytes(); cut = raw.index( b"   _" ) + 4; text = raw[ :cut ].decode(); out = {}
    kind = { "Float32": "f4", "Float64": "f8", "Int32": "i4", "Int64": "i8", "UInt8": "u1" }
    for t, name, width, at in re.findall( r'<DataArray type="(\w+)" Name="(.*?)" NumberOfComponents="(\d+)" format="appended" offset="(\d+)"', text ):
        at = cut + int( at ); nb, size, last = struct.unpack_from( "<3Q", raw, at ) if raw[ at : at + 8 ] != bytes( 8 ) else ( 0, 0, 0 )
        sizes = struct.unpack_from( f"<{ nb }Q", raw, at + 24 ); at += 24 + 8 * nb; parts = []
        for k, s in enumerate( sizes ):
            parts.append( zlib.decompress( raw[ at : at + s ] ) ); at += s
            assert len( parts[ -1 ] ) == ( last if k == nb - 1 and last else size )
        a = np.frombuffer( b"".join( parts ), "<" + kind[ t ] ); out[ name ] = a.reshape( -1, int( width ) ) if width != "1" else a
    return out, text


def volume( polygons ):
    """by the divergence theorem, whatever the way each face turns"""
    p = np.concatenate( polygons ).mean( axis = 0 ); total = 0
    for f in polygons:
        n = sum( np.cross( a - f[ 0 ], b - f[ 0 ] ) for a, b in zip( f[ 1: ], f[ 2: ] ) ) / 2
        total += abs( ( f[ 0 ] - p ) @ n ) / 3
    return total


@pytest.mark.parametrize( "compact", [ False, True ] )
def test_states_and_fields( tmp_path, compact ):
    n = 3000; p = np.random.default_rng( 0 ).uniform( -1, 1, ( n, 3 ) )
    with sviz.View( tmp_path / "v", instant = "t", compact = compact ) as view:
        c = view.scene().cloud( "the balls" )
        c.set( p, radius = .1, fields = { "x": p[ :, 0 ] }, at = .5 )
        c.set( p[ :2 ], radius = [ 1, 2 ], colors = [ [ 1, 0, 0 ], [ 0, 0, 1 ] ], at = 2 ); c.add( [ [ 5, 5, 5 ] ], radius = 3 )
        view.chart( "not a scene" ).line().add( 0, 1 )
    assert sviz.write_vtk( view, tmp_path / "out" ) == [ tmp_path / "out/the-balls.pvd" ]
    assert re.findall( r'timestep="(.*?)".*file="(.*?)"', ( tmp_path / "out/the-balls.pvd" ).read_text() ) == [ ( "0.5", "the-balls/00000.vtu" ), ( "2.0", "the-balls/00001.vtu" ) ]
    a, text = content( tmp_path / "out/the-balls/00000.vtu" )
    assert np.abs( a[ "points" ] - p ).max() < 1e-4 and np.abs( a[ "x" ] - p[ :, 0 ] ).max() < 1e-4 and np.allclose( a[ "radius" ], .1 ) and ( a[ "types" ] == 1 ).all()
    assert f'NumberOfPoints="{ n }" NumberOfCells="{ n }"' in text
    a, _ = content( tmp_path / "out/the-balls/00001.vtu" )
    assert a[ "points" ][ 2 ].tolist() == [ 5, 5, 5 ] and a[ "radius" ].tolist() == [ 1, 2, 3 ] and a[ "RGBA" ].tolist() == [ [ 255, 0, 0, 255 ], [ 0, 0, 255, 255 ], [ 255 ] * 4 ]


def test_cells_fill_their_box():
    rng = np.random.default_rng( 1 ); seeds = rng.uniform( 0, 1, ( 60, 3 ) ); total = 0
    for s in seeds:
        o = seeds[ ( seeds != s ).any( axis = 1 ) ]
        total += volume( faces( o - s, ( ( o ** 2 ).sum( axis = 1 ) - s @ s ) / 2, ( ( 0, 0, 0 ), ( 1, 1, 1 ) ) ) )
    assert abs( total - 1 ) < 1e-9


def test_polytopes():
    cube = ( ( 0, 0, 0 ), ( 1, 1, 1 ) )
    assert len( faces( np.zeros( ( 0, 3 ) ), [], cube ) ) == 6
    f = faces( [ [ 1, 1, 1 ] ], [ 1 ], cube ); assert sorted( map( len, f ) ) == [ 3, 3, 3, 3 ] and abs( volume( f ) - 1 / 6 ) < 1e-12      # through three corners
    assert faces( [ [ 1, 0, 0 ] ], [ -1 ], cube ) == []
    assert len( faces( [ [ 1, 0, 0 ], [ 2, 0, 0 ] ], [ 1, 2 ], cube ) ) == 6                                      # on a side of the box, twice
    p, = faces( [ [ 1, 1 ] ], [ 1 ], ( ( 0, 0 ), ( 1, 1 ) ) ); assert len( p ) == 3


def test_the_other_items( tmp_path ):
    a = np.zeros( ( 2, 3, 4 ) ); a[ 1, 0, 0 ] = 2; a[ 0, 2, 3 ] = np.nan
    with sviz.View( tmp_path / "v", instant = ( "m", "t" ) ) as view:
        s = view.scene()
        s.edges( "e" ).set( [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ] ], fields = { "k": [ 1, 2 ] } )
        s.faces( "f" ).set( [ [ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ], [ 2, 2, 0 ] ], [ [ 0, 1, 2, 3 ], [ 1, 4, 2 ] ] )
        s.cells( "c" ).set( [ ( [ [ 1, 0, 0, 1 ] ], [ 1 ] ) ], box = ( [ 0 ] * 4, [ 1 ] * 4 ), fields = { "n": [ 7 ] } )
        s.volume( "v", corners = ( ( 0, 0, 0 ), ( 2, 6, 4 ) ) ).set( a )
        s.image( "photo" ).set( np.arange( 18, dtype = "u1" ).reshape( 2, 3, 3 ) )
        s.cloud( "four" ).set( [ [ 1, 2, 3, 4 ] ] ); d = s.cloud( "e" )
        for m in ( 1, 2 ):
            d.set( [ [ m, 0 ] ], at = ( m, 0 ) )
    out = { f.name: f for f in sviz.write_vtk( tmp_path / "v", tmp_path / "out" ) }
    assert set( out ) == { "e.vtu", "f.vtu", "c.vtu", "v.vti", "photo.vti", "four.vtu", "e-2.pvd" }
    e, _ = content( out[ "e.vtu" ] ); assert e[ "connectivity" ].tolist() == [ 0, 1, 1, 2 ] and e[ "offsets" ].tolist() == [ 2, 4 ] and e[ "k" ].tolist() == [ 1, 2 ]
    f, _ = content( out[ "f.vtu" ] ); assert f[ "connectivity" ].tolist() == [ 0, 1, 2, 3, 1, 4, 2 ] and f[ "offsets" ].tolist() == [ 4, 7 ]
    c, _ = content( out[ "c.vtu" ] ); assert c[ "points" ][ :, 0 ].max() == .5 and set( c[ "n" ] ) == { 7 }           # cut at x3 = 0.5
    v, text = content( out[ "v.vti" ] ); assert v[ "v" ][ 1 ] == 2 and np.isnan( v[ "v" ][ 0 + 2 * 2 + 6 * 3 ] ) and 'Spacing="1.0 2.0 1.0"' in text
    p, _ = content( out[ "photo.vti" ] ); assert p[ "photo" ][ 1 ].tolist() == [ 9, 10, 11 ]                          # x first
    q, _ = content( out[ "four.vtu" ] ); assert q[ "x3" ].tolist() == [ 4 ]
    assert '"e-2": [[1.0, 0.0], [2.0, 0.0]]' in ( tmp_path / "out/instants.json" ).read_text()


def test_from_the_shell( tmp_path ):
    with sviz.View( tmp_path / "v" ) as view:
        view.scene().cloud().set( [ [ 0, 0, 0 ] ] )
    run = lambda *a: subprocess.run( [ sys.executable, "-m", "sviz", *map( str, a ) ], capture_output = True, text = True, cwd = Path( sviz.__file__ ).parent.parent )
    assert run( "vtk", tmp_path / "v", tmp_path / "out" ).stdout.strip() == str( tmp_path / "out/cloud.vtu" ) and run().returncode == 1
