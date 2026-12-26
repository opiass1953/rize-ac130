"""
Non-destructive Blender -> GLB export script for rize_map.blend.

Run inside Blender (Scripting tab or via Blender Lab MCP):
- Duplicates visible meshes into a temporary collection (never alters your open scene!)
- Bakes world-space Mapping/Image UVs and generates tileable window/rock PNGs for procedural shaders
- Exports Draco + WebP compressed GLB to assets/rize_map.glb
- Removes every temporary datablock afterwards
"""

import bpy
import os
import numpy as np

OUT_DIR = r"C:\Users\EMRE\Downloads\tarayicioyunu\assets"
os.makedirs(OUT_DIR, exist_ok=True)
OUT_GLB = os.path.join(OUT_DIR, "rize_map.glb")


def lin_to_srgb(arr):
    arr = np.clip(arr, 0.0, 1.0)
    return np.where(arr <= 0.0031308, arr * 12.92, 1.055 * np.power(arr, 1.0 / 2.4) - 0.055)


def make_image_from_rgba(name, rgba_float, is_data=False):
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    img.pixels.foreach_set(np.clip(rgba_float, 0.0, 1.0).ravel())
    img.pack()
    return img


def generate_brick_window_images(mat_name, c1, c2, mortar, brick_w, row_h, mortar_size, n_cols=4, n_rows=4, size=256, warm_noise=False):
    rng = np.random.default_rng(abs(hash(mat_name)) % (2**32))
    xs = np.linspace(0.0, n_cols, size, endpoint=False)
    ys = np.linspace(0.0, n_rows, size, endpoint=False)
    gx, gy = np.meshgrid(xs, ys)

    col_idx = np.floor(gx).astype(np.int32)
    row_idx = np.floor(gy).astype(np.int32)
    fx = gx - col_idx
    fy = gy - row_idx

    mx = min(0.42, (mortar_size / max(brick_w, 0.05)) * 0.5)
    my = min(0.42, (mortar_size / max(row_h, 0.05)) * 0.5)
    in_window = (fx > mx) & (fx < 1.0 - mx) & (fy > my) & (fy < 1.0 - my)
    win_v = np.clip((fy - my) / max(1e-4, 1.0 - 2.0 * my), 0.0, 1.0)

    rand_grid = rng.random((n_rows, n_cols))
    t = rand_grid[row_idx, col_idx]
    c1a = np.array(c1[:3], dtype=np.float32)
    c2a = np.array(c2[:3], dtype=np.float32)
    ma = np.array(mortar[:3], dtype=np.float32)

    win_rgb = c1a[None, None, :] * (1.0 - t[:, :, None]) + c2a[None, None, :] * t[:, :, None]
    win_rgb = win_rgb * (0.85 + 0.35 * win_v[:, :, None])

    lit_grid = rng.random((n_rows, n_cols)) > 0.90
    lit_mask = lit_grid[row_idx, col_idx] & in_window
    win_rgb[lit_mask] = win_rgb[lit_mask] * 1.15 + np.array([0.08, 0.06, 0.03], dtype=np.float32)

    wall_rgb = np.broadcast_to(ma[None, None, :], (size, size, 3)).copy()
    if warm_noise:
        nu = np.linspace(0, 2 * np.pi, size, endpoint=False)
        nx, ny = np.meshgrid(nu, nu)
        tint = 0.92 + 0.06 * np.sin(nx) * np.cos(ny) + 0.04 * np.sin(2 * nx + 1.1)
        wall_rgb = wall_rgb * tint[:, :, None]
    else:
        wall_rgb = wall_rgb + rng.normal(0.0, 0.012, (size, size, 1)).astype(np.float32)

    rgb_lin = np.where(in_window[:, :, None], win_rgb, wall_rgb)
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = lin_to_srgb(rgb_lin)

    rough = np.where(in_window, 0.18, 0.82).astype(np.float32)
    mr_rgba = np.ones((size, size, 4), dtype=np.float32)
    mr_rgba[:, :, 0] = 1.0
    mr_rgba[:, :, 1] = rough
    mr_rgba[:, :, 2] = 0.0

    alb_img = make_image_from_rgba(f"_TMP_ALB_{mat_name}", rgba, is_data=False)
    mr_img = make_image_from_rgba(f"_TMP_MR_{mat_name}", mr_rgba, is_data=True)
    return alb_img, mr_img, 1.0 / (n_cols * brick_w), 1.0 / (n_rows * row_h)


