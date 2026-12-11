# Level 2 Optimization Notes

## 1. Baseline

The original Level 1 controller was benchmarked before optimization across six scenarios, with 2 seeded runs per scenario (seeds 100 and 101).

Baseline aggregate:
- Passes: 12/12
- Average simulation time: 12.1703 s
- Average joint movement: 10.3946 rad
- Average path length: 1.9275 m
- Average commands: 11.92
- Collisions: 0

The baseline was saved in `candidate/experiments/baseline_metrics.json`.

## 2. Changes made

The optimized controller uses these changes:

- Increased transit speedScale from 0.7 to 1.0, within the documented maximum.
- Increased vertical movement speed from 0.25 to 0.5.
- Changed hover candidates from 0.12, 0.18, 0.26 m to 0.09, 0.15, 0.24 m.
- Made the Z-grid finer, changing spacing from 0.15 m to 0.075 m.
- Disabled the final retreat after release.
- Kept the collision margin ladder unchanged at 0.02, 0.01, and 0.0 m.
- Kept gripper opening conditional on its reported state, avoiding an unnecessary opening command when it is already open.

No speedScale above 1.0 was used. Collision checking and grasp/release operations were retained.

## 3. Benchmark comparison

The optimized controller was benchmarked using the same six scenarios and two seeds per scenario.

| Scenario | Baseline time (s) | Optimized time (s) | Optimized passes |
|---|---:|---:|---:|
| baseline | 9.9875 | 5.2849 | 2/2 |
| obstacle_barrier | 11.7230 | 6.8189 | 2/2 |
| obstacle_pillar_shifted | 11.7950 | 6.9201 | 2/2 |
| obstacle_inner_block | 10.5948 | 6.4972 | 2/2 |
| efficiency_corridor | 12.5356 | 6.9734 | 2/2 |
| soak_test_fault | 16.3861 | 9.5716 | 2/2 |

Optimized aggregate:
- Passes: 12/12
- Average simulation time: 7.0110 s
- Average joint movement: 9.2822 rad
- Average path length: 1.7019 m
- Average commands: 9.92
- Collisions: 0

The benchmark reported a 42.39% average simulation-time improvement against the saved baseline.

The Level 2 validator independently recorded an average simulation time of 7.0458 s versus 12.1703 s for the baseline, a 42.11% improvement, and a 10.65% reduction in joint movement.

## 4. Trade-offs and validation

Using speedScale 1.0 removes the previous speed margin. The lower first hover candidate reduces clearance, and disabling the final retreat means the arm does not perform the additional lift after release. These choices were retained because the required benchmark and Level 2 validator passed.

The collision margin ladder was not weakened. The validator reported PASS for all six scenarios, zero placement error (0.0 mm) in each reported scenario, and zero collisions in the benchmark.

## 5. Reproduction commands

Save the original Level 1 baseline:

`node cli/benchmark.js --scenario baseline,obstacle_barrier,obstacle_pillar_shifted,obstacle_inner_block,efficiency_corridor,soak_test_fault --runs 2 --save-baseline`

Compare the optimized controller:

`node cli/benchmark.js --scenario baseline,obstacle_barrier,obstacle_pillar_shifted,obstacle_inner_block,efficiency_corridor,soak_test_fault --runs 2 --compare-baseline`

Run Level 2 validation:

`node cli/validate.js --level 2`

Final validation result: PASS. The result record was saved to `assessment/results.json`.
