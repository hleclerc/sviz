"""Balls that push one another until none goes into another one, followed while it runs, here or on another machine:

    errand run --cpus 1 --env lmo-numpy examples/packing.py steps=400
    python examples/packing.py out=packing.view            # by hand ( PYTHONPATH=src )
"""
import os
import sys
import time
from pathlib import Path

sys.path.insert( 0, str( Path( __file__ ).resolve().parent.parent / "src" ) )
import numpy as np
import sviz

args  = dict( a.split( "=", 1 ) for a in sys.argv[ 1: ] )
out   = os.environ.get( "ERRAND_OUT_DIR" ) or args.get( "out" ) or sys.exit( "run it with errand, or say out=DIR" )
steps = int( args.get( "steps", 200 ) )
pause = float( args.get( "pause", 0 ) )
rng   = np.random.default_rng( 0 )
n     = int( args.get( "n", 1200 ) )
p     = rng.uniform( -.4, .4, ( n, 3 ) )
r     = rng.uniform( .05, .1, n )

with sviz.View( Path( out ) / "packing.view", "A packing", instant = "step", compact = True ) as view:
    inside = view.scene( "Cut", cut = True, smooth = True )
    balls  = inside.cloud( "balls", field = "overlap" )
    view.scene( "Whole", items = [ balls ], camera = inside, cut = False, smooth = True )
    depth  = view.chart( "Overlaps", log = True, xlabel = "steps", x_is_instant = True )
    worst, mean = depth.line( "the worst" ), depth.line( "mean" )
    for k in range( steps ):
        d   = p[ :, None ] - p[ None ]
        l   = np.sqrt( ( d ** 2 ).sum( axis = 2 ) ) + 10 * np.eye( n )
        o   = np.maximum( 0, r[ :, None ] + r[ None ] - l )
        worst.add( k, o.max() ); mean.add( k, o.mean( axis = 1 ).mean() )
        if k % 5 == 0 or k == steps - 1:
            balls.set( p, radius = r, fields = { "overlap": o.max( axis = 1 ) }, at = k )
        p = p + .4 * ( d / l[ :, :, None ] * o[ :, :, None ] ).sum( axis = 1 )
        time.sleep( pause )
