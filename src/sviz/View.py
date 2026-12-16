from __future__ import annotations

import html
import json
import re
from pathlib import Path

from .Chart import Chart
from .Journal import Journal
from .Module import WEB, modules

PROFILES = {
    "report": { "chart": { }, "math": { } },
}

OF_MODULE = re.compile( r"[a-z][a-z0-9_]*-[0-9a-f]{12}\.js" )


class View:
    """A directory that any HTTP server shows:

        index.html      small: the title, the modules and their fingerprints
        view.jsonl      the journal: windows, items, values. It only gets longer, and the open page follows it
        data/*.bin      the large arrays
        modules/*.js    the JavaScript

    profile       modules loaded from the start, whatever appears: a name of `sviz.View.PROFILES`, a list of modules, or their settings
                  ( `{ "chart": { "height": 240 } }` ). The others are loaded when something needs them.
    modules_from  addresses ( a list ) where the page takes the modules, instead of a copy in the view: the first that gives the file
                  with the right fingerprint. `sviz.View.copy_modules( DIR )` fills such a place.
    instant       what `at` counts ( "pass", "time" ), written beside the slider
    lang          the language of the few words of the page: "en" or "fr"
    embedded      the page is written by someone else: no index.html here. `Window.place()` says where a window goes, and `head()` what
                  that page needs.
    """

    PROFILES = PROFILES

    def __init__( self, path, title: str | None = None, *, profile = (), modules_from = None, instant = "", lang = "en", embedded = False ):
        self.path      = Path( path )
        self.title     = self.path.stem if title is None else title
        self.profile   = _profile( profile )
        self.instant   = instant
        self.lang      = lang
        self.embedded  = embedded
        self.places    = list( modules_from ) if modules_from else None
        self.modules   = dict( modules )                  # those known when the view is made
        self.kinds     = { k: m.name for m in self.modules.values() for k in m.kinds }
        self.journal   = None
        self.nb_ids    = 0

        unknown = [ m for m in self.profile if m not in self.modules ]
        if unknown:
            raise ValueError( f"unknown modules in the profile: { unknown } ( known: { sorted( self.modules ) } )" )

        self.path.mkdir( parents = True, exist_ok = True )
        self._remove_old_modules()
        for name in ( "core", *self.profile ):
            self._need( name )
        if not embedded:
            self.journal = Journal( self.path )
            page = ( WEB / "index.html" ).read_text( encoding = "utf-8" )
            page = page.replace( "@LANG@", html.escape( lang, True ) ).replace( "@TITLE@", html.escape( self.title ) ).replace( "@HEAD@", self.head() )
            ( self.path / "index.html" ).write_text( page, encoding = "utf-8" )

    # ── what one puts in it ──────────────────────────────────────────────────

    def chart( self, title = "", **options ) -> Chart:
        """A window of curves and measures: see `Chart` for the options"""
        return Chart( self, title, **options )

    def close( self ):
        """Nothing more will come. Done by itself when the program ends, or at the end of a `with`"""
        if self.journal:
            self.journal.close()

    def __enter__( self ):
        return self

    def __exit__( self, *_ ):
        self.close()

    # ── in a page of one's own ───────────────────────────────────────────────

    def use( self, module: str, **settings ):
        """This module from the start, as a profile would say it; before `head`"""
        if module not in self.modules:
            raise ValueError( f"unknown module { module!r} ( known: { sorted( self.modules ) } )" )
        self.profile = { **self.profile, module: settings }
        self._need( module )

    def head( self ) -> str:
        """What a page needs in its <head> to show the windows of this view; asked once they are there"""
        pin = {
            "id"      : self.journal.id if self.journal else None,
            "embedded": self.embedded,
            "lang"    : self.lang,
            "instant" : self.instant,
            "from"    : self.places or [ "modules/" ],
            "modules" : { m.name: m.pin() for m in self.modules.values() },
            "kinds"   : self.kinds,
            "profile" : self.profile,
        }
        text = json.dumps( pin, ensure_ascii = False ).replace( "<", "\\u003c" )        # never the end of the script
        return f'<script type="application/json" id=sviz>{ text }</script>\n<script>\n{ ( WEB / "loader.js" ).read_text( encoding = "utf-8" ) }</script>'

    @staticmethod
    def copy_modules( directory ):
        """The modules of sviz in `directory`, for views that share them ( `modules_from` )"""
        for module in modules.values():
            module.copy_to( directory )

    # ── for windows and items ────────────────────────────────────────────────

    def _say( self, **line ):
        if self.journal is None:
            self.journal = Journal( self.path )
        self.journal.say( **line )

    def _numbers( self, values ):
        return self.journal.numbers( values )

    def _new_window( self, kind, title, options ) -> int:
        if kind not in self.kinds:
            modules.of_kind( kind )                       # says what is known
            raise ValueError( f"the module that draws { kind!r} was added after this view was made" )
        self._need( self.kinds[ kind ] )
        return self._new( options, window = kind, title = title )

    def _new_item( self, window, kind, name, options ) -> int:
        return self._new( options, item = kind, of = window.id, name = name )

    def _new( self, options, **line ) -> int:
        texts = [ v for v in ( *line.values(), *options.values() ) if isinstance( v, str ) ]
        if any( "\\(" in t or "$$" in t for t in texts ):
            self._need( "math" )
        self.nb_ids += 1
        self._say( id = self.nb_ids, **line, **{ k: v for k, v in options.items() if v not in ( None, False, "" ) } )
        return self.nb_ids

    def _need( self, name ):
        if not self.places:
            self.modules[ name ].copy_to( self.path / "modules" )

    def _remove_old_modules( self ):
        """those that a previous writing of the view left, and that this page does not know"""
        known = { m.file for m in self.modules.values() }
        for f in ( self.path / "modules" ).glob( "*.js" ):
            if OF_MODULE.fullmatch( f.name ) and f.name not in known:
                f.unlink()


def _profile( profile ) -> dict:
    if isinstance( profile, str ):
        if profile not in PROFILES:
            raise ValueError( f"no profile { profile!r} ( known: { sorted( PROFILES ) } )" )
        return PROFILES[ profile ]
    return dict( profile ) if isinstance( profile, dict ) else { name: { } for name in profile }
