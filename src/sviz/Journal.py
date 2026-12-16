"""What a view says, in order: one JSON object per line of `view.jsonl`, a file that only gets longer."""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import uuid
import weakref
from array import array
from pathlib import Path

from . import arrays
from .columns import INLINE, TYPES, little_endian, number

NAME    = "view.jsonl"
OF_DATA = re.compile( r"(\d{6}|[0-9a-f]{12})\.bin" )


class Journal:
    """Opened on a directory, it takes the place of the one that was there, and removes the data files that one named; nothing else
    of the directory is touched."""

    def __init__( self, directory, followed = None, one_file = False ):
        self.directory = Path( directory )
        self.followed  = followed                         # told after each line, and at the end: see `Followed`
        self.id        = uuid.uuid4().hex[ :12 ]          # said in the page too: a page never reads the journal of another
        self.nb_files  = 0
        self.one_file  = one_file                         # the arrays one after the other in `data/<id>.bin`
        self.nb_bytes  = 0
        self.places    = { }                              # of the contents already written: the faces and the edges of a mesh have the same corners
        self.lock      = threading.Lock()

        ( self.directory / "data" ).mkdir( parents = True, exist_ok = True )
        ( self.directory / NAME ).unlink( missing_ok = True )
        for f in ( self.directory / "data" ).iterdir():
            if OF_DATA.fullmatch( f.name ):
                f.unlink()

        self.file   = open( self.directory / NAME, "a", encoding = "utf-8" )
        self._close = weakref.finalize( self, _end, self.file, os.getpid(), followed )      # at the latest when the program ends
        self.say( sviz = 1, id = self.id )

    def say( self, **line ):
        """one line, there for the readers as soon as this returns"""
        if not self._close.alive:
            raise ValueError( "this view is closed: nothing more can be added to it" )
        text = json.dumps( line, ensure_ascii = False, allow_nan = False, separators = ( ",", ":" ) ) + "\n"
        with self.lock:
            self.file.write( text )
            self.file.flush()
        if self.followed:
            self.followed.grown()

    def numbers( self, values: array ):
        """`values` as a line can say them: themselves, or the file they were put in ( written before the line that names it )"""
        if len( values ) <= INLINE:
            return [ number( v ) for v in values ]
        return self._file( little_endian( values ), type = TYPES[ values.typecode ], shape = [ len( values ) ] )

    def array( self, a, pack = False, compact = False ):
        """the same for an array of numpy, of any shape. `pack`: its file is deflated; `compact`: and real numbers are codes on two bytes"""
        if a.size <= arrays.INLINE:
            return arrays.listed( a )
        line = { "shape": list( a.shape ) }
        if compact and a.dtype.str[ 1: ] == "f4" and a.ndim <= 2:
            a, line[ "lo" ], line[ "step" ] = arrays.codes( a )
        if pack or compact:
            line[ "pack" ] = True
        return self._file( arrays.packed( a ) if "pack" in line else arrays.little_endian( a ), type = a.dtype.str[ 1: ], **line )

    def _file( self, content: bytes, **how ) -> dict:
        """where the page finds `content`, and `how` it is read: written once whatever the number of lines that name it"""
        key = ( hashlib.blake2b( content, digest_size = 16 ).digest(), json.dumps( how ) )
        with self.lock:
            if key not in self.places:
                self.places[ key ] = self._write( content )
            return { **self.places[ key ], **how }

    def _write( self, content ) -> dict:
        if self.one_file:
            name, start = f"data/{ self.id }.bin", self.nb_bytes
            with open( self.directory / name, "ab" ) as f:
                f.write( content )
            self.nb_bytes += len( content )
            return { "file": name, "from": start, "bytes": len( content ) }
        self.nb_files += 1
        name = f"data/{ self.nb_files:06d}.bin"
        ( self.directory / name ).write_bytes( content )
        return { "file": name }

    def close( self ):
        """nothing more will come: the pages stop asking"""
        self._close()


def _end( file, pid, followed ):
    if os.getpid() != pid:          # a forked child: the journal is its parent's
        return
    file.write( '{"end":true}\n' )
    file.close()
    if followed:
        followed.ended()
