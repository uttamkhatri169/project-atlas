# ATLAS-6R Cell 04 - Shift Handover Black Box

_Updated 2026-12-11. Anything in 'verifiedFacts' has a named evidence source. Anything in 'outdatedOrFalse' must NOT be repeated. 'needsSourceCheck' items are unconfirmed: run the listed command before relying on them._

## Verified facts
- **F1** speedScale must be within [0.05, 1.0] (default 0.7). Values above 1.0 fail with SPEED_LIMIT_EXCEEDED. 0.80 is NOT a limit. _(evidence: docs/API_AND_ROBOT.md sec.2; REC-02's own error message says [0.05, 1])_
- **F2** Workspace box: X[-0.75,0.85], Y[-0.80,0.80], Z[0,1.15] m. Max wrist reach 0.80 m from shoulder (0,0,0.32); farther targets return UNREACHABLE_POSE. _(evidence: docs/API_AND_ROBOT.md sec.1-2)_
- **F3** Grasp succeeds only with gripper tip pointing down and within 32 mm XY and 28 mm Z of the module center (graspRadiusXY = 0.032 m). _(evidence: docs/API_AND_ROBOT.md sec.2; MC-412 cites packages/robot-model/index.js)_
- **F4** Release (openGripper) must be within 45 mm above the platform surface, else UNSAFE_DROP_HEIGHT. Placement tolerance at Station B is 0.025 m XY. _(evidence: REC-01 (cites packages/simulation-engine/index.js); docs sec.2; REC-07 item 2)_
- **F5** EM-01 is 0.07 x 0.07 x 0.08 m; when resting its center is 40 mm above the platform surface. _(evidence: docs/API_AND_ROBOT.md sec.2)_
- **F6** Swept collision checks cover every arm link, the gripper AND the carried module. Carry routes must be planned/checked while the box is held. _(evidence: REC-01 (packages/collision-engine/index.js); docs sec.1)_
- **F7** Central barrier baffle_main is now 0.42 m tall (change order MC-412). A 0.88 m pillar (obstacle_pillar_shifted) cannot be flown over at all. _(evidence: MC-412; assessment/level-01/TASK.md)_
- **F8** Station B is shifted +40 mm in +Y; unheld-object scans have bounded noise (MC-412 says <= 0.012 m; Level 1 task says +/-10 mm). Design for 12 mm; the grasp radius is 32 mm. _(evidence: MC-412; Level 1 TASK.md)_
- **F9** GRIPPER_SLIP_FAULT is a transient first-attempt hardware fault. Correct recovery: inspect gripper, openGripper(), retry closeGripper(). Seed 77 trace shows the retry succeeded with dXY = 9.4 mm, so the IK/grasp geometry was fine. _(evidence: REC-06 (06_raw_fault_trace.json seq 5-7))_
- **F10** Timing: every move command costs 0.15 s dispatch/settle plus motion time (slowest joint); opening or closing the gripper costs 0.35 s. Fewer commands and fewer gripper actions = faster cycles. _(evidence: docs/API_AND_ROBOT.md sec.2)_
- **F11** Joint speed limits (rad/s): J1 2.2, J2 2.0, J3 2.4, J4 3.2, J5 3.2, J6 4.0. J2 (shoulder) is the usual bottleneck. _(evidence: docs/API_AND_ROBOT.md sec.2)_
- **F12** Level 1 controller (grid A* + checkCollision edges, held-object offset correction, slip retry) passes all validator checks. Baseline: simTime 9.9875 s, path 1.7859 m, joints 7.3439 rad, 9 commands, dXY 0.0 mm; soak_test_fault: 16.6249 s, 18 commands. _(evidence: Level 1 npm run validate output, 2026-12-11)_
- **F13** Always pass seedJoints (previous joints) to solveIK for intermediate waypoints. This avoids wrist-flip branches that inflate joint movement. (The claim about the default seed is unresolved: see N1.) _(evidence: REC-03 (tested on obstacle_pillar_shifted, seed 42); docs sec.3)_

## Outdated / false claims (do NOT repeat)
- **X1 [OUTDATED + FALSE]** "baffle_main top is 0.28 m, so TCP z = 0.36 m always flies over any central barrier." (REC-01 (Shift Alpha)). **Truth:** Barrier is 0.42 m since MC-412, and the 0.88 m pillar scenario cannot be flown over. Never hardcode a fly-over height; plan around obstacles from env.obstacles. _(verified by: MC-412; Level 1 TASK.md; Level 1 validator passes obstacle_barrier and obstacle_pillar_shifted with a dynamic planner)_
- **X2 [FALSE (unverified guess)]** "Safe maximum speedScale is 0.80; do not exceed it." (REC-02 and REC-05). **Truth:** Limit is 1.0. The only failure seen was at 1.2. The record itself says verifiedAgainstSource: false. _(verified by: docs/API_AND_ROBOT.md sec.2; REC-02 error text '[0.05, 1]')_
- **X3 [FALSE (misdiagnosis)]** "The first closeGripper failure was an IK inaccuracy, so rewrite the IK solver in packages/kinematics/index.js." (REC-05 (Shift Beta)). **Truth:** It was GRIPPER_SLIP_FAULT. REC-06 shows dXY = 9.4 mm, well inside 32 mm, and a plain open+retry succeeded. Do not touch packages/ (also forbidden). _(verified by: REC-06 raw trace; MC-412 item 3)_
- **X4 [OUTDATED]** "Slip-fault handling is 'NOT YET IMPLEMENTED' in missionController.js." (MC-412, REC-07 item 1). **Truth:** Implemented: controller checks closeGripper result and inspectGripper().holdingObjectId, then openGripper() and retries up to 4 times. Passes soak_test_fault. _(verified by: Level 1 validator: 'Fault & Noise ... PASS')_
- **X5 [RESOLVED]** "Open question: will a 10 mm grasp offset still land inside the 25 mm placement tolerance?" (REC-07 item 2). **Truth:** Yes. After grasping, the controller reads the exact held-object pose, computes its offset from the tool tip and subtracts it at placement. Validator shows dXY 0.0 mm in every scenario. _(verified by: Level 1 validator output)_

## Needs a source check
-  **N1 – RESOLVED: IK seed default differs by API layer**

- Direct `solveIK()` in `packages/kinematics/index.js` defaults to `HOME_JOINTS`.
- The wrapper in `packages/robot-tools/index.js` defaults to `engine.getJointPositions()`.
- Evidence: `packages/kinematics/index.js`, lines 393–394; `packages/robot-tools/index.js`, lines 59–60.
- Recommendation: Explicitly pass `seedJoints` when solving intermediate waypoints to preserve joint continuity.
-  **N2 – RESOLVED: Historical scenario name differs from public scenario**

- REC-06 references `soak_test_station_a`.
- The actual public scenario is `soak_test_fault`.
- Verified by inspecting `scenarios/public/`.
- Evidence: `scenarios/public/soak_test_fault.json`.
- Recommendation: Use `soak_test_fault` in benchmark commands. Treat `soak_test_station_a` as a historical/internal scenario identifier, not a public scenario filename.
- ****N3 – RESOLVED: Robot tool offset and grasp radius verified**

- `dTool = 0.14 m` (140 mm), the distance from wrist center to TCP tip.
- `graspRadiusXY = 0.032 m` (32 mm), maximum horizontal grasp offset.
- Evidence: `packages/robot-model/index.js`, lines 34 and 97.
- Both values match the historical engineering records.

## What changed in the workcell
- MC-412 (2026-12-09 06:00): baffle_main 0.28 m -> 0.42 m.
- MC-412: Station B shifted +40 mm in +Y; optical tracker recalibrated; bounded sensor noise now enabled on unheld objects.
- MC-412: intermittent first-attempt gripper slip at Station A; hardware swap scheduled for the following week, so software must recover.
- Level 2 adds scenario efficiency_corridor (lower baffle + overhead duct): requires routing both under and around obstacles.

## Key files
- `candidate/controller/missionController.js`: The mission controller (grid A* planner, pick with retry, place with offset correction).
- `docs/API_AND_ROBOT.md`: Tool signatures, limits, error codes.
- `packages/robot-model/index.js`: Robot limits, gripper radii (read only; do not edit).
- `packages/collision-engine/index.js`: Swept collision incl. carried box (read only).
- `packages/simulation-engine/index.js`: Release height rule and slip fault logic (read only).
- `candidate/experiments/baseline_metrics.json`: Level 1 benchmark baseline to compare optimizations against.
- `assessment/level-02/shift-records/`: Raw old records. Do not trust without checking handover.json.

## Next actions
1. Run the benchmark with --save-baseline BEFORE any optimization; keep candidate/experiments/baseline_metrics.json.
2. Optimize one change at a time (speedScale for transits, fewer gripper/move commands, smaller hover), then run --compare-baseline.
3. Run the 4-way combination test: raised obstacle + shifted stations + sensor noise + first-attempt slip, across several seeds (REC-07 item 3).
4. Resolve N1 to N3 with the grep/ls commands listed above.
5. Never edit packages/ or scenarios/public/. Never hardcode waypoints.