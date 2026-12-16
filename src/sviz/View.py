from __future__ import annotations

import html
import json
import re
from pathlib import Path

from .Chart import Chart
from .Followed import Followed
from .Journal import Journal
from .Module import WEB, modules
from .version import VERSION
from .Scene import Scene

PROFILES = {
    "report": { "chart": { }, "math": { } },
}

THEMES = ( "dark", "light", "auto" )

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
    instant       what `at` counts ( "pass", "time" ), written beside the slider; several names for an instant on several axes, the
                  one that runs fastest the last: `instant = ( "mass", "iteration" )`, then `at = ( 0.1, 30 )`, or `at = { "mass": 0.1 }` for
                  what does not depend on the other
    fps           instants per second when they are played; by default all of them in six seconds
    compact       the arrays of the scenes take less room: deflated, and real numbers on two bytes between their extremes
    one_file      the arrays one after the other in one file of `data/` rather than in one each: for a view that is published, or kept with sources.
                  The page asks for the parts it needs; a server that does not know how to give a part gives it whole
    theme         "dark", "light", or "auto": that of the page it is shown in, else of the system. `?theme=` in the address says otherwise. A colour may
                  be one for each: `light-dark( #222, #ddd )`
    playable      False: no button to play the instants; or one value per axis
    layout        where the windows are at the start, as rows of titles: `[ [ "Balls", "Object" ], "Loss" ]`; those that are not named come below. One then
                  moves them by their titles, and the browser keeps what was done. `False`: a plain grid, nothing moves
    lang          the language of the few words of the page: "en" or "fr"
    embedded      the page is written by someone else: no index.html here. `Window.place()` says where a window goes, and `head()` what
                  that page needs.
    """

    PROFILES = PROFILES

    def __init__( self, path, title: str | None = None, *, profile = (), modules_from = None, instant = "", fps = None, compact = False,
                  lang = "en", embedded = False, layout = None, one_file = False, theme = "dark", playable = True ):
        if theme not in THEMES:
            raise ValueError( f"theme: one of { THEMES } is expected, not { theme!r}" )
        self.path      = Path( path )
        self.title     = self.path.stem if title is None else title
        self.profile   = _profile( profile )
        self.axes      = ( instant, ) if isinstance( instant, str ) else tuple( instant )
        self.fps       = fps
        self.compact   = compact
        self.one_file  = one_file
        self.theme     = theme
        self.playable  = [ bool( p ) for p in playable ] if isinstance( playable, ( tuple, list ) ) else [ bool( playable ) ] * len( self.axes )
        self.lang      = lang
        self.embedded  = embedded
        self.places    = list( modules_from ) if modules_from else None
        self.modules   = dict( modules )                  # those known when the view is made
        self.kinds     = { k: m.name for m in self.modules.values() for k in m.kinds }
        self.journal   = None
        self.nb_ids    = 0

        if not embedded and layout is not False:          # the windows can be moved; `False`: they stay in a grid
            self.profile = { **self.profile, "desk": { **self.profile.get( "desk", {} ), **( { "layout": [ [ row ] if isinstance( row, str ) else [ str( t ) for t in row ] for row in layout ] } if layout else {} ) } }

        unknown = [ m for m in self.profile if m not in self.modules ]
        if unknown:
            raise ValueError( f"unknown modules in the profile: { unknown } ( known: { sorted( self.modules ) } )" )

        self.path.mkdir( parents = True, exist_ok = True )
        self._remove_old_modules()
        for name in ( "core", "export", *self.profile ):
            self._need( name )
        if not embedded:
            self.journal = self._new_journal()
            page = ( WEB / "index.html" ).read_text( encoding = "utf-8" )
            page = page.replace( "@LANG@", html.escape( lang, True ) ).replace( "@THEME@", "light" if theme == "light" else "dark" ).replace( "@TITLE@", html.escape( self.title ) ).replace( "@HEAD@", self.head() )
            ( self.path / "index.html" ).write_text( page, encoding = "utf-8" )

    # ── what one puts in it ──────────────────────────────────────────────────

    def chart( self, title = "", **options ) -> Chart:
        """A window of curves and measures: see `Chart` for the options"""
        return Chart( self, title, **options )

    def scene( self, title = "", **options ) -> Scene:
        """A window of points, images, faces, cells and volumes, in 2D or in 3D: see `Scene` for the options"""
        return Scene( self, title, **options )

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
            "version" : VERSION,
            "id"      : self.journal.id if self.journal else None,
            "embedded": self.embedded,
            "lang"    : self.lang,
            "axes"    : self.axes,
            "fps"     : self.fps,
            "playable": self.playable,
            "theme"   : self.theme,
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
            self.journal = self._new_journal()
        self.journal.say( **line )

    def _new_journal( self ):
        return Journal( self.path, Followed.by_errand( self.path, self.title, page = not self.embedded ), self.one_file )

    def _instant( self, at ):
        """an instant as the journal says it: a number, or one per axis, null where it does not matter"""
        if len( self.axes ) == 1 and not isinstance( at, dict ):
            return float( at )
        if isinstance( at, dict ):
            unknown = [ a for a in at if a not in self.axes ]
            if unknown or not at:
                raise ValueError( f"unknown axes in the instant { at }: { unknown } ( those of this view: { list( self.axes ) } )" )
            at = [ None if at.get( a ) is None else float( at[ a ] ) for a in self.axes ]
            return at if len( at ) > 1 else at[ 0 ]
        if isinstance( at, ( int, float ) ) or len( at ) != len( self.axes ):
            raise ValueError( f"an instant of this view has { len( self.axes ) } values, { list( self.axes ) }, not { at }" )
        return [ float( a ) for a in at ]

    def _numbers( self, values ):
        return self.journal.numbers( values )

    def _array( self, a, exact = False ):
        return self.journal.array( a, pack = self.compact, compact = self.compact and not exact )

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
        self._say( id = self.nb_ids, **line, **{ k: v for k, v in options.items() if not ( v is None or v is False or v == "" ) } )
        return self.nb_ids

    def _need( self, name ):
        if not self.places:
            for module in ( self.modules[ name ], *( self.modules[ n ] for n in self.modules[ name ].brings ) ):
                module.copy_to( self.path / "modules" )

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
