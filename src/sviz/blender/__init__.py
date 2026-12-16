"""Pictures of a scene by Blender ( Cycles ), asked by the page: `python -m sviz blender --port P`.

The page sends what it shows as plain arrays, so this knows nothing of views, files nor states: it may run on any machine.

    launch.py      finds Blender, and starts it on `serve.py`
    serve.py       in Blender: the requests
    stage.py       in Blender: the objects, the light, the camera
    geometry.py    numpy alone: the arrays received, what the cut leaves of them
"""
