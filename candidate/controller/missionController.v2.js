/**
 * PROJECT ATLAS — Level 1 mission controller (grid-A* routing + verified grasp/release)
 *
 * Idea: nothing is hardcoded. Every run reads objects / destination / platforms / obstacles
 * from scanEnvironment(), builds a 3D grid of waypoints, and uses solveIK + checkCollision
 * (free, no sim time) to find a collision-free route with A*. Carry routes are planned AFTER
 * the grasp, so checkCollision includes the carried box.
 *
 * Set DEBUG = true once to print the real shape of env (useful if a field name differs).
 */
const DEBUG = false;
// ---- Level 2 efficiency knobs (each one is an A/B experiment; see OPTIMIZATION_NOTES.md) ----
const SPEED = 1.0;            // transit moves (limit is 1.0, never above)
const SLOW = 0.5;             // vertical descend/lift (was 0.25)
const RETREAT_AFTER_RELEASE = false;   // skip the final lift if validate still passes
const BOX_H = 0.08;
const MARGINS = [0.02, 0.01, 0.0];       // try generous clearance first, then relax
const HOVERS = [0.09, 0.15, 0.24];       // hover heights above grasp/place point
const MAX_GRASP_TRIES = 4;

const GX = steps(0.20, 0.65, 0.075);
const GY = steps(-0.60, 0.60, 0.10);
const GZ = steps(0.15, 0.75, 0.075);   // finer Z levels help gaps under overhead ducts

function steps(a, b, s) { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(+v.toFixed(4)); return o; }
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function normYaw(y) {                      // square box: yaw is equivalent modulo 90 deg
  const q = Math.PI / 2;
  let r = ((y % q) + q) % q;
  if (r > q / 2) r -= q;
  return r;
}

