from __future__ import annotations

import json
import re
from pathlib import Path

from .Module import WEB, modules
from .version import VERSION

PIN    = re.compile( r'(<script type="application/json" id=sviz>)(.*?)(</script>)', re.S )
LOADER = re.compile( r"(</script>\s*<script>\n)// What a page holds itself.*?(</script>)", re.S )


def refresh( directory ) -> list:
    """The pages of the views under `directory` ( or that of the view it is ) take the JavaScript of this sviz, their data untouched: for a site
    whose figures are not computed again. Where several views share their modules ( `modules_from` ), those go there too, and those that no page names
    any more are removed. Gives the pages that were written. A page whose addresses lead to no module is an error, said once the others are done."""
    directory = Path( directory )
    known     = { m.name: m.pin() for m in modules.values() }
    written, places, sources = [], {}, {}
    for page in sorted( directory.rglob( "index.html" ) ):
        text  = page.read_text( encoding = "utf-8" )
        found = PIN.search( text )
        if not found or not LOADER.search( text ):
            continue
        pin = json.loads( found[ 2 ] )
        unknown = set( pin[ "modules" ] ) - set( known )
        if unknown:
            raise ValueError( f"{ page }: its modules { sorted( unknown ) } are not known here: `sviz.modules.add` them first" )
        pin[ "modules" ], pin[ "version" ] = known, VERSION
        said = json.dumps( pin, ensure_ascii = False ).replace( "<", "\\u003c" )
        new  = LOADER.sub( lambda m: m[ 1 ] + ( WEB / "loader.js" ).read_text( encoding = "utf-8" ) + m[ 2 ], PIN.sub( lambda m: m[ 1 ] + said + m[ 3 ], text ) )
        if new != text:
            page.write_text( new, encoding = "utf-8" )
            written.append( page )
        here = [ ( page.parent / place ).resolve() for place in pin[ "from" ] if "://" not in place and not place.startswith( "/" ) ]
        for place in here:
            places.setdefault( place, set() ).update( pin[ "modules" ] )
        if len( here ) == len( pin[ "from" ] ):          # ( what another address holds is not known here )
            sources[ page ] = here
    for place, names in places.items():
        if place.is_dir():
            _replace( place, names )
    lost = [ f"{ page }: { ', '.join( map( str, here ) ) }" for page, here in sources.items() if not any( ( place / modules[ "core" ].file ).is_file() for place in here ) ]
    if lost:
        raise ValueError( "no module where these pages look for them ( `modules_from` ):\n" + "\n".join( lost ) )
    return written


def _replace( place, names ):
    """in the directory `place`, the files of these modules as they are now, in place of their older ones"""
    for name in names:
        module = modules[ name ]
        old    = [ f for f in place.glob( "*.js" ) if re.fullmatch( rf"{ name }-[0-9a-f]{{12}}\.js", f.name ) ]
        if old or any( name in modules[ n ].brings and any( place.glob( f"{ n }-*.js" ) ) for n in names ):      # ( a view only holds those it uses )
            module.copy_to( place )
            for f in old:
                if f.name != module.file:
                    f.unlink()
