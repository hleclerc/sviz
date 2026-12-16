"""What a view says, in order: one JSON object per line of `view.jsonl`, a file that only gets longer."""
from __future__ import annotations

import json
import os
import re
import threading
import uuid
import weakref
from array import array
from pathlib import Path

from .columns import INLINE, TYPES, little_endian, number

NAME    = "view.jsonl"
OF_DATA = re.compile( r"\d{6}\.bin" )


class Journal:
    """Opened on a directory, it takes the place of the one that was there, and removes the data files that one named; nothing else
    of the directory is touched."""

    def __init__( self, directory ):
        self.directory = Path( directory )
        self.id        = uuid.uuid4().hex[ :12 ]          # said in the page too: a page never reads the journal of another
        self.nb_files  = 0
        self.lock      = threading.Lock()

        ( self.directory / "data" ).mkdir( parents = True, exist_ok = True )
        ( self.directory / NAME ).unlink( missing_ok = True )
        for f in ( self.directory / "data" ).iterdir():
            if OF_DATA.fullmatch( f.name ):
                f.unlink()

        self.file   = open( self.directory / NAME, "a", encoding = "utf-8" )
        self._close = weakref.finalize( self, _end, self.file, os.getpid() )      # at the latest when the program ends
        self.say( sviz = 1, id = self.id )

    def say( self, **line ):
        """one line, there for the readers as soon as this returns"""
        if not self._close.alive:
            raise ValueError( "this view is closed: nothing more can be added to it" )
        text = json.dumps( line, ensure_ascii = False, allow_nan = False, separators = ( ",", ":" ) ) + "\n"
        with self.lock:
            self.file.write( text )
            self.file.flush()

    def numbers( self, values: array ):
        """`values` as a line can say them: themselves, or the file they were put in ( written before the line that names it )"""
        if len( values ) <= INLINE:
            return [ number( v ) for v in values ]
        with self.lock:
            self.nb_files += 1
            name = f"data/{ self.nb_files:06d}.bin"
        ( self.directory / name ).write_bytes( little_endian( values ) )
        return { "file": name, "type": TYPES[ values.typecode ], "shape": [ len( values ) ] }

    def close( self ):
        """nothing more will come: the pages stop asking"""
        self._close()


def _end( file, pid ):
    if os.getpid() != pid:          # a forked child: the journal is its parent's
        return
    file.write( '{"end":true}\n' )
    file.close()
