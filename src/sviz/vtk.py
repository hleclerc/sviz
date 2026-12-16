"""What the scenes of a view show, as files for ParaView.

One series per item, so that ParaView can treat the balls apart from the volume: `balls.pvd`, which names one file per state with its time,
or the file alone when there is only one state. Points, edges, faces and cells are `.vtu`, images and volumes `.vti`, compressed.

    points    vertices, with `radius`, the fields, and `matrix` for ellipses: a Glyph of spheres scaled by `radius`, scale factor 2, shows the balls
    others    the fields and `RGBA` on each cell of the file; a cell of the view gives its faces, with its number in `cell`

With several axes of instants, the time is the rank of the state: ParaView has one time. `instants.json` says what each one is.
"""
from __future__ import annotations

import json
import re
import struct
import zlib
from pathlib import Path

from .polytope import faces
from .Record import Record

VERTEX, LINE, POLYGON = 1, 3, 7
NAMES = { "f2": "Float32", "f4": "Float32", "f8": "Float64", "i4": "Int32", "i8": "Int64", "u1": "UInt8" }
BLOCK = 1 << 20


def write_vtk( view, directory, axes = ( 0, 1, 2 ), at = None ) -> list:
    """The scenes of `view` ( its directory, or the `View` ) written in `directory`; gives back the files to open, one per item.

    axes   the dimensions that are the space of ParaView, when there are more than three; the others are values of the points, `x3`, `x4`…
    at     for cells in more than three dimensions, { dimension: value }: where they are cut; else in the middle of their box
    """
    record = Record( getattr( view, "path", view ) )
    out    = Path( directory )
    out.mkdir( parents = True, exist_ok = True )
    written, names, instants = [], set(), {}
    for item in record.items:
        if item.kind not in WRITERS or not item.states:
            continue
        name  = re.sub( r"[^\w.-]+", "-", item.name or item.kind ).strip( "-" ) or item.kind
        name  = next( n for n in ( name, *( f"{ name }-{ k }" for k in range( 2, len( names ) + 3 ) ) ) if n not in names )
        names.add( name )
        one   = lambda parts, stem: WRITERS[ item.kind ]( record, item, parts, stem, axes, at or {} )
        if len( item.states ) == 1:
            written.append( one( item.states[ 0 ][ 1 ], out / name ) )
            continue
        ( out / name ).mkdir( exist_ok = True )
        lines = []
        for k, ( instant, parts ) in enumerate( item.states ):
            time = instant[ 0 ] if instant and len( instant ) == 1 else k if instant else 0
            file = one( parts, out / name / f"{ k:05d}" )
            lines.append( f'    <DataSet timestep="{ time!r}" group="" part="0" file="{ name }/{ file.name }"/>' )
        if len( record.axes ) > 1:
            instants[ name ] = [ instant for instant, _ in item.states ]
        written.append( out / f"{ name }.pvd" )
        written[ -1 ].write_text( "\n".join( [ '<?xml version="1.0"?>', '<VTKFile type="Collection" version="0.1" byte_order="LittleEndian">', "  <Collection>", *lines, "  </Collection>", "</VTKFile>", "" ] ) )
    if instants:
        ( out / "instants.json" ).write_text( json.dumps( { "axes": record.axes, "instants": instants }, ensure_ascii = False ) )
    return written


# ── the items ────────────────────────────────────────────────────────────────

def _joined( record, parts, key ):
    import numpy as np
    return np.concatenate( [ record.array( p[ key ] ) for p in parts ] )


def _space( positions, axes ):
    """( the points in the space, the other coordinates as values )"""
    import numpy as np
    p    = positions.reshape( len( positions ), -1 )
    seen = [ a for a in axes if a < p.shape[ 1 ] ]
    out  = np.zeros( ( len( p ), 3 ), "f4" )
    out[ :, : len( seen ) ] = p[ :, seen ]
    return out, { f"x{ k }": p[ :, k ] for k in range( p.shape[ 1 ] ) if k not in seen }


def _values( record, parts, count ) -> dict:
    """the fields and the colours; what a part does not have is nan there, or opaque white"""
    import numpy as np
    out = {}
    for name in dict.fromkeys( n for p in parts for n in p.get( "fields", {} ) ):
        out[ name ] = np.concatenate( [ record.array( p[ "fields" ][ name ] ) if name in p.get( "fields", {} ) else np.full( n, np.nan, "f4" ) for p, n in zip( parts, count ) ] )
    if any( "color" in p for p in parts ):
        out[ "RGBA" ] = np.concatenate( [ record.array( p[ "color" ] ).astype( "u1" ).reshape( n, 4 ) if "color" in p else np.full( ( n, 4 ), 255, "u1" ) for p, n in zip( parts, count ) ] )
    return out


