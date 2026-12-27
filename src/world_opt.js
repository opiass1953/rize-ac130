import * as THREE from 'three';
import { getSharedRoofMaterials } from './textures.js?v=5';

const MEGA_PREFIXES = [
  'Rize_Buildings',
  'Rize_East_Buildings',
  'Rize_Trees',
  'Rize_East_Trees',
  'Rize_Roads',
  'Rize_East_OSM_Roads',
];

const SECTOR_GRID = 8;
const CULL_PAD_MUL = 1.22;
const CULL_PAD_ADD = 0.08;

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function isMegaMeshName(name) {
  if (!name) return false;
  for (let i = 0; i < MEGA_PREFIXES.length; i++) {
    const p = MEGA_PREFIXES[i];
    if (name === p || name.startsWith(p + '.') || name.startsWith(p + '_')) {
      return true;
    }
  }
  return false;
}

function isRoofExpMaterial(mat) {
  if (!mat || Array.isArray(mat)) return false;
  const mn = (mat.name || '').toLowerCase();
  return mn.includes('rize_building_roof_exp');
}

function isRoofLikeEntry(e) {
  if (e.isRoof) return true;
  const nm = (e.mesh?.name || '').toLowerCase();
  if (nm.includes('roof') || nm.includes('tile') || nm.includes('hd_') || nm.includes('pd_') || nm.includes('cayhanroof')) {
    return true;
  }
  const mats = Array.isArray(e.mesh?.material) ? e.mesh.material : [e.mesh?.material];
  for (let i = 0; i < mats.length; i++) {
    const mn = (mats[i]?.name || '').toLowerCase();
    if (mn.includes('roof') || mn.includes('tile')) return true;
  }
  return false;
}

/**
 * Builds a lightweight 4-slope Karadeniz hipped pitched roof BufferGeometry
 * centered at local (0, 0, 0) with base at y = 0 and ridge peak at y = peakH.
 * Group 0: sloped roof surfaces (terracotta or slate)
 * Group 1: timber eave fascia / underside soffit
 */
