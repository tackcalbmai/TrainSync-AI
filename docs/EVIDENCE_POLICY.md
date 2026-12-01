# Evidence policy and source audit — 2026-12-01

## Scope and limitations

TrainSync is a strength programming tool for healthy adults, not a medical device or an individualized clinical prescription. Evidence of average effects does not establish a universally optimal program, set count, RIR, recovery duration or working weight. The product has not undergone clinical efficacy testing.

The sources below were checked against bibliographic records and available abstracts or primary text. This is a targeted source audit, not a new systematic review or an independent assessment of every exercise's anatomy.

## General programming

- ACSM 2026: overview of 137 systematic reviews, more than 30,000 participants. [PMID 41843416](https://pubmed.ncbi.nlm.nih.gov/41843416/). Progressive RT is beneficial; strength-specific loading differs from hypertrophy programming.
- Pelland et al. 2026: 67 studies, 2058 participants. [PMID 41343037](https://pubmed.ncbi.nlm.nih.gov/41343037/). Study-level volume dose response with diminishing returns; fractional counting performed best among tested models. The 0.5 indirect-set coefficient is a model, not an exercise-specific physiological measurement.
- Currier et al. 2023: [PMID 37414459](https://pubmed.ncbi.nlm.nih.gov/37414459/). Network meta-analysis supports higher load for maximal-strength gains and multiple effective hypertrophy prescriptions.
- Robinson et al. 2024 and Refalo et al. 2023: [38970765](https://pubmed.ncbi.nlm.nih.gov/38970765/), [36334240](https://pubmed.ncbi.nlm.nih.gov/36334240/). Proximity-to-failure evidence does not establish a universal exact RIR target.
- Singer et al. 2024 and Grgic et al. 2018: [39205815](https://pubmed.ncbi.nlm.nih.gov/39205815/), [28933024](https://pubmed.ncbi.nlm.nih.gov/28933024/). Rest recommendations depend on outcome, load and context; exact 90/120-second product floors are not universal thresholds.
- Superset review and randomized trial: [39903375](https://pubmed.ncbi.nlm.nih.gov/39903375/), [39072654](https://pubmed.ncbi.nlm.nih.gov/39072654/). Time efficiency is possible, but pairing can compromise performance. Specific pairing exclusions are product guardrails.
- Autoregulation and RIR: [40791980](https://pubmed.ncbi.nlm.nih.gov/40791980/), [37967832](https://pubmed.ncbi.nlm.nih.gov/37967832/). Effort reports are noisy; no single method guarantees individual outcomes.
- Periodization, exercise order and split: [35044672](https://pubmed.ncbi.nlm.nih.gov/35044672/), [32077380](https://pubmed.ncbi.nlm.nih.gov/32077380/), [38595233](https://pubmed.ncbi.nlm.nih.gov/38595233/). Schedule and exercise order are goal-dependent; no one split is universally best.

## Adaptation

- Load and repetition progression trials: [36199287](https://pubmed.ncbi.nlm.nih.gov/36199287/), [38286426](https://pubmed.ncbi.nlm.nih.gov/38286426/), [41718594](https://pubmed.ncbi.nlm.nih.gov/41718594/). Progressive overload can be implemented in multiple ways. These studies do not validate TrainSync's exact progression triggers.
- ACSM 2009 [19204579](https://pubmed.ncbi.nlm.nih.gov/19204579/) is retained as historical progression guidance, with the 2026 update taking precedence for general prescription.
- Deload trial [38274324](https://pubmed.ncbi.nlm.nih.gov/38274324/), autoregulation review [35038063](https://pubmed.ncbi.nlm.nih.gov/35038063/), fatigue review [40644670](https://pubmed.ncbi.nlm.nih.gov/40644670/). Do not diagnose fatigue or assume a mandatory calendar deload from these sources.

## Deterministic generation controls

- The model selects catalog keys; the server verifies permitted equipment and metric.
- Both individual AI and MCP drafts pass programming quality checks. Their warnings link to registered evidence when a binding exists.
- Unknown numeric weights are removed. A retained positive weight must correspond to a recent comparable logged set of the exact exercise, sufficient reps and reported effort; the latest exposure must not contradict it. A 30-day observation window and no automatic new load in the draft generator are conservative product policies, not research-derived biological cutoffs. Manual weight entry and the existing adaptation engine remain distinct.
- Multi-week program generation uses the same evidence prompt and existing validation/self-repair, with independent equipment-key checks.
- No AI-created references or invented training history are accepted as source records.
- Internal adaptation decision scores are heuristic, not calibrated statistical probabilities; the UI no longer presents them as confidence percentages.

## Remaining verification

Catalog identities, equipment, primary/secondary muscles and movement classifications need per-exercise review against named exercise instruction/anatomy references. A canonical entry does not imply independent review or clinical validation. Free-text AI recommendations remain model-generated and cannot be certified by numeric checks alone. End-to-end tests with a real consenting user and actual completed training are still required.
