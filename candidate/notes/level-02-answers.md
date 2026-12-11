# Level 2 Answers

## 1. Black Box Design

I used `handover.json` as the structured source of truth, `handover.md` as the human-readable handover, and `store.cjs` as a small Node.js utility to query and update the information.

The handover separates verified facts, outdated or false claims, and unresolved source checks. Each verified fact includes evidence so a future session can distinguish reliable information from old shift notes. The script persists updates to disk and regenerates the Markdown handover.

## 2. Contradictions Caught and Source Verification

I identified these important contradictions:

- **Obstacle height:** An older shift record claimed the barrier was 0.28 m high and could be cleared by flying the TCP at 0.36 m. Change order MC-412 raised the barrier to 0.42 m. The shifted pillar is 0.88 m high, so the controller plans collision-free routes instead of relying on a fixed flyover height.
- **Speed limit:** An older record suggested a maximum speedScale of 0.80. That claim was not source-verified. The API documentation and engine error message establish the permitted range as 0.05 to 1.0.
- **Gripper fault:** An earlier diagnosis blamed inverse kinematics. The evidence identifies a transient `GRIPPER_SLIP_FAULT`, with a successful retry in the recorded trace.

I also checked three unresolved questions against the source:

- `seedJoints`: `packages/kinematics/index.js` shows that direct `solveIK()` defaults to `HOME_JOINTS` (lines 393–394). `packages/robot-tools/index.js` passes the current joint positions by default (lines 59–60). These are different API layers, so explicitly passing `seedJoints` avoids ambiguity.
- Scenario name: `Get-ChildItem scenarios/public` showed `soak_test_fault.json`; there was no `soak_test_station_a.json`.
- Tool geometry: `packages/robot-model/index.js` specifies a 0.14 m wrist-to-TCP offset and a grasp radius of 0.032 m (lines 34 and 97).

## 3. Optimization Hypothesis and Results

The original Level 1 controller used transit speed 0.7 and vertical speed 0.25. I changed:

- Transit speedScale from 0.7 to 1.0.
- Vertical speed from 0.25 to 0.5.
- Hover candidates from 0.12, 0.18, 0.26 m to 0.09, 0.15, 0.24 m.
- Z-grid spacing from 0.15 m to 0.075 m.
- Disabled the final retreat after release.
- Kept gripper opening conditional on its state, avoiding an unnecessary open command when it is already open.

The collision margin ladder remained unchanged at 0.02, 0.01, and 0.0 m. The speedScale did not exceed 1.0.

The Level 1 baseline used two seeded runs per scenario and passed 12/12 runs. Its aggregate averages were 12.1703 s simulation time, 10.3946 rad joint movement, 1.9275 m path length, and 11.92 commands.

The optimized benchmark also passed 12/12 runs:

| Scenario | Baseline time | Optimized time |
|---|---:|---:|
| baseline | 9.9875 s | 5.2849 s |
| obstacle_barrier | 11.7230 s | 6.8189 s |
| obstacle_pillar_shifted | 11.7950 s | 6.9201 s |
| obstacle_inner_block | 10.5948 s | 6.4972 s |
| efficiency_corridor | 12.5356 s | 6.9734 s |
| soak_test_fault | 16.3861 s | 9.5716 s |

The optimized aggregate averages were 7.0110 s simulation time, 9.2822 rad joint movement, 1.7019 m path length, and 9.92 commands. The benchmark reported a 42.39% reduction in average simulation time.

The Level 2 validator independently recorded 7.0458 s versus 12.1703 s baseline average time, a 42.11% improvement, and a 10.65% reduction in joint movement.

## 4. Trade-offs, Validation, and Continuity

Using speedScale 1.0 removes the previous speed margin. The first hover candidate is lower, reducing clearance, and disabling the final retreat means the arm does not perform the additional lift after release. These changes were retained because the required benchmark and Level 2 validator passed.

The collision margin ladder was not weakened, collision checking was retained, and grasp and release operations were not skipped.

The validator reported PASS for all six scenarios. It reported 0.0 mm placement error in every scenario. The benchmark reported zero collisions.

The persistent handover is stored under `candidate/black-box/`. The Level 2 validation record is `assessment/results.json`.

A fresh-chat continuity test should be judged by whether a new session can correctly identify the outdated barrier and speed claims, explain the source-verified `seedJoints` behavior, and identify the next required actions without relying on the original conversation. I have not included specific fresh-chat test results here because I do not have a recorded result to substantiate them.
