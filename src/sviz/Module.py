"""The JavaScript files that draw, each known by its fingerprint."""
from __future__ import annotations

import base64
import hashlib
import re
from pathlib import Path


class Module:
    """One JavaScript file, complete in itself ( it imports nothing ), which draws the windows of some `kinds`. Its source may be cut
    in several files, put one after the other: `path` is then their directory, whose names give the order, or a list of files and directories.

    Its name in a view holds the beginning of its fingerprint, so that two versions live side by side, and the page gives the whole
    fingerprint to the browser, which refuses any other content, wherever it comes from.

    `brings`: the modules that it may load, put in a view with it."""

    def __init__( self, name: str, path, kinds = (), brings = () ):
        self.name, self.kinds, self.brings = name, tuple( kinds ), tuple( brings )
        self.paths     = [ Path( p ) for p in ( path if isinstance( path, ( list, tuple ) ) else [ path ] ) ]
        self.code      = b"\n".join( f.read_bytes() for p in self.paths for f in ( sorted( p.glob( "*.js" ) ) if p.is_dir() else [ p ] ) )
        digest         = hashlib.sha256( self.code ).digest()
        self.file      = f"{ name }-{ digest.hex()[ :12 ] }.js"
        self.integrity = "sha256-" + base64.b64encode( digest ).decode()

    def pin( self ) -> dict:
        return { "file": self.file, "integrity": self.integrity }

    def copy_to( self, directory ):
        """the file in `directory`; a file already there under that name is replaced only if it is not the same"""
        directory = Path( directory )
        directory.mkdir( parents = True, exist_ok = True )
        f = directory / self.file
        if not f.exists() or f.read_bytes() != self.code:
            f.write_bytes( self.code )


class Modules( dict ):
    """The modules known to the views made from now on, by name. A project brings its own:

        sviz.modules.add( "region", "web/region.js", kinds = [ "region" ] )
    """

    def add( self, name: str, path, kinds = (), brings = () ) -> Module:
        if not re.fullmatch( r"[a-z][a-z0-9_]*", name ):
            raise ValueError( f"the name of a module is made of lower case letters, digits and _, not { name!r}" )
        self[ name ] = Module( name, path, kinds, brings )
        return self[ name ]

    def of_kind( self, kind: str ) -> Module:
        """the last module added that draws `kind`"""
        for module in reversed( self.values() ):
            if kind in module.kinds:
                return module
        raise ValueError( f"no module draws a { kind!r} window ( known: { sorted( k for m in self.values() for k in m.kinds ) } )" )


WEB     = Path( __file__ ).resolve().parent / "web"
COLOURS, NUMBERS = WEB / "modules/colours.js", WEB / "modules/numbers.js"          # in each module that draws values as colours, graduated axes
modules = Modules()
modules.add( "core" , WEB / "modules/core"    )
modules.add( "math" , WEB / "modules/math.js" )
modules.add( "desk" , WEB / "modules/desk" )
modules.add( "export", WEB / "modules/export.js" )
modules.add( "chart", [ COLOURS, NUMBERS, WEB / "modules/chart" ], kinds = [ "chart" ] )
modules.add( "blender", WEB / "modules/blender.js" )
modules.add( "scene", [ COLOURS, NUMBERS, WEB / "modules/scene" ], kinds = [ "scene" ], brings = [ "blender" ] )
