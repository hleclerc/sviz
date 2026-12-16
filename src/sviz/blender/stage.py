"""The objects of a scene in Blender, its light and its camera. Runs in Blender."""
from __future__ import annotations

import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

from geometry import balls_left, linear, sections, triangles_left

DEVICES = ( "OPTIX", "CUDA", "HIP", "METAL", "ONEAPI" )


class Stage:
    def __init__( self, scene: dict ):
        """`scene`: { faces: [ { corners [ 3 n, 3 ], colours [ n, 4 ] } ], balls: [ { centres [ n, 3 ], radii [ n ], colours [ n, 4 ] } ],
        edges: [ { from [ n, 3 ], to [ n, 3 ], colours [ n, 4 ], width } ], cut: { at, side } or None, background [ 3 ], radius: of all of it }"""
        bpy.ops.wm.read_factory_settings( use_empty = True )
        self.cut, self.radius, self.tubes = scene.get( "cut" ), float( scene[ "radius" ] ), []
        for f in scene[ "faces" ]:
            self._faces( f[ "corners" ].reshape( -1, 3, 3 ), f[ "colours" ] )
        for b in scene[ "balls" ]:
            self._balls( b[ "centres" ], b[ "radii" ], b[ "colours" ] )
        for e in scene[ "edges" ]:
            self._edges( e[ "from" ], e[ "to" ], e[ "colours" ], float( e[ "width" ] ) )
        self._world( scene[ "background" ] )
        self.sun    = self._put( "sun", bpy.data.lights.new( "sun", "SUN" ) )
        self.camera = self._put( "camera", bpy.data.cameras.new( "camera" ) )
        self.sun.data.energy, self.sun.data.angle = 2.6, .12
        bpy.context.scene.camera = self.camera

    # ── the objects
    def _put( self, name, data ):
        thing = bpy.data.objects.new( name, data )
        bpy.context.scene.collection.objects.link( thing )
        return thing

    def _mesh( self, name, points, start = None, colours = None, on = "FACE", cut = True ):
        """polygons whose corners follow one another in `points`, from each `start`; with no `start`, points alone"""
        mesh = bpy.data.meshes.new( name )
        mesh.vertices.add( len( points ) )
        mesh.vertices.foreach_set( "co", np.asarray( points, "f4" ).reshape( -1 ) )
        if start is not None:
            mesh.loops.add( len( points ) )
            mesh.loops.foreach_set( "vertex_index", np.arange( len( points ), dtype = "i4" ) )
            mesh.polygons.add( len( start ) )
            mesh.polygons.foreach_set( "loop_start", np.asarray( start, "i4" ) )
        mesh.update( calc_edges = start is not None )
        mesh.color_attributes.new( "colour", "FLOAT_COLOR", on ).data.foreach_set( "color", linear( colours ).astype( "f4" ).reshape( -1 ) )
        mesh.materials.append( self._material( name, cut ) )
        return self._put( name, mesh )

    def _faces( self, corners, colours ):
        left = triangles_left( corners, self.cut )
        if left.any():
            self._mesh( "faces", corners[ left ].reshape( -1, 3 ), 3 * np.arange( left.sum() ), colours[ left ] )

    def _balls( self, centres, radii, colours ):
        left = balls_left( centres, radii, self.cut )
        c, r, own = centres[ left ], radii[ left ], colours[ left ]
        if not len( c ):
            return
        points = self._mesh( "balls", c, None, own, "POINT" )
        points.data.attributes.new( "size", "FLOAT", "POINT" ).data.foreach_set( "value", r.astype( "f4" ) )
        self._nodes( points, self._as_balls )
        if self.cut:
            discs, of = sections( c, r, self.cut )
            if len( of ):
                self._mesh( "sections", discs.reshape( -1, 3 ), discs.shape[ 1 ] * np.arange( len( of ) ), own[ of ], cut = False )

    def _edges( self, a, b, colours, width ):
        ends = np.stack( [ a, b ], axis = 1 ).reshape( -1, 3 )
        lines = self._mesh( "edges", ends, None, np.repeat( colours, 2, axis = 0 ), "POINT" )
        lines.data.edges.add( len( a ) )
        lines.data.edges.foreach_set( "vertices", np.arange( 2 * len( a ), dtype = "i4" ) )
        self._nodes( lines, lambda g, into, out: self._as_tubes( g, into, out, width / 2 ) )

    def _nodes( self, thing, made ):
        g = bpy.data.node_groups.new( thing.name, "GeometryNodeTree" )
        for way in ( "INPUT", "OUTPUT" ):
            g.interface.new_socket( "Geometry", in_out = way, socket_type = "NodeSocketGeometry" )
        into, out, dressed = g.nodes.new( "NodeGroupInput" ), g.nodes.new( "NodeGroupOutput" ), g.nodes.new( "GeometryNodeSetMaterial" )
        dressed.inputs[ "Material" ].default_value = thing.data.materials[ 0 ]
        made( g, into.outputs[ 0 ], dressed.inputs[ "Geometry" ] )
        g.links.new( dressed.outputs[ "Geometry" ], out.inputs[ 0 ] )
        thing.modifiers.new( "shape", "NODES" ).node_group = g

    @staticmethod
    def _as_balls( g, into, out ):
        """points with a size, which Cycles draws as exact spheres"""
        points, size = g.nodes.new( "GeometryNodeMeshToPoints" ), g.nodes.new( "GeometryNodeInputNamedAttribute" )
        size.data_type = "FLOAT"
        size.inputs[ "Name" ].default_value = "size"
        g.links.new( into, points.inputs[ "Mesh" ] )
        g.links.new( size.outputs[ "Attribute" ], points.inputs[ "Radius" ] )
        g.links.new( points.outputs[ "Points" ], out )

    def _as_tubes( self, g, into, out, radius ):
        curve, tube, ring = ( g.nodes.new( f"GeometryNode{ n }" ) for n in ( "MeshToCurve", "CurveToMesh", "CurvePrimitiveCircle" ) )
        ring.inputs[ "Resolution" ].default_value = 8
        ring.inputs[ "Radius" ].default_value = radius
        g.links.new( into, curve.inputs[ "Mesh" ] )
        g.links.new( curve.outputs[ "Curve" ], tube.inputs[ "Curve" ] )
        g.links.new( ring.outputs[ "Curve" ], tube.inputs[ "Profile Curve" ] )
        g.links.new( tube.outputs[ "Mesh" ], out )

    def _material( self, name, cut ):
        """the colour of each element; nothing where the cut took it away"""
        m = bpy.data.materials.new( name )
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        surface, colour, opacity = nodes[ "Principled BSDF" ], nodes.new( "ShaderNodeAttribute" ), None
        colour.attribute_name = "colour"
        surface.inputs[ "Roughness" ].default_value = .55
        links.new( colour.outputs[ "Color" ], surface.inputs[ "Base Color" ] )
        opacity = colour.outputs[ "Alpha" ]
        if cut and self.cut:
            def math( operation, a, b ):
                n = nodes.new( "ShaderNodeMath" )
                n.operation = operation
                for socket, v in zip( n.inputs, ( a, b ) ):
                    if isinstance( v, float ):
                        socket.default_value = v
                    else:
                        links.new( v, socket )
                return n.outputs[ 0 ]
            where, axes = nodes.new( "ShaderNodeNewGeometry" ), nodes.new( "ShaderNodeSeparateXYZ" )
            links.new( where.outputs[ "Position" ], axes.inputs[ 0 ] )
            away = None
            for k in range( 3 ):
                beyond = math( "GREATER_THAN" if self.cut[ "side" ][ k ] > 0 else "LESS_THAN", axes.outputs[ k ], float( self.cut[ "at" ][ k ] ) )
                away = beyond if away is None else math( "MULTIPLY", away, beyond )
            opacity = math( "MULTIPLY", opacity, math( "SUBTRACT", 1., away ) )
        links.new( opacity, surface.inputs[ "Alpha" ] )
        return m

    # ── the light
    def _world( self, background ):
        """a dim neutral light from everywhere, so that the hollows are dark; the camera sees the background of the page in its place"""
        world = bpy.context.scene.world = bpy.data.worlds.new( "world" )
        world.use_nodes = True
        nodes, links = world.node_tree.nodes, world.node_tree.links
        nodes.clear()
        light, seen, which, ray, out = ( nodes.new( f"ShaderNode{ n }" ) for n in ( "Background", "Background", "MixShader", "LightPath", "OutputWorld" ) )
        light.inputs[ "Color" ].default_value, light.inputs[ "Strength" ].default_value = ( 1, 1, 1, 1 ), .22
        seen.inputs[ "Color" ].default_value, seen.inputs[ "Strength" ].default_value = ( *linear( background )[ :3 ], 1 ), 1
        for a, b in ( ( ray.outputs[ "Is Camera Ray" ], which.inputs[ 0 ] ), ( light.outputs[ 0 ], which.inputs[ 1 ] ), ( seen.outputs[ 0 ], which.inputs[ 2 ] ), ( which.outputs[ 0 ], out.inputs[ "Surface" ] ) ):
            links.new( a, b )

    # ── a picture
    def picture( self, camera: dict, width: int, height: int, samples: int ) -> bytes:
        """PNG. `camera`: { eye, right, up, front, parallel, half: half the height seen at the target, opening: the vertical angle }"""
        right, up, front = ( np.asarray( camera[ k ], "f8" ) for k in ( "right", "up", "front" ) )
        self.camera.matrix_world = _placed( right, up, -front, camera[ "eye" ] )
        c = self.camera.data
        c.type, c.sensor_fit = ( "ORTHO" if camera[ "parallel" ] else "PERSP" ), "VERTICAL"
        c.ortho_scale, c.angle_y = 2 * float( camera[ "half" ] ), float( camera[ "opening" ] )
        c.clip_start, c.clip_end = 1e-4 * self.radius, 1e3 * self.radius
        back = _unit( -.4 * right + .8 * up - .55 * front )                # the sun, from the upper left, behind who looks
        side = _unit( np.cross( up, back ) )
        self.sun.matrix_world = _placed( side, np.cross( back, side ), back, ( 0, 0, 0 ) )

        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = _device()
        scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.transparent_max_bounces = int( samples ), True, 64
        scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = int( width ), int( height ), 100
        scene.view_settings.view_transform = "Standard"                      # ( the colours of the page, as they are )
        scene.render.image_settings.file_format = "PNG"
        with tempfile.TemporaryDirectory() as d:
            scene.render.filepath = str( Path( d ) / "picture.png" )
            bpy.ops.render.render( write_still = True )
            return Path( scene.render.filepath ).read_bytes()


def _unit( v ):
    return v / np.linalg.norm( v )


def _placed( x, y, z, at ):
    m = np.eye( 4 )
    m[ :3, 0 ], m[ :3, 1 ], m[ :3, 2 ], m[ :3, 3 ] = x, y, z, at
    return Matrix( m.tolist() )


def _device():
    """"GPU" when Cycles can use one here"""
    cycles = bpy.context.preferences.addons[ "cycles" ].preferences
    for kind in DEVICES:
        try:
            cycles.compute_device_type = kind
        except TypeError:                                                    # ( not in this Blender )
            continue
        cycles.refresh_devices()
        if any( d.type == kind for d in cycles.devices ):
            for d in cycles.devices:
                d.use = d.type == kind
            return "GPU"
    return "CPU"