def _cloud( record, item, parts, stem, axes, at ):
    import numpy as np
    count     = [ len( record.array( p[ "position" ] ) ) for p in parts ]
    parts     = [ p for p, n in zip( parts, count ) if n ] or parts[ :1 ]
    count     = [ n for n in count if n ] or [ 0 ]
    points, v = _space( _joined( record, parts, "position" ) if sum( count ) else np.zeros( ( 0, 3 ) ), axes )
    if any( "radius" in p for p in parts ):
        v[ "radius" ] = np.concatenate( [ np.broadcast_to( record.array( p.get( "radius", 0 ) ), n ) for p, n in zip( parts, count ) ] ).astype( "f4" )
    if all( "matrix" in p for p in parts ):
        m = _joined( record, parts, "matrix" ).reshape( -1, 4 )
        v[ "matrix" ] = np.zeros( ( len( m ), 9 ), "f4" )
        v[ "matrix" ][ :, [ 0, 1, 3, 4 ] ] = m
    n = np.arange( len( points ) )
    return _vtu( stem, points, n, n + 1, VERTEX, { **v, **_values( record, parts, count ) }, {} )


def _edges( record, item, parts, stem, axes, at ):
    points, v = _space( record.array( parts[ 0 ][ "position" ] ), axes )
    e = record.array( parts[ 0 ][ "edge" ] ).astype( "i8" ).reshape( -1, 2 )
    return _vtu( stem, points, e.reshape( -1 ), ( 1 + _range( len( e ) ) ) * 2, LINE, v, _values( record, parts, [ len( e ) ] ) )


def _faces( record, item, parts, stem, axes, at ):
    points, v = _space( record.array( parts[ 0 ][ "position" ] ), axes )
    start = record.array( parts[ 0 ][ "start" ] ).astype( "i8" )
    return _vtu( stem, points, record.array( parts[ 0 ][ "corner" ] ).astype( "i8" ), start[ 1: ], POLYGON, v, _values( record, parts, [ len( start ) - 1 ] ) )


def _cells( record, item, parts, stem, axes, at ):
    import numpy as np
    line   = parts[ 0 ]
    start  = record.array( line[ "start" ] ).astype( "i8" )
    n      = record.array( line[ "direction" ] ).astype( "f8" ).reshape( start[ -1 ], -1 )
    o      = record.array( line[ "offset" ] ).astype( "f8" )
    lo, hi = _box_of( record, item, n.shape[ 1 ] )
    seen   = [ a for a in axes if a < n.shape[ 1 ] ]
    rest   = [ k for k in range( n.shape[ 1 ] ) if k not in seen ]
    o      = o - n[ :, rest ] @ np.array( [ at.get( k, ( lo[ k ] + hi[ k ] ) / 2 ) for k in rest ] ) if rest else o
    polygons, of = [], []
    for c in range( len( start ) - 1 ):
        k = slice( start[ c ], start[ c + 1 ] )
        f = faces( n[ k ][ :, seen ], o[ k ], ( lo[ seen ], hi[ seen ] ) )
        polygons += f
        of += [ c ] * len( f )
    of        = np.array( of, "i8" )
    points, _ = _space( np.concatenate( polygons ) if polygons else np.zeros( ( 0, 3 ) ), ( 0, 1, 2 ) )
    values    = { k: v[ of ] for k, v in _values( record, parts, [ len( start ) - 1 ] ).items() }
    return _vtu( stem, points, _range( len( points ) ), np.cumsum( [ len( p ) for p in polygons ], dtype = "i8" ), POLYGON, {}, { **values, "cell": of.astype( "i4" ) } )


def _box_of( record, item, dims ):
    """what bounds the open cells: the box said with them, else that of the windows where they are"""
    import numpy as np
    seen  = { w.id for w in record.windows.values() if item.window == w.id or item.id in w.options.get( "items", () ) }
    boxes = lambda items: [ p[ "box" ] for i in items for _, parts in i.states for p in parts if isinstance( p, dict ) and p.get( "box" ) and len( p[ "box" ][ 0 ] ) == dims ]
    b     = boxes( [ item ] ) or boxes( [ i for i in record.items if i.window in seen ] )
    if not b:
        raise ValueError( f"the cells { item.name!r}: say their `box`, for nothing else in their window bounds them" )
    b = np.array( b, "f8" )
    return b[ :, 0 ].min( axis = 0 ), b[ :, 1 ].max( axis = 0 )


def _picture( record, item, parts, stem, axes, at ):
    import numpy as np
    line = parts[ 0 ]
    a    = record.array( line[ "values" ] )
    rgb  = a.ndim == 3 and item.kind == "image"
    grid = a.shape[ :2 ] if rgb else a.shape
    if rgb:
        a = a.astype( "u1" )
    elif a.dtype != np.uint8:
        a = np.where( a == -2, np.nan, a.astype( "f4" ) * line.get( "unit", 1 ) ).astype( "f4" )
    lo, hi  = item.options.get( "corners" ) or ( [ 0 ] * len( grid ), grid )
    flat    = [ k for k in range( len( lo ) ) if len( lo ) > len( grid ) and lo[ k ] == hi[ k ] ][ :1 ]      # a slice in the space
    along   = [ k for k in range( len( lo ) ) if k not in flat ]
    number, origin, step = [ 0, 0, 0 ], [ 0.0, 0.0, 0.0 ], [ 1.0, 1.0, 1.0 ]
    for k, v in enumerate( lo ):
        origin[ k ] = float( v )
    for k, m in zip( along, grid ):
        number[ k ], step[ k ] = m, ( hi[ k ] - lo[ k ] ) / m
    values = np.stack( [ a[ :, :, c ].ravel( order = "F" ) for c in range( 3 ) ], axis = 1 ) if rgb else a.ravel( order = "F" )
    extent = " ".join( f"0 { m }" for m in number )
    return _file( stem.with_name( stem.name + ".vti" ), "ImageData", f' WholeExtent="{ extent }" Origin="{ " ".join( map( repr, origin ) ) }" Spacing="{ " ".join( map( repr, step ) ) }"', f'Extent="{ extent }"', { "CellData": { item.name or item.kind: values } } )


WRITERS = { "cloud": _cloud, "edges": _edges, "faces": _faces, "cells": _cells, "image": _picture, "volume": _picture }


# ── the files ────────────────────────────────────────────────────────────────

def _range( n ):
    import numpy as np
    return np.arange( n, dtype = "i8" )


def _vtu( stem, points, corners, ends, kind, on_points, on_cells ):
    import numpy as np
    return _file( stem.with_name( stem.name + ".vtu" ), "UnstructuredGrid", "", f'NumberOfPoints="{ len( points ) }" NumberOfCells="{ len( ends ) }"', {
        "Points"   : { "": points },
        "Cells"    : { "connectivity": np.asarray( corners, "i8" ), "offsets": np.asarray( ends, "i8" ), "types": np.full( len( ends ), kind, "u1" ) },
        "PointData": on_points,
        "CellData" : on_cells,
    } )


def _file( path, kind, whole, piece, sections ):
    """the XML, and at its end the arrays, each one deflated by blocks"""
    from xml.sax.saxutils import quoteattr
    import numpy as np
    text  = [ '<?xml version="1.0"?>', f'<VTKFile type="{ kind }" version="1.0" byte_order="LittleEndian" header_type="UInt64" compressor="vtkZLibDataCompressor">', f"  <{ kind }{ whole }>", f"    <Piece { piece }>" ]
    data, size = [], 0
    for section, arrays in sections.items():
        text.append( f"      <{ section }>" )
        for name, a in arrays.items():
            a     = np.asarray( a )
            a     = a.astype( "f4" if a.dtype.str[ 1: ] == "f2" else "i8" if a.dtype.kind == "u" and a.itemsize > 1 else a.dtype.newbyteorder( "<" ) )
            width = a.shape[ 1 ] if a.ndim > 1 else 1
            text.append( f'        <DataArray type="{ NAMES[ a.dtype.str[ 1: ] ] }" Name={ quoteattr( name or "points" ) } NumberOfComponents="{ width }" format="appended" offset="{ size }"/>' )
            blob  = _deflated( a.tobytes() )
            data.append( blob )
            size += len( blob )
        text.append( f"      </{ section }>" )
    text += [ "    </Piece>", f"  </{ kind }>", '  <AppendedData encoding="raw">', "   _" ]
    with open( path, "wb" ) as f:
        f.write( "\n".join( text ).encode( "utf-8" ) )
        f.writelines( data )
        f.write( b"\n  </AppendedData>\n</VTKFile>\n" )
    return path


def _deflated( raw ):
    blocks = [ zlib.compress( raw[ i : i + BLOCK ], 6 ) for i in range( 0, len( raw ), BLOCK ) ]
    if not blocks:
        return struct.pack( "<Q", 0 )
    return struct.pack( f"<{ 3 + len( blocks ) }Q", len( blocks ), BLOCK, len( raw ) % BLOCK, *map( len, blocks ) ) + b"".join( blocks )
