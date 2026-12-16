"""Writes src/sviz/web/modules/math.js: KaTeX whole in one file ( code, style, fonts ), so that one fingerprint covers it all.

    npm pack katex@0.16.11 ; tar xzf katex-0.16.11.tgz ; python3 tools/build_math.py package
"""
import base64
import json
import re
import sys
from pathlib import Path

katex = Path( sys.argv[ 1 ] )
version = json.loads( ( katex / "package.json" ).read_text() )[ "version" ]

def font( m ):
    data = ( katex / "dist/fonts" / m[ 1 ] ).read_bytes()
    return f'src:url(data:font/woff2;base64,{ base64.b64encode( data ).decode() }) format("woff2")'

css, nb = re.subn( r"src:url\(fonts/([\w-]+\.woff2)\)[^;}]*", font, ( katex / "dist/katex.min.css" ).read_text() )
assert nb == 20 and "url(fonts" not in css, "the style of KaTeX is not written as expected"

out = Path( __file__ ).resolve().parent.parent / "src/sviz/web/modules/math.js"
out.write_text( f"""// sviz, the formulas: KaTeX { version }, whole ( written by tools/build_math.py ). `render( element )` draws those between \\\\( \\\\) and $$ $$.
/*
{ ( katex / "LICENSE" ).read_text().strip() }
*/
{ ( katex / "dist/katex.min.js" ).read_text() }
{ ( katex / "dist/contrib/auto-render.min.js" ).read_text() }
const style = document.createElement("style"); style.textContent = { json.dumps( css ) }; document.head.append(style);
const delimiters = [{{ left: "$$", right: "$$", display: true }}, {{ left: "\\\\(", right: "\\\\)", display: false }}];
export const render = e => globalThis.renderMathInElement(e, {{ delimiters, throwOnError: false }});
export const start = () => render(document.body);       // in a profile: the formulas of the whole page
""", encoding = "utf-8" )
print( out, out.stat().st_size )
