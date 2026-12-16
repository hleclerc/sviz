"""Pi by drawing points at random, followed while it runs:

    errand run --cpus 1 examples/pi.py seconds=600        # the view is on the run's page
    python examples/pi.py seconds=60 out=pi.view          # by hand ( PYTHONPATH=src )
"""
import math
import os
import random
import sys
import time
from pathlib import Path

try:
    import errand
except ImportError:
    errand = None

sys.path.insert( 0, str( Path( __file__ ).resolve().parent.parent / "src" ) )
import sviz

args = dict( a.split( "=", 1 ) for a in sys.argv[ 1: ] )
out  = os.environ.get( "ERRAND_OUT_DIR" ) or args.get( "out" ) or sys.exit( "run it with errand, or say out=DIR" )
end  = time.time() + float( args.get( "seconds", 60 ) )

with sviz.View( Path( out ) / "pi.view", "Pi, at random" ) as view:
    value = view.chart( r"Estimate of \( \pi \)", xlog = True, xlabel = "points drawn" )
    mean  = value.line( "estimate" )
    true  = value.line( "pi" )
    error = view.chart( "Error", log = True, xlog = True, xlabel = "points drawn" )
    seen  = error.points( "|estimate - pi|" )
    model = error.line( r"expected: \( \sqrt{ \pi ( 4 - \pi ) / n } \)" )
    if errand:
        errand.view( "pi.view", title = "Pi", last = "view.jsonl", open = errand.Static( "index.html" ) )

    random.seed( 0 )
    n = inside = 0
    step = 1000
    while time.time() < end:
        for _ in range( step ):
            inside += random.random() ** 2 + random.random() ** 2 < 1
        n += step
        p, sigma = 4 * inside / n, math.sqrt( math.pi * ( 4 - math.pi ) / n )
        mean .add( n, p, err = 2 * sigma )
        true .add( n, math.pi )
        seen .add( n, abs( p - math.pi ) )
        model.add( n, sigma )
        step = min( max( 1000, n // 20 ), 200_000 )  # as many samples per decade, then as many per second
        time.sleep( .5 )
