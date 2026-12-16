import json
import re

import numpy as np
import pytest
import sviz
from sviz.refresh import refresh


def test_the_views_of_a_site_take_the_new_modules( tmp_path, browser, serve, monkeypatch ):
    for name in "ab":
        with sviz.View( tmp_path / f"guide/{ name }.view", modules_from = [ "../../sviz/" ] ) as view:
            view.scene().cloud( color = "#ff0000" ).set( np.eye( 2 ) )
    with sviz.View( tmp_path / "alone.view" ) as view:
        view.chart( "c" ).line().set( [ 0, 1 ], [ 0, 1 ] )
    ( tmp_path / "index.html" ).write_text( "not a view" )
    sviz.View.copy_modules( tmp_path / "sviz" )
    assert refresh( tmp_path ) == [ ]                                       # nothing to do
    before = { f.name for f in ( tmp_path / "sviz" ).iterdir() }
    data   = { f: f.read_bytes() for f in tmp_path.rglob( "*" ) if f.suffix in ( ".jsonl", ".bin" ) }

    newer = tmp_path / "core.js"; newer.write_bytes( sviz.modules[ "core" ].code + b"\n// newer" )
    monkeypatch.setitem( sviz.modules, "core", sviz.Module( "core", newer ) )
    assert len( refresh( tmp_path ) ) == 3
    after = { f.name for f in ( tmp_path / "sviz" ).iterdir() }
    assert len( after ) == len( before ) and after - before == { sviz.modules[ "core" ].file }        # the older one is gone
    alone = { f.name.split( "-" )[ 0 ] for f in ( tmp_path / "alone.view/modules" ).iterdir() }
    assert "scene" not in alone and ( tmp_path / "alone.view/modules" / sviz.modules[ "core" ].file ).is_file()
    assert all( f.read_bytes() == b for f, b in data.items() )
    browser.open( serve( tmp_path ) + "guide/a.view/index.html" ); browser.until( "document.querySelector( '.sviz-scene' )?.dataset.drawn > 0" )
    assert not browser.said()


def test_a_view_older_than_a_module( tmp_path ):
    """written when a scene brought nothing with it, and a page did not say its version"""
    sviz.View( tmp_path / "v.view" ).scene().view.close()
    page = tmp_path / "v.view/index.html"; text = page.read_text()
    pin  = json.loads( re.search( r"id=sviz>(.*?)</script>", text )[ 1 ] ); del pin[ "version" ], pin[ "modules" ][ "blender" ]
    page.write_text( re.sub( r"(id=sviz>).*?(</script>)", lambda m: m[ 1 ] + json.dumps( pin ) + m[ 2 ], text ) ); ( tmp_path / "v.view/modules" / sviz.modules[ "blender" ].file ).unlink()
    assert refresh( tmp_path ) == [ page ] and ( tmp_path / "v.view/modules" / sviz.modules[ "blender" ].file ).is_file()
    assert json.loads( re.search( r"id=sviz>(.*?)</script>", page.read_text() )[ 1 ] )[ "version" ] == sviz.version.VERSION


def test_a_module_that_is_not_known( tmp_path, monkeypatch ):
    ( tmp_path / "m.js" ).write_text( "export default 1" ); monkeypatch.setitem( sviz.modules, "mine", sviz.Module( "mine", tmp_path / "m.js" ) )
    sviz.View( tmp_path / "v.view" ).close(); monkeypatch.delitem( sviz.modules, "mine" )
    with pytest.raises( ValueError, match = "mine" ): refresh( tmp_path )


def test_a_page_that_looks_for_its_modules_in_the_wrong_place( tmp_path ):
    for name, place in ( ( "good", "../../sviz/" ), ( "wrong", "../sviz/" ), ( "elsewhere", "https://example.org/sviz/" ) ):
        sviz.View( tmp_path / f"guide/{ name }.view", modules_from = [ place ] ).close()
    sviz.View.copy_modules( tmp_path / "sviz" )
    with pytest.raises( ValueError, match = r"wrong\.view" ) as e: refresh( tmp_path )
    assert "good" not in str( e.value ) and "elsewhere" not in str( e.value )