def generate_noise_image(name, c_low, c_high, size=128, diamond=False):
    rng = np.random.default_rng(abs(hash(name)) % (2**32))
    u = np.linspace(0, 1, size, endpoint=False)
    gx, gy = np.meshgrid(u, u)
    if diamond:
        f = np.abs(np.sin((gx + gy) * np.pi * 6.0)) * np.abs(np.sin((gx - gy) * np.pi * 6.0))
        t = np.clip(f * 1.4, 0.0, 1.0)
    else:
        t = (
            0.45
            + 0.22 * np.sin(gx * 2 * np.pi * 3.0 + 0.5) * np.cos(gy * 2 * np.pi * 3.0)
            + 0.15 * np.sin(gx * 2 * np.pi * 7.0 + gy * 2 * np.pi * 5.0)
            + rng.normal(0.0, 0.10, (size, size))
        )
        t = np.clip(t, 0.0, 1.0)
    cl = np.array(c_low[:3], dtype=np.float32)
    ch = np.array(c_high[:3], dtype=np.float32)
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = lin_to_srgb(cl[None, None, :] * (1.0 - t[:, :, None]) + ch[None, None, :] * t[:, :, None])
    return make_image_from_rgba(f"_TMP_TEX_{name}", rgba, is_data=False)


def generate_tinted_image(name, src_img, tint_lin, fac):
    w, h = src_img.size[0], src_img.size[1]
    buf = np.empty(w * h * 4, dtype=np.float32)
    src_img.pixels.foreach_get(buf)
    rgba = buf.reshape((h, w, 4)).copy()
    rgb = rgba[:, :, :3]
    tint = np.array(tint_lin[:3], dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb * (1.0 - fac) + (rgb * tint[None, None, :]) * fac, 0.0, 1.0)
    return make_image_from_rgba(f"_TMP_TINT_{name}", rgba, is_data=False)