export async function runMission(tools, context = {}) {
  const env = tools.scanEnvironment().data;
  if (DEBUG) console.log(JSON.stringify(env, null, 1));

  const obj = (env.objects || []).find((o) => o.id === 'EM-01') || (env.objects || [])[0];
  if (!obj) throw new Error('no object in environment');
  const id = obj.id;

  // ---------- helpers bound to `tools` ----------
  const solve = (position, yaw, seed) => {
    const r = tools.solveIK({ position, yaw }, { seedJoints: seed });
    return r.ok ? r.data.joints : null;
  };

  const edgeCache = new Map();
  const free = (a, b, margin, key) => {
    if (key && edgeCache.has(key + '|' + margin)) return edgeCache.get(key + '|' + margin);
    const r = tools.checkCollision({ fromJoints: a, toJoints: b }, { safetyMargin: margin });
    const ok = r.ok && r.data && r.data.colliding === false;
    if (key) edgeCache.set(key + '|' + margin, ok);
    return ok;
  };

  function planPath(startJoints, startPos, goalPos, yaw, margin) {
    edgeCache.clear();
    const P = [];
    for (const x of GX) for (const y of GY) for (const z of GZ) P.push([x, y, z]);
    const S = P.length, G = P.length + 1;
    P.push(startPos, goalPos);
    const J = new Map([[S, startJoints]]);
    const NY = GY.length, NZ = GZ.length;

    const jointsFor = (n, seed) => {
      if (J.has(n)) return J.get(n);
      const j = solve(P[n], yaw, seed);
      J.set(n, j);
      return j;
    };
    const neighbors = (n) => {
      const out = [];
      if (n === S) {
        const near = [];
        for (let m = 0; m < S; m++) { const d = dist(P[n], P[m]); if (d <= 0.32) near.push([m, d]); }
        near.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
        near.slice(0, 14).forEach(([m]) => out.push(m));
      } else {
        const i = Math.floor(n / (NY * NZ)), j = Math.floor((n % (NY * NZ)) / NZ), k = n % NZ;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
          if (!di && !dj && !dk) continue;
          const a = i + di, b = j + dj, c = k + dk;
          if (a < 0 || b < 0 || c < 0 || a >= GX.length || b >= NY || c >= NZ) continue;
          out.push((a * NY + b) * NZ + c);
        }
      }
      if (dist(P[n], P[G]) <= 0.30) out.push(G);
      return out;
    };

    const g = new Map([[S, 0]]), prev = new Map(), closed = new Set();
    const open = [S];
    let iters = 0;
    while (open.length && iters++ < 900) {
      let bi = 0, bf = Infinity;
      for (let q = 0; q < open.length; q++) {
        const f = g.get(open[q]) + dist(P[open[q]], P[G]);
        if (f < bf - 1e-12 || (Math.abs(f - bf) < 1e-12 && open[q] < open[bi])) { bf = f; bi = q; }
      }
      const cur = open.splice(bi, 1)[0];
      if (cur === G) break;
      if (closed.has(cur)) continue;
      closed.add(cur);
      const cj = J.get(cur);
      for (const nb of neighbors(cur)) {
        if (closed.has(nb)) continue;
        const nj = jointsFor(nb, cj);
        if (!nj) continue;
        const ng = g.get(cur) + dist(P[cur], P[nb]);
        if (g.has(nb) && g.get(nb) <= ng) continue;
        if (!free(cj, nj, margin, cur + '-' + nb)) continue;
        g.set(nb, ng); prev.set(nb, cur);
        if (!open.includes(nb)) open.push(nb);
      }
    }
    if (!prev.has(G)) return null;

    let seq = [];
    for (let n = G; n !== undefined; n = prev.get(n)) seq.push(n);
    seq.reverse();                               // S ... G
    let path = seq.map((n) => J.get(n));
    // greedy shortcutting (fewer, longer moves)
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let jmp = i + 1;
      for (let t = path.length - 1; t > i + 1; t--) {
        if (free(path[i], path[t], margin, null)) { jmp = t; break; }
      }
      out.push(path[jmp]); i = jmp;
    }
    return out.slice(1);
  }

  function travel(goalPos, yaw) {
    for (const margin of MARGINS) {
      const st = tools.getRobotState().data;
      const route = planPath(st.joints, st.endEffectorPose.position, goalPos, yaw, margin);
      if (!route) continue;
      for (const j of route) {
        const r = tools.moveJoints(j, { speedScale: SPEED });
        if (!r.ok) throw new Error('moveJoints failed: ' + r.code + ' ' + (r.message || ''));
      }
      return true;
    }
    return false;
  }

  function travelWithHover(base, yaw) {
    for (const h of HOVERS) {
      if (travel([base[0], base[1], base[2] + h], yaw)) return h;
    }
    throw new Error('no collision-free route to ' + JSON.stringify(base));
  }

  const linear = (pos, yaw, sp = SLOW) => tools.moveToPose({ position: pos, yaw }, { mode: 'linear', speedScale: sp });

  function readPose(n = 5) {                      // averaging reduces zero-mean sensor noise, adds no bias
    let sx = 0, sy = 0, sz = 0, yaw = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const r = tools.getObjectPose(id);
      if (!r.ok) continue;
      sx += r.data.position[0]; sy += r.data.position[1]; sz += r.data.position[2];
      yaw = r.data.yaw ?? 0; k++;
    }
    if (!k) throw new Error('cannot read pose of ' + id);
    return { p: [sx / k, sy / k, sz / k], yaw };
  }

  // ---------- destination (read dynamically) ----------
  const d = env.destination || {};
  const dpos = d.position || d.center || (d.pose && d.pose.position);
  if (!dpos) throw new Error('destination has no position: ' + JSON.stringify(d));
  const startZ = obj.position[2];

  function platformTop(p) {
    if (isNum(p.top)) return p.top;
    if (isNum(p.topZ)) return p.topZ;
    if (isNum(p.surfaceZ)) return p.surfaceZ;
    const pos = p.position || p.center, size = p.size;
    if (pos && size) return pos[2] + size[2] / 2;
    return undefined;
  }
  function destSurfaceZ() {
    if (isNum(d.surfaceZ)) return d.surfaceZ;
    for (const p of env.platforms || []) {
      const pos = p.position || p.center, size = p.size;
      const same = (d.platformId && p.id === d.platformId) || (d.id && p.id === d.id);
      const inside = pos && size && Math.abs(pos[0] - dpos[0]) <= size[0] / 2 + 0.01 && Math.abs(pos[1] - dpos[1]) <= size[1] / 2 + 0.01;
      if (same || inside) { const t = platformTop(p); if (isNum(t)) return t; }
    }
    return startZ - BOX_H / 2;                    // fallback: same platform height as the pickup station
  }

  // ---------- PICK ----------
  let held = false, yaw = 0, tcpOffset = [0, 0, 0];
  for (let attempt = 1; attempt <= MAX_GRASP_TRIES && !held; attempt++) {
    const gs = (tools.inspectGripper().data || {}).state;
    if (gs !== 'open') tools.openGripper();
    const first = readPose();
    yaw = normYaw(first.yaw);
    const h = travelWithHover(first.p, yaw);
    const fine = readPose(7);                     // closer re-measure, still unheld
    yaw = normYaw(fine.yaw);
    let mv = linear([fine.p[0], fine.p[1], fine.p[2]], yaw);
    if (!mv.ok) { linear([fine.p[0], fine.p[1], fine.p[2] + h], yaw); continue; }

    const c = tools.closeGripper();
    const insp = tools.inspectGripper().data || {};
    if (!c.ok || insp.holdingObjectId !== id) {   // GRIPPER_SLIP_FAULT or miss: reset and retry cleanly
      tools.openGripper();
      linear([fine.p[0], fine.p[1], fine.p[2] + h], yaw);
      continue;
    }
    held = true;
    const lift = linear([fine.p[0], fine.p[1], fine.p[2] + 0.10], yaw);
    if (!lift.ok) throw new Error('lift failed: ' + lift.code);
  }
  if (!held) throw new Error('could not secure EM-01 after ' + MAX_GRASP_TRIES + ' tries');

  // held object pose is exact -> measure where it sits relative to the gripper tip
  const hp = tools.getObjectPose(id).data.position;
  const tcp = tools.getEndEffectorPose().data.position;
  tcpOffset = [hp[0] - tcp[0], hp[1] - tcp[1], hp[2] - tcp[2]];

  // ---------- PLACE ----------
  const surf = destSurfaceZ();
  const wantCenter = [dpos[0], dpos[1], surf + BOX_H / 2 + 0.006];     // box bottom ~6 mm above platform
  const tcpTarget = [wantCenter[0] - tcpOffset[0], wantCenter[1] - tcpOffset[1], wantCenter[2] - tcpOffset[2]];
  const hh = travelWithHover(tcpTarget, yaw);
  const down = linear(tcpTarget, yaw);
  if (!down.ok) throw new Error('descend to place failed: ' + down.code + ' ' + (down.message || ''));
  const rel = tools.openGripper();
  if (!rel.ok) throw new Error('release failed: ' + rel.code);
  if (RETREAT_AFTER_RELEASE) linear([tcpTarget[0], tcpTarget[1], tcpTarget[2] + hh], yaw);

  return {
    controller: 'grid-astar-v2-fast',
    scenarioId: env.scenarioId,
    seed: context.seed ?? env.seed,
    missionStatus: tools.getMissionStatus().data,
  };
}

export default runMission;