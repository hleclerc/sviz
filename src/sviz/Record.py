from __future__ import annotations

import json
import re
import zlib
from pathlib import Path
from types import SimpleNamespace

from .Journal import NAME


class Record:
    """A view already written, or still being written, read back from its directory: what it says so far.

        record = Record( "run.view" )
        for item in record.items: …             # kind, name, window, options, states: [ ( instant or None, parts ) ], the instants in order

    The parts of a state are what `set` gave, then what each `add` did, as the journal says them; `array` gives the arrays they name, and `samples` the curve of an item of a chart."""

    def __init__( self, path ):
        self.path = Path( path )
        if not ( self.path / NAME ).is_file():
            raise FileNotFoundError( f"{ self.path } is not the directory of a view: it has no { NAME }" )
        page       = self.path / "index.html"
        pin        = re.search( r'<script type="application/json" id=sviz>(.*?)</script>', page.read_text( encoding = "utf-8" ), re.S ) if page.is_file() else None
        self.axes  = json.loads( pin[ 1 ] )[ "axes" ] if pin else [ "" ]
        self.windows, self.items = {}, []
        items = {}
        for text in ( self.path / NAME ).read_text( encoding = "utf-8" ).split( "\n" )[ :-1 ]:      # ( a line counts once its end is there )
            line = json.loads( text )
            if "window" in line:
                w = SimpleNamespace( id = line.pop( "id" ), kind = line.pop( "window" ), title = line.pop( "title", "" ), options = line )
                self.windows[ w.id ] = w
            elif "item" in line:
                item = SimpleNamespace( id = line.pop( "id" ), kind = line.pop( "item" ), window = line.pop( "of" ), name = line.pop( "name", "" ), options = line, states = {}, last = None )
                items[ item.id ] = item
                self.items.append( item )
            elif "to" in line:
                item = items[ line[ "to" ] ]
                if "set" in line:
                    at = line.get( "at" )
                    item.last = None if at is None else tuple( at ) if isinstance( at, list ) else ( at, )
                    item.states[ item.last ] = [ line[ "set" ] ]
                else:
                    item.states.setdefault( item.last, [] ).append( line[ "add" ] )
        order = lambda at: () if at is None else tuple( float( "-inf" ) if v is None else v for v in at )
        for item in self.items:
            item.states = sorted( item.states.items(), key = lambda s: order( s[ 0 ] ) )
            del item.last

    def array( self, said ):
        """the array that the journal says, itself or the file it is in"""
        import numpy as np
        if not isinstance( said, dict ):
            return np.array( said, "f8" )                    # ( null is nan )
        with open( self.path / said[ "file" ], "rb" ) as f:
            f.seek( said.get( "from", 0 ) )
            raw, kind = f.read( said.get( "bytes", -1 ) ), np.dtype( "<" + said[ "type" ] )
        if said.get( "pack" ):
            raw = np.frombuffer( zlib.decompress( raw ), np.uint8 ).reshape( kind.itemsize, -1 ).T.tobytes()
        a = np.frombuffer( raw, kind ).reshape( said[ "shape" ] )
        if "step" not in said:
            return a
        return np.where( a == 65535, np.nan, np.array( said[ "lo" ] ) + np.array( said[ "step" ] ) * a ).astype( "f4" )

    def samples( self, item, at = None ) -> dict:
        """the samples of a line or of points, as `{ "x": [ n ], "y": [ n ] }`, with "low" and "high" when they have errors: what `set` gave ( at the
        instant `at`, a tuple ), then all that was added"""
        import numpy as np
        parts = dict( item.states )[ at ]
        of    = [ p if isinstance( p, dict ) else dict( zip( ( "x", "y", "low", "high" ), ( [ v ] for v in p ) ) ) for p in parts ]       # ( one sample alone is said without names )
        return { name: np.concatenate( [ self.array( p[ name ] ) if name in p else np.full( len( self.array( p[ "x" ] ) ), np.nan ) for p in of ] )
                 for name in ( "x", "y", "low", "high" ) if any( name in p for p in of ) }