function buildHippedRoofGeometry(hw, hd, peakH) {
  const overhang = 0.010;
  const ow = hw + overhang;
  const od = hd + overhang;
  const fasciaH = 0.008;
  const uvScale = 3.2;

  const positions = [];
  const normals = [];
  const uvs = [];

  const e0 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const nVec = new THREE.Vector3();

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, u0, v0, u1, v1, u2, v2) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    e0.set(bx - ax, by - ay, bz - az);
    e1.set(cx - ax, cy - ay, cz - az);
    nVec.crossVectors(e0, e1);
    const len = nVec.length();
    if (len > 1e-8) nVec.divideScalar(len);
    else nVec.set(0, 1, 0);
    normals.push(nVec.x, nVec.y, nVec.z, nVec.x, nVec.y, nVec.z, nVec.x, nVec.y, nVec.z);
    uvs.push(u0, v0, u1, v1, u2, v2);
  };

  const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, uA, vA, uB, vB, uC, vC, uD, vD) => {
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, uA, vA, uB, vB, uC, vC);
    pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, uA, vA, uC, vC, uD, vD);
  };

  const rLongX = ow >= od;
  // Corners at eave base (y = 0)
  // FL: (-ow, 0, +od), FR: (+ow, 0, +od), BR: (+ow, 0, -od), BL: (-ow, 0, -od)
  const flx = -ow, flz = od;
  const frx = ow, frz = od;
  const brx = ow, brz = -od;
  const blx = -ow, blz = -od;

  if (rLongX) {
    const ridgeHalf = Math.max(0.004, ow - od * 0.65);
    const rlx = -ridgeHalf, rrx = ridgeHalf;
    // South slope (front trapezoid)
    pushQuad(
      flx, 0, flz,  frx, 0, frz,  rrx, peakH, 0,  rlx, peakH, 0,
      0, 0,  ow * 2 * uvScale, 0,  (ow + ridgeHalf) * uvScale, od * uvScale,  (ow - ridgeHalf) * uvScale, od * uvScale
    );
    // North slope (back trapezoid)
    pushQuad(
      brx, 0, brz,  blx, 0, blz,  rlx, peakH, 0,  rrx, peakH, 0,
      0, 0,  ow * 2 * uvScale, 0,  (ow + ridgeHalf) * uvScale, od * uvScale,  (ow - ridgeHalf) * uvScale, od * uvScale
    );
    // East hip triangle
    pushTri(
      frx, 0, frz,  brx, 0, brz,  rrx, peakH, 0,
      0, 0,  od * 2 * uvScale, 0,  od * uvScale, (ow - ridgeHalf) * uvScale
    );
    // West hip triangle
    pushTri(
      blx, 0, blz,  flx, 0, flz,  rlx, peakH, 0,
      0, 0,  od * 2 * uvScale, 0,  od * uvScale, (ow - ridgeHalf) * uvScale
    );
  } else {
    const ridgeHalf = Math.max(0.004, od - ow * 0.65);
    const rbz = -ridgeHalf, rfz = ridgeHalf;
    // East slope (trapezoid)
    pushQuad(
      frx, 0, frz,  brx, 0, brz,  0, peakH, rbz,  0, peakH, rfz,
      0, 0,  od * 2 * uvScale, 0,  (od + ridgeHalf) * uvScale, ow * uvScale,  (od - ridgeHalf) * uvScale, ow * uvScale
    );
    // West slope (trapezoid)
    pushQuad(
      blx, 0, blz,  flx, 0, flz,  0, peakH, rfz,  0, peakH, rbz,
      0, 0,  od * 2 * uvScale, 0,  (od + ridgeHalf) * uvScale, ow * uvScale,  (od - ridgeHalf) * uvScale, ow * uvScale
    );
    // South hip triangle
    pushTri(
      flx, 0, flz,  frx, 0, frz,  0, peakH, rfz,
      0, 0,  ow * 2 * uvScale, 0,  ow * uvScale, (od - ridgeHalf) * uvScale
    );
    // North hip triangle
    pushTri(
      brx, 0, brz,  blx, 0, blz,  0, peakH, rbz,
      0, 0,  ow * 2 * uvScale, 0,  ow * uvScale, (od - ridgeHalf) * uvScale
    );
  }

  const roofVertCount = positions.length / 3;

  // Group 1: dark timber eave fascia rim + underside soffit quad
  const yB = -fasciaH;
  // South fascia
  pushQuad(flx, yB, flz,  frx, yB, frz,  frx, 0, frz,  flx, 0, flz,  0, 0, 1, 0, 1, 1, 0, 1);
  // North fascia
  pushQuad(brx, yB, brz,  blx, yB, blz,  blx, 0, blz,  brx, 0, brz,  0, 0, 1, 0, 1, 1, 0, 1);
  // East fascia
  pushQuad(frx, yB, frz,  brx, yB, brz,  brx, 0, brz,  frx, 0, frz,  0, 0, 1, 0, 1, 1, 0, 1);
  // West fascia
  pushQuad(blx, yB, blz,  flx, yB, flz,  flx, 0, flz,  blx, 0, blz,  0, 0, 1, 0, 1, 1, 0, 1);
  // Underside soffit (normal pointing down)
  pushQuad(flx, yB, flz,  blx, yB, blz,  brx, yB, brz,  frx, yB, frz,  0, 0, 0, 1, 1, 1, 1, 0);

  const eaveVertCount = positions.length / 3 - roofVertCount;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.addGroup(0, roofVertCount, 0);
  geo.addGroup(roofVertCount, eaveVertCount, 1);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Splits a giant static BufferGeometry mesh into an 8x8 XZ spatial sector grid.
 * Preserves exact material, shadows, layers.mask (including Layer 1 ocean reflections),
 * and bounding boxes/spheres. For Rize_Buildings / Rize_Building_Roof_EXP flat horizontal
 * roof triangles (abs(ny) > 0.94), gently lifts a pitched centroid peak (+0.018..0.032)
 * with zero extra draw calls and zero shared-vertex seam tearing.
 */
