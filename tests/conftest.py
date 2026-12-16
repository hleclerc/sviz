import sys
from pathlib import Path

import pytest

sys.path.insert( 0, str( Path( __file__ ).resolve().parent ) )
import browser as of_tests


@pytest.fixture( scope = "session" )
def browser():
    if not of_tests.electron():
        pytest.skip( "no Electron to open the pages: npm install electron, or SVIZ_ELECTRON" )
    b = of_tests.Browser()
    yield b
    b.close()


@pytest.fixture
def serve():
    servers = []
    def start( directory, ranges = True ):
        url, server = of_tests.serve( directory, ranges )
        servers.append( server )
        start.server = server
        return url
    yield start
    for s in servers:
        s.shutdown()
        s.server_close()
