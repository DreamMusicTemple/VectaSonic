# Vektur Sonic line-art exporter for Blender
#
# Install: Edit > Preferences > Add-ons > Install..., choose this file, tick "Vektur Sonic line art export".
# Use:     select the mesh objects to export, then File > Export > Vektur Sonic line art (.json).
# In Vektur Sonic: open the shape library, choose Import, and pick the file.
#
# What it writes: for every frame in the chosen range, the edges of the selected meshes (with modifiers and
# animation applied), joined into polylines. "Camera view" flattens them as the scene camera sees them;
# "3D" keeps world coordinates so Vektur Sonic can rotate the object itself.
#
# NOTE: this add-on was written without access to Blender and has not been run. It uses only long-standing
# Blender Python calls (2.93 and later). If it reports an error, send the message from Blender's console.

bl_info = {
    "name": "Vektur Sonic line art export",
    "author": "Dream Music Temple",
    "version": (0, 1, 0),
    "blender": (2, 93, 0),
    "location": "File > Export > Vektur Sonic line art (.json)",
    "description": "Export mesh edges, frame by frame, as line art for the Vektur Sonic oscilloscope synth",
    "category": "Import-Export",
}

import json

import bpy
from bpy.props import BoolProperty, EnumProperty, IntProperty, StringProperty
from bpy_extras.io_utils import ExportHelper
from bpy_extras.object_utils import world_to_camera_view


def chains_from_edges(points, edges):
    """Join edges that share a vertex into as few polylines as possible."""
    neighbours = {}
    for a, b in edges:
        neighbours.setdefault(a, []).append(b)
        neighbours.setdefault(b, []).append(a)
    unused = set((min(a, b), max(a, b)) for a, b in edges if a != b)
    chains = []
    # start at vertices with an odd number of edges, so open paths are walked end to end
    starts = sorted(neighbours, key=lambda v: (len(neighbours[v]) % 2 == 0, v))
    for start in starts:
        while True:
            nxt = None
            for n in neighbours[start]:
                if (min(start, n), max(start, n)) in unused:
                    nxt = n
                    break
            if nxt is None:
                break
            chain = [start]
            cur = start
            while nxt is not None:
                unused.discard((min(cur, nxt), max(cur, nxt)))
                chain.append(nxt)
                cur = nxt
                nxt = None
                for n in neighbours[cur]:
                    if (min(cur, n), max(cur, n)) in unused:
                        nxt = n
                        break
            chains.append([points[i] for i in chain])
    return chains


def frame_polylines(context, objects, use_camera, sharp_only):
    scene = context.scene
    depsgraph = context.evaluated_depsgraph_get()
    polylines = []
    for obj in objects:
        if obj.type != 'MESH':
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        if mesh is None:
            continue
        try:
            matrix = evaluated.matrix_world
            points = []
            for vert in mesh.vertices:
                world = matrix @ vert.co
                if use_camera and scene.camera is not None:
                    ndc = world_to_camera_view(scene, scene.camera, world)
                    aspect = scene.render.resolution_y / max(1, scene.render.resolution_x)
                    points.append([round((ndc.x - 0.5) * 2, 4), round((ndc.y - 0.5) * 2 * aspect, 4), 0.0])
                else:
                    # Blender is Z-up; Vektur Sonic is Y-up
                    points.append([round(world.x, 4), round(world.z, 4), round(-world.y, 4)])
            edges = []
            for edge in mesh.edges:
                if sharp_only and not (edge.use_edge_sharp or edge.use_freestyle_mark or edge.use_seam):
                    continue
                edges.append((edge.vertices[0], edge.vertices[1]))
            polylines.extend(chains_from_edges(points, edges))
        finally:
            evaluated.to_mesh_clear()
    return polylines


class EXPORT_OT_vectasonic(bpy.types.Operator, ExportHelper):
    """Export the selected meshes as Vektur Sonic line art"""
    bl_idname = "export_scene.vectasonic"
    bl_label = "Export Vektur Sonic line art"
    filename_ext = ".json"
    filter_glob: StringProperty(default="*.json", options={'HIDDEN'})

    view: EnumProperty(
        name="View",
        items=(('CAMERA', "Camera view", "Flatten the lines as the scene camera sees them"),
               ('WORLD', "3D", "Keep 3D coordinates so Vektur Sonic can rotate the object")),
        default='WORLD')
    animation: BoolProperty(name="Animation", description="Export every frame in the range below", default=True)
    frame_start: IntProperty(name="Start frame", default=1)
    frame_end: IntProperty(name="End frame", default=48)
    frame_step: IntProperty(name="Every nth frame", default=1, min=1)
    sharp_only: BoolProperty(name="Marked edges only", description="Only edges marked sharp, seam or Freestyle", default=False)

    def invoke(self, context, event):
        self.frame_start = context.scene.frame_start
        self.frame_end = min(context.scene.frame_end, context.scene.frame_start + 599)
        return super().invoke(context, event)

    def execute(self, context):
        scene = context.scene
        objects = [o for o in context.selected_objects if o.type == 'MESH']
        if not objects:
            self.report({'ERROR'}, "Select at least one mesh object")
            return {'CANCELLED'}
        original = scene.frame_current
        numbers = list(range(self.frame_start, self.frame_end + 1, self.frame_step)) if self.animation else [original]
        numbers = numbers[:600]
        frames = []
        for number in numbers:
            scene.frame_set(number)
            frames.append(frame_polylines(context, objects, self.view == 'CAMERA', self.sharp_only))
        scene.frame_set(original)
        fps = scene.render.fps / max(1.0, scene.render.fps_base) / self.frame_step
        data = {"format": "vectasonic-anim", "version": 1, "fps": round(fps, 3), "frames": frames}
        with open(self.filepath, "w", encoding="utf-8") as handle:
            json.dump(data, handle, separators=(",", ":"))
        self.report({'INFO'}, "Wrote %d frame(s) for Vektur Sonic" % len(frames))
        return {'FINISHED'}


def menu_entry(self, context):
    self.layout.operator(EXPORT_OT_vectasonic.bl_idname, text="Vektur Sonic line art (.json)")


def register():
    bpy.utils.register_class(EXPORT_OT_vectasonic)
    bpy.types.TOPBAR_MT_file_export.append(menu_entry)


def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu_entry)
    bpy.utils.unregister_class(EXPORT_OT_vectasonic)


if __name__ == "__main__":
    register()