function splitMegaMeshIntoSectors(mesh, gridN = SECTOR_GRID) {
  if (!mesh || !mesh.isMesh || Array.isArray(mesh.material)) return [];
  const geo = mesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) return [];

  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal || null;
  const uvAttr = geo.attributes.uv || null;
  const colorAttr = geo.attributes.color || null;
  const indexAttr = geo.index || null;

  const totalVerts = indexAttr ? indexAttr.count : posAttr.count;
  const triCount = Math.floor(totalVerts / 3);
  if (triCount < 24) return [];

  // Compute local & world bounds
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb || bb.isEmpty()) return [];

  const matW = mesh.matrixWorld;
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triNorm = new THREE.Vector3();

  // Compute world XZ bounds of triangle centroids
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const corners = [
    new THREE.Vector3(bb.min.x, bb.min.y, bb.min.z),
    new THREE.Vector3(bb.max.x, bb.min.y, bb.min.z),
    new THREE.Vector3(bb.min.x, bb.max.y, bb.min.z),
    new THREE.Vector3(bb.max.x, bb.max.y, bb.min.z),
    new THREE.Vector3(bb.min.x, bb.min.y, bb.max.z),
    new THREE.Vector3(bb.max.x, bb.min.y, bb.max.z),
    new THREE.Vector3(bb.min.x, bb.max.y, bb.max.z),
    new THREE.Vector3(bb.max.x, bb.max.y, bb.max.z),
  ];
  for (let i = 0; i < 8; i++) {
    corners[i].applyMatrix4(matW);
    if (corners[i].x < minX) minX = corners[i].x;
    if (corners[i].x > maxX) maxX = corners[i].x;
    if (corners[i].z < minZ) minZ = corners[i].z;
    if (corners[i].z > maxZ) maxZ = corners[i].z;
  }

  const spanX = Math.max(1e-4, maxX - minX);
  const spanZ = Math.max(1e-4, maxZ - minZ);
  const invSpanX = gridN / spanX;
  const invSpanZ = gridN / spanZ;

  // Create bucket arrays for 8x8 XZ sectors
  const numBuckets = gridN * gridN;
  const bPos = new Array(numBuckets);
  const bNorm = normAttr ? new Array(numBuckets) : null;
  const bUv = uvAttr ? new Array(numBuckets) : null;
  const bCol = colorAttr ? new Array(numBuckets) : null;

  for (let i = 0; i < numBuckets; i++) {
    bPos[i] = [];
    if (bNorm) bNorm[i] = [];
    if (bUv) bUv[i] = [];
    if (bCol) bCol[i] = [];
  }

  const isRoofPitchTarget = (mesh.name || '').startsWith('Rize_Buildings') && isRoofExpMaterial(mesh.material);
  const colItemSize = colorAttr ? colorAttr.itemSize : 0;

  // Local-space positions read directly; world-space used only for sector binning
  const la = new THREE.Vector3();
  const lb = new THREE.Vector3();
  const lc = new THREE.Vector3();
  const invMatW = isRoofPitchTarget ? new THREE.Matrix4().copy(matW).invert() : null;
  const upLocal = isRoofPitchTarget
    ? new THREE.Vector3(0, 1, 0).transformDirection(invMatW)
    : null;

  // Determine how much local offset corresponds to +worldY
  let worldToLocalY = 1.0;
  if (isRoofPitchTarget) {
    const p0 = new THREE.Vector3(0, 0, 0).applyMatrix4(invMatW);
    const p1 = new THREE.Vector3(0, 1, 0).applyMatrix4(invMatW);
    worldToLocalY = Math.max(0.01, p0.distanceTo(p1));
  }

  const pushVert = (bucket, idx, overridePos, overrideNorm) => {
    const p = bPos[bucket];
    if (overridePos) {
      p.push(overridePos.x, overridePos.y, overridePos.z);
    } else {
      p.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
    }
    if (bNorm) {
      const n = bNorm[bucket];
      if (overrideNorm) {
        n.push(overrideNorm.x, overrideNorm.y, overrideNorm.z);
      } else {
        n.push(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx));
      }
    }
    if (bUv) {
      bUv[bucket].push(uvAttr.getX(idx), uvAttr.getY(idx));
    }
    if (bCol) {
      const c = bCol[bucket];
      c.push(colorAttr.getX(idx), colorAttr.getY(idx), colorAttr.getZ(idx));
      if (colItemSize === 4) c.push(colorAttr.getW(idx));
    }
  };

  const pushCentroidVert = (bucket, i0, i1, i2, cPos, cNorm) => {
    bPos[bucket].push(cPos.x, cPos.y, cPos.z);
    if (bNorm) bNorm[bucket].push(cNorm.x, cNorm.y, cNorm.z);
    if (bUv) {
      const u = (uvAttr.getX(i0) + uvAttr.getX(i1) + uvAttr.getX(i2)) / 3;
      const v = (uvAttr.getY(i0) + uvAttr.getY(i1) + uvAttr.getY(i2)) / 3;
      bUv[bucket].push(u, v);
    }
    if (bCol) {
      const c = bCol[bucket];
      c.push(
        (colorAttr.getX(i0) + colorAttr.getX(i1) + colorAttr.getX(i2)) / 3,
        (colorAttr.getY(i0) + colorAttr.getY(i1) + colorAttr.getY(i2)) / 3,
        (colorAttr.getZ(i0) + colorAttr.getZ(i1) + colorAttr.getZ(i2)) / 3
      );
      if (colItemSize === 4) {
        c.push((colorAttr.getW(i0) + colorAttr.getW(i1) + colorAttr.getW(i2)) / 3);
      }
    }
  };

  const cLocal = new THREE.Vector3();
  const cNorm = new THREE.Vector3();
  const fn1 = new THREE.Vector3();
  const fn2 = new THREE.Vector3();
  const fn3 = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const k = t * 3;
    const i0 = indexAttr ? indexAttr.getX(k) : k;
    const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
    const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;

    la.fromBufferAttribute(posAttr, i0);
    lb.fromBufferAttribute(posAttr, i1);
    lc.fromBufferAttribute(posAttr, i2);

    va.copy(la).applyMatrix4(matW);
    vb.copy(lb).applyMatrix4(matW);
    vc.copy(lc).applyMatrix4(matW);

    const cx = (va.x + vb.x + vc.x) / 3;
    const cz = (va.z + vb.z + vc.z) / 3;
    const bx = Math.max(0, Math.min(gridN - 1, Math.floor((cx - minX) * invSpanX)));
    const bz = Math.max(0, Math.min(gridN - 1, Math.floor((cz - minZ) * invSpanZ)));
    const bucket = bz * gridN + bx;

    if (isRoofPitchTarget) {
      e1.subVectors(vb, va);
      e2.subVectors(vc, va);
      triNorm.crossVectors(e1, e2);
      const len = triNorm.length();
      if (len > 1e-8) {
        const ny = triNorm.y / len;
        if (Math.abs(ny) > 0.94) {
          // Lift watertight centroid apex (+0.018..0.032 in world Y)
          const hVal = hash2(cx, cz);
          const liftWorld = 0.018 + hVal * 0.014;
          const liftSign = ny >= 0 ? 1 : -1;
          cLocal.set(
            (la.x + lb.x + lc.x) / 3 + upLocal.x * liftWorld * worldToLocalY * liftSign,
            (la.y + lb.y + lc.y) / 3 + upLocal.y * liftWorld * worldToLocalY * liftSign,
            (la.z + lb.z + lc.z) / 3 + upLocal.z * liftWorld * worldToLocalY * liftSign
          );
          // Sub-triangle 1: (la, lb, cLocal)
          fn1.crossVectors(e1.subVectors(lb, la), e2.subVectors(cLocal, la)).normalize();
          pushVert(bucket, i0, la, fn1);
          pushVert(bucket, i1, lb, fn1);
          pushCentroidVert(bucket, i0, i1, i2, cLocal, fn1);
          // Sub-triangle 2: (lb, lc, cLocal)
          fn2.crossVectors(e1.subVectors(lc, lb), e2.subVectors(cLocal, lb)).normalize();
          pushVert(bucket, i1, lb, fn2);
          pushVert(bucket, i2, lc, fn2);
          pushCentroidVert(bucket, i0, i1, i2, cLocal, fn2);
          // Sub-triangle 3: (lc, la, cLocal)
          fn3.crossVectors(e1.subVectors(la, lc), e2.subVectors(cLocal, lc)).normalize();
          pushVert(bucket, i2, lc, fn3);
          pushVert(bucket, i0, la, fn3);
          pushCentroidVert(bucket, i0, i1, i2, cLocal, fn3);
          continue;
        }
      }
    }

    pushVert(bucket, i0, null, null);
    pushVert(bucket, i1, null, null);
    pushVert(bucket, i2, null, null);
  }

  // Build chunk meshes
  const group = new THREE.Group();
  group.name = `${mesh.name}_Sectors`;
  group.position.copy(mesh.position);
  group.quaternion.copy(mesh.quaternion);
  group.scale.copy(mesh.scale);
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  const chunks = [];
  const tmpSphere = new THREE.Sphere();

  for (let i = 0; i < numBuckets; i++) {
    const posArr = bPos[i];
    if (posArr.length === 0) continue;

    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    if (bNorm && bNorm[i].length === posArr.length) {
      cGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bNorm[i], 3));
    } else {
      cGeo.computeVertexNormals();
    }
    if (bUv && bUv[i].length === (posArr.length / 3) * 2) {
      cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv[i], 2));
    }
    if (bCol && colItemSize > 0 && bCol[i].length === (posArr.length / 3) * colItemSize) {
      cGeo.setAttribute('color', new THREE.Float32BufferAttribute(bCol[i], colItemSize));
    }
    cGeo.computeBoundingBox();
    cGeo.computeBoundingSphere();

    const chunk = new THREE.Mesh(cGeo, mesh.material);
    chunk.name = `${mesh.name}_sec_${i}`;
    chunk.castShadow = mesh.castShadow;
    chunk.receiveShadow = mesh.receiveShadow;
    chunk.layers.mask = mesh.layers.mask;
    chunk.frustumCulled = true;
    chunk.matrixAutoUpdate = false;
    chunk.updateMatrix();

    group.add(chunk);
    chunks.push(chunk);
  }

  if (chunks.length === 0) return [];

  mesh.parent.add(group);
  group.updateMatrixWorld(true);

  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    ch.updateMatrixWorld(true);
    tmpSphere.copy(ch.geometry.boundingSphere).applyMatrix4(ch.matrixWorld);
    ch.userData._cullSphere = new THREE.Sphere(
      tmpSphere.center.clone(),
      tmpSphere.radius * CULL_PAD_MUL + CULL_PAD_ADD
    );
  }

  mesh.visible = false;
  return chunks;
}

