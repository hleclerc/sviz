from __future__ import annotations

from .Cells import Cells
from .Cloud import Cloud
from .Edges import Edges
from .Faces import Faces
from .Image import Image
from .Picture import MAPS
from .Volume import Volume
from .Window import Window

SHOWN   = ( "spheres", "cut", "through" )
SOURCES = ( "cloud", "volume", "difference" )


class Scene( Window ):
    """Points, images, edges, faces, cells and volumes, in 2D or in 3D: what is put in it says which.

    items    items of other scenes of the view, seen here too
    camera   another scene, whose point of view is shared by this one, and the cut too unless `cut` is said; or where to start from: a dict with any of `toward` ( the
             direction one looks in ), `up`, `target`, `distance`, `parallel` ( True: no perspective )
    cut      3D: a corner taken away when the page opens, to see inside. True: from the middle; [ x, y, z ]: from there; False: none
    octant   the sides of the corner taken away, one sign per axis: "+++" is x, y and z above `cut`
    entire   the cut takes whole balls, faces and cells away, those whose middle is in the corner, instead of going through them
    occlusion   3D: the light comes from everywhere, so that hollows are dark: what is in front of what, in a packing or a foam, is then read at once
    show     the balls of a cloud that has a density, and the volumes: "spheres", on the faces of the "cut" ( in 2D, in the plane ), or summed along
             the lines of sight, "through"
    source   what is summed when there are both: "cloud", "volume" or their "difference"
    top      the value of the brightest colour of these sums; by default the largest one of the volume, or what 99 % of the
             picture seen first is below
    rims     the outline of each ball, over these sums
    opacity  what the opacities of the faces and of the cells are multiplied by when the page opens
    by_depth 3D: the points are coloured by how far they are, warm in front and cool behind, which is how a lone cloud is read
    map      the colours of the values the elements carry ( their `field` ), one of those of `Picture`; by default the page chooses
    between  ( a, b ), the values of the two ends of these colours when the page opens; by default those seen
    smooth   between two instants played one after the other, the points go from one place to the next ( when there are as many )
    background   a color of CSS
    axes     graduated axes: along the box of the scene in 3D, along the borders of the window in 2D. True, or their names
    height   in pixels; else what the page gives
    """
    kind = "scene"

    def __init__( self, view, title = "", *, items = (), camera = None, cut = None, octant = "+++", show = "spheres", source = None, top = None,
                  rims = False, opacity = 1.0, by_depth = False, entire = False, occlusion = False, map = None, between = None, smooth = False, axes = False, background = None, height = None, **of_window ):
        if show not in SHOWN or source not in ( None, *SOURCES ):
            raise ValueError( f"show: one of { SHOWN }; source: one of { SOURCES }" )
        if map is not None and map not in MAPS:
            raise ValueError( f"map: one of { MAPS } is expected, not { map!r}" )
        if len( octant ) != 3 or set( octant ) - set( "+-" ):
            raise ValueError( f'octant: three signs are expected, like "+-+", not { octant!r}' )
        if isinstance( camera, Scene ):
            camera = camera.id
        elif camera is not None:
            unknown = set( camera ) - { "toward", "up", "target", "distance", "parallel" }
            if unknown:
                raise ValueError( f"camera: { sorted( unknown ) } is not known" )
            camera = { k: [ float( c ) for c in v ] if hasattr( v, "__len__" ) else v if isinstance( v, bool ) else float( v ) for k, v in camera.items() }
        super().__init__( view, title, items = [ i.id for i in items ] or None, camera = camera,
            cut = cut if cut is None or isinstance( cut, bool ) else [ float( c ) for c in cut ], octant = None if octant == "+++" else octant, uncut = cut is False and isinstance( camera, int ),
            show = None if show == "spheres" else show, source = source, top = None if top is None else float( top ), smooth = smooth,
            rims = rims, opacity = None if opacity == 1 else float( opacity ), by_depth = by_depth, entire = entire, occlusion = occlusion, map = map, between = None if between is None else [ float( v ) for v in between ], axes = axes if isinstance( axes, bool ) else [ str( a ) for a in axes ], background = background, height = height, **of_window )

    def show( self, item ):
        """an item of another scene of the view, seen here too from now on"""
        self.view._say( show = item.id, **{ "in": self.id } )

    def cloud( self, name = "", **options ) -> Cloud:
        """points, discs or balls: see `Cloud`"""
        return Cloud( self, name, **options )

    def image( self, name = "", **options ) -> Image:
        return Image( self, name, **options )

    def edges( self, name = "", **options ) -> Edges:
        return Edges( self, name, **options )

    def faces( self, name = "", **options ) -> Faces:
        return Faces( self, name, **options )

    def cells( self, name = "", **options ) -> Cells:
        return Cells( self, name, **options )

    def volume( self, name = "", **options ) -> Volume:
        return Volume( self, name, **options )