def make_clean_bsdf_mat(orig_mat, base_img=None, mr_img=None, roughness=None, metallic=None, use_vcolor_attr=None):
    m = bpy.data.materials.new(name=orig_mat.name + "_EXP")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    orig_bsdf = next((n for n in orig_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if (orig_mat.use_nodes and orig_mat.node_tree) else None
    if orig_bsdf:
        bsdf.inputs['Metallic'].default_value = orig_bsdf.inputs['Metallic'].default_value if metallic is None else metallic
        bsdf.inputs['Roughness'].default_value = orig_bsdf.inputs['Roughness'].default_value if roughness is None else roughness
        bsdf.inputs['Base Color'].default_value = orig_bsdf.inputs['Base Color'].default_value

    if base_img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = base_img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    elif use_vcolor_attr is not None:
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = use_vcolor_attr
        nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])

    if mr_img is not None:
        mtex = nt.nodes.new('ShaderNodeTexImage')
        mtex.image = mr_img
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(mtex.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    return m


def export_rize_map():
    temp_objs, temp_meshes, temp_mats, temp_imgs, temp_cols = [], [], [], [], []
    try:
        mat_map, uv_rules = {}, {}
        for mat in list(bpy.data.materials):
            if mat.name.startswith('_TMP_') or not mat.use_nodes or not mat.node_tree:
                continue
            mn = mat.name
            nodes = mat.node_tree.nodes

            if mn == 'Rize_Real_Satellite':
                nm = make_clean_bsdf_mat(mat, base_img=bpy.data.images.get('Rize_Satellite_Map'), roughness=0.88, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('planar', 0.01355, 0.01355, 0.5, 0.5)
            elif mn == 'Rize_East_Sat_Mat':
                nm = make_clean_bsdf_mat(mat, base_img=bpy.data.images.get('Rize_East_Satellite_HD') or bpy.data.images.get('Rize_East_Satellite'), roughness=0.88, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
            elif mn == 'Rize_Building_Roof':
                nm = make_clean_bsdf_mat(mat, use_vcolor_attr='RoofColor', roughness=0.76, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
            elif mn in ('Rize_Building_Wall', 'DTD_CreamWall', 'DTD_OchreWall', 'DTD_PeachWall', 'DTD_ShopBase', 'DTD_TealGlass', 'DTD_TokiWall', 'V2_TokiFacade'):
                brick = next((n for n in nodes if n.type == 'TEX_BRICK'), None)
                if brick:
                    scale = brick.inputs['Scale'].default_value
                    alb, mr, tus, tvs = generate_brick_window_images(
                        mn,
                        list(brick.inputs['Color1'].default_value),
                        list(brick.inputs['Color2'].default_value),
                        list(brick.inputs['Mortar'].default_value),
                        brick.inputs['Brick Width'].default_value,
                        brick.inputs['Row Height'].default_value,
                        brick.inputs['Mortar Size'].default_value,
                        warm_noise=(mn == 'Rize_Building_Wall'),
                    )
                    temp_imgs.extend([alb, mr])
                    nm = make_clean_bsdf_mat(mat, base_img=alb, mr_img=mr, metallic=0.0)
                    temp_mats.append(nm); mat_map[mn] = nm
                    uv_rules[nm.name] = ('box', scale * tus, scale * tvs, scale * tvs)
            elif mn in ('Castle_ByzantineStone', 'DTD_PlazaPaving', 'DTD_RoofDark', 'DTD_RoofTile', 'DTD_Stone', 'Hero_OttomanStone', 'Karadeniz_TileRoof', 'Rize_Road_Asphalt', 'RZV_RunwayAsphalt'):
                tex = next((n for n in nodes if n.type == 'TEX_IMAGE' and n.image), None)
                mapping = next((n for n in nodes if n.type == 'MAPPING'), None)
                if tex and tex.image:
                    img = tex.image
                    if mn == 'DTD_RoofDark':
                        img = generate_tinted_image(mn, img, [0.48, 0.34, 0.30], 0.55)
                        temp_imgs.append(img)
                    nm = make_clean_bsdf_mat(mat, base_img=img)
                    temp_mats.append(nm); mat_map[mn] = nm
                    if mapping:
                        sc = mapping.inputs['Scale'].default_value
                        uv_rules[nm.name] = ('box', sc[0], sc[1], sc[2])
            elif mn == 'Rize_Breakwater_Rock':
                img = generate_noise_image(mn, [0.28, 0.28, 0.27], [0.46, 0.44, 0.41])
                temp_imgs.append(img)
                nm = make_clean_bsdf_mat(mat, base_img=img, roughness=0.92, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('box', 1.5, 1.5, 1.5)
            elif mn == 'Rize_Seawall_Cap':
                img = generate_noise_image(mn, [0.58, 0.57, 0.53], [0.72, 0.70, 0.66])
                temp_imgs.append(img)
                nm = make_clean_bsdf_mat(mat, base_img=img, roughness=0.84, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('box', 1.5, 1.5, 1.5)
            elif mn == 'RZV_ArmorRock':
                img = generate_noise_image(mn, [0.38, 0.39, 0.39], [0.72, 0.72, 0.70])
                temp_imgs.append(img)
                nm = make_clean_bsdf_mat(mat, base_img=img, roughness=0.90, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('box', 1.5, 1.5, 1.5)
            elif mn == 'RZV_GravelDeck':
                img = generate_noise_image(mn, [0.16, 0.165, 0.155], [0.34, 0.33, 0.30])
                temp_imgs.append(img)
                nm = make_clean_bsdf_mat(mat, base_img=img, roughness=0.92, metallic=0.0)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('box', 1.8, 1.8, 1.8)
            elif mn == 'V3_DiamondFascia':
                img = generate_noise_image(mn, [0.36, 0.24, 0.12], [0.74, 0.56, 0.34], diamond=True)
                temp_imgs.append(img)
                nm = make_clean_bsdf_mat(mat, base_img=img, roughness=0.42, metallic=0.35)
                temp_mats.append(nm); mat_map[mn] = nm
                uv_rules[nm.name] = ('box', 4.0, 4.0, 4.0)

        exp_col = bpy.data.collections.new('_TMP_GLTF_EXPORT')
        bpy.context.scene.collection.children.link(exp_col)
        temp_cols.append(exp_col)
        group_empties = {}

        for orig in list(bpy.data.objects):
            if orig.type != 'MESH' or orig.hide_viewport or orig.name.startswith('_TMP_'):
                continue
            col_name = orig.users_collection[0].name if orig.users_collection else 'Scene'
            if col_name not in group_empties:
                emp = bpy.data.objects.new(f"COL_{col_name}", None)
                exp_col.objects.link(emp)
                temp_objs.append(emp)
                group_empties[col_name] = emp

            dup_mesh = orig.data.copy()
            temp_meshes.append(dup_mesh)
            needs_uv = False
            for i, slot in enumerate(dup_mesh.materials):
                if slot and slot.name in mat_map:
                    dup_mesh.materials[i] = mat_map[slot.name]
                    if mat_map[slot.name].name in uv_rules:
                        needs_uv = True

            if needs_uv:
                if not dup_mesh.uv_layers:
                    dup_mesh.uv_layers.new(name='UVMap')
                uv_layer = dup_mesh.uv_layers.active.data
                mw = orig.matrix_world
                mw3 = mw.to_3x3()
                verts = dup_mesh.vertices
                for poly in dup_mesh.polygons:
                    slot_mat = dup_mesh.materials[poly.material_index] if poly.material_index < len(dup_mesh.materials) else None
                    if not slot_mat or slot_mat.name not in uv_rules:
                        continue
                    rule = uv_rules[slot_mat.name]
                    if rule[0] == 'planar':
                        _, sx, sy, lx, ly = rule
                        for li in poly.loop_indices:
                            wco = mw @ verts[dup_mesh.loops[li].vertex_index].co
                            uv_layer[li].uv = (wco.x * sx + lx, wco.y * sy + ly)
                    else:
                        _, sx, sy, sz = rule
                        wn = mw3 @ poly.normal
                        ax, ay, az = abs(wn.x), abs(wn.y), abs(wn.z)
                        for li in poly.loop_indices:
                            wco = mw @ verts[dup_mesh.loops[li].vertex_index].co
                            if az >= ax and az >= ay:
                                uv_layer[li].uv = (wco.x * sx, wco.y * sy)
                            elif ax >= ay:
                                uv_layer[li].uv = (wco.y * sx, wco.z * sz)
                            else:
                                uv_layer[li].uv = (wco.x * sx, wco.z * sz)

            dup_obj = bpy.data.objects.new(orig.name, dup_mesh)
            dup_obj.matrix_world = orig.matrix_world.copy()
            exp_col.objects.link(dup_obj)
            dup_obj.parent = group_empties[col_name]
            dup_obj.matrix_parent_inverse = group_empties[col_name].matrix_world.inverted()
            temp_objs.append(dup_obj)

        bpy.ops.object.select_all(action='DESELECT')
        for o in temp_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = temp_objs[0]

        bpy.ops.export_scene.gltf(
            filepath=OUT_GLB,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
            export_materials='EXPORT',
            export_vertex_color='MATERIAL',
            export_image_format='WEBP',
            export_image_quality=85,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
        )
        print(f"Exported {OUT_GLB} ({os.path.getsize(OUT_GLB) / 1048576:.2f} MB)")
    finally:
        for o in temp_objs:
            bpy.data.objects.remove(o, do_unlink=True)
        for m in temp_meshes:
            bpy.data.meshes.remove(m, do_unlink=True)
        for mat in temp_mats:
            bpy.data.materials.remove(mat, do_unlink=True)
        for img in temp_imgs:
            bpy.data.images.remove(img, do_unlink=True)
        for c in temp_cols:
            bpy.data.collections.remove(c)
        bpy.ops.object.select_all(action='DESELECT')


if __name__ == '__main__':
    export_rize_map()