function computePaddedSphereFromEntries(entries, fallbackBox) {
  const box = new THREE.Box3();
  if (entries && entries.length > 0) {
    const eb = new THREE.Box3();
    for (let i = 0; i < entries.length; i++) {
      const m = entries[i]?.mesh;
      if (!m) continue;
      eb.setFromObject(m);
      if (!eb.isEmpty()) box.union(eb);
    }
  }
  if (box.isEmpty() && fallbackBox) {
    box.copy(fallbackBox);
  }
  if (box.isEmpty()) return null;
  const sphere = new THREE.Sphere();
  box.getBoundingSphere(sphere);
  sphere.radius = sphere.radius * CULL_PAD_MUL + CULL_PAD_ADD;
  return sphere;
}

export function createWorldOptimizer() {
  const sectorChunks = [];
  let buildingList = [];
  let treeList = [];
  let cachedArenaApi = null;

  // Reusable zero-allocation frustum math objects
  const frustum = new THREE.Frustum();
  const projScreenMatrix = new THREE.Matrix4();

  const stats = {
    visibleBuildings: 0,
    totalBuildings: 0,
    visibleSectors: 0,
    totalSectors: 0,
  };

  function buildRoofsAndSectors(mapRoot, arenaApi, maxAniso = 8) {
    if (!mapRoot || !arenaApi) return;
    cachedArenaApi = arenaApi;
    sectorChunks.length = 0;
    buildingList = [];
    treeList = [];

    mapRoot.updateMatrixWorld(true);

    const { terracottaMat, slateMat, woodEavesMat } = getSharedRoofMaterials(maxAniso);
    const buildingsMap = arenaApi.getBuildingsMap ? arenaApi.getBuildingsMap() : {};
    const treesMap = arenaApi.getTreesMap ? arenaApi.getTreesMap() : {};

    // 1. Add lightweight pitched Karadeniz roofs to flat/roofless buildings
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();
    const bValues = Object.values(buildingsMap);

    for (let i = 0; i < bValues.length; i++) {
      const b = bValues[i];
      if (!b || b.id === 'mosque' || b.id === 'clock') continue;
      if (!b.entries || b.entries.length === 0) continue;

      let hasRoofMesh = false;
      let maxRoofThickness = 0;
      let maxTopY = -Infinity;

      for (let j = 0; j < b.entries.length; j++) {
        const e = b.entries[j];
        if (!e || !e.mesh || e.isInterior) continue;
        tmpBox.setFromObject(e.mesh);
        if (tmpBox.isEmpty()) continue;
        if (tmpBox.max.y > maxTopY) maxTopY = tmpBox.max.y;

        if (isRoofLikeEntry(e)) {
          hasRoofMesh = true;
          tmpBox.getSize(tmpSize);
          if (tmpSize.y > maxRoofThickness) maxRoofThickness = tmpSize.y;
        }
      }

      if (!hasRoofMesh || maxRoofThickness < 0.022) {
        const hw = Math.max(0.05, b.hw || 0.08);
        const hd = Math.max(0.05, b.hd || 0.08);
        const peakH = Math.min(0.055, Math.min(hw, hd) * 0.42);
        const topY = Number.isFinite(maxTopY)
          ? maxTopY - 0.004
          : (b.floorY || 0.19) + (b.height || 0.20) - 0.004;

        const roofGeo = buildHippedRoofGeometry(hw, hd, peakH);
        const useSlate = hash2(b.cx, b.cz) > 0.76;
        const roofMesh = new THREE.Mesh(roofGeo, [useSlate ? slateMat : terracottaMat, woodEavesMat]);
        roofMesh.name = `OPT_Roof_${b.id}`;
        roofMesh.position.set(b.cx, topY, b.cz);
        roofMesh.rotation.y = b.yaw || 0;
        roofMesh.castShadow = false;
        roofMesh.receiveShadow = true;
        roofMesh.frustumCulled = true;
        roofMesh.matrixAutoUpdate = false;
        roofMesh.updateMatrix();
        roofMesh.updateMatrixWorld(true);

        if (arenaApi.root) {
          arenaApi.root.add(roofMesh);
        }
        if (arenaApi.registerExtraBuildingMesh) {
          arenaApi.registerExtraBuildingMesh(b.id, roofMesh, true);
        }
      }
    }

    // 2. Split the 6 giant static merged meshes into an 8x8 XZ spatial sector grid
    const megaTargets = [];
    mapRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      if (isMegaMeshName(obj.name) || (obj.parent && isMegaMeshName(obj.parent.name))) {
        megaTargets.push(obj);
      }
    });

    for (let i = 0; i < megaTargets.length; i++) {
      const target = megaTargets[i];
      if (!target.parent || target.name.includes('_sec_') || (target.parent.name || '').endsWith('_Sectors')) {
        continue;
      }
      try {
        const created = splitMegaMeshIntoSectors(target, SECTOR_GRID);
        for (let k = 0; k < created.length; k++) {
          sectorChunks.push(created[k]);
        }
      } catch (err) {
        // Fallback: keep original unsplit mesh visible if any attribute mismatch occurs
        target.visible = true;
      }
    }

    // 3. Pre-compute padded world cull spheres for destructible buildings
    const fbBox = new THREE.Box3();
    for (let i = 0; i < bValues.length; i++) {
      const b = bValues[i];
      if (!b || !b.entries || b.entries.length === 0) continue;
      fbBox.min.set(b.cx - (b.hw || 0.1), b.floorY || 0, b.cz - (b.hd || 0.1));
      fbBox.max.set(b.cx + (b.hw || 0.1), (b.floorY || 0) + (b.height || 0.25), b.cz + (b.hd || 0.1));
      b._cullSphere = computePaddedSphereFromEntries(b.entries, fbBox);
      b._inView = undefined;
      buildingList.push(b);
    }

    // 4. Pre-compute padded world cull spheres for destructible trees
    const tValues = Object.values(treesMap);
    for (let i = 0; i < tValues.length; i++) {
      const tr = tValues[i];
      if (!tr || !tr.entries || tr.entries.length === 0) continue;
      tr._cullSphere = computePaddedSphereFromEntries(tr.entries, null);
      tr._inView = undefined;
      treeList.push(tr);
    }

    stats.totalBuildings = buildingList.length;
    stats.visibleBuildings = buildingList.length;
    stats.totalSectors = sectorChunks.length;
    stats.visibleSectors = sectorChunks.length;
  }

  function updateVisibility(camera, phase, isGunner) {
    if (!camera) return;
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    // 1. Sector chunks
    let visSectors = 0;
    const nSectors = sectorChunks.length;
    for (let i = 0; i < nSectors; i++) {
      const ch = sectorChunks[i];
      const sp = ch.userData._cullSphere;
      const vis = sp ? frustum.intersectsSphere(sp) : true;
      ch.visible = vis;
      if (vis) visSectors++;
    }

    // 2. Destructible buildings (only touch entry.mesh.visible on state change or while collapsing)
    let visBldgs = 0;
    const nBldgs = buildingList.length;
    const camPos = camera.position;
    const showInteriorFn = cachedArenaApi && cachedArenaApi.shouldShowInterior;

    for (let i = 0; i < nBldgs; i++) {
      const b = buildingList[i];
      const sp = b._cullSphere;
      const inView = sp ? frustum.intersectsSphere(sp) : true;
      if (inView) visBldgs++;

      if (b._inView !== inView || b.collapsing) {
        b._inView = inView;
        const entries = b.entries;
        const nE = entries.length;
        if (!inView) {
          for (let j = 0; j < nE; j++) {
            entries[j].mesh.visible = false;
          }
        } else {
          for (let j = 0; j < nE; j++) {
            const e = entries[j];
            e.mesh.visible = e.intact && (!e.isInterior || !showInteriorFn || showInteriorFn(e, b, camPos));
          }
        }
      }
    }

    // 3. Destructible trees
    const nTrees = treeList.length;
    for (let i = 0; i < nTrees; i++) {
      const tr = treeList[i];
      const sp = tr._cullSphere;
      const inView = sp ? frustum.intersectsSphere(sp) : true;
      if (tr._inView !== inView || tr.falling) {
        tr._inView = inView;
        const entries = tr.entries;
        for (let j = 0; j < entries.length; j++) {
          entries[j].mesh.visible = inView;
        }
      }
    }

    stats.visibleBuildings = visBldgs;
    stats.totalBuildings = nBldgs;
    stats.visibleSectors = visSectors;
    stats.totalSectors = nSectors;
  }

  function getStats() {
    return stats;
  }

  return {
    buildRoofsAndSectors,
    updateVisibility,
    getStats,
  };
}
