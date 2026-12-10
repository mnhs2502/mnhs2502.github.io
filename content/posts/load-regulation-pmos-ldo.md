---
title: What load regulation measures in a PMOS-pass LDO
date: 2026-12-11
tag: Analog design
status: draft
summary: How the output resistance of a regulator is set by the pass device and the loop gain, and why a 0.1 to 5 mA sweep needs both ends checked.
---

Load regulation is the change in output voltage when the load current changes. In a regulator with a 0.1 to 5 mA load range, it is usually quoted as millivolts over that whole range, or as millivolts per milliamp.

## It is an output resistance

Write the change in output voltage as a change in load current times a resistance. That resistance is the output resistance of the regulator with its feedback loop closed:

```
ΔVOUT = −ΔILOAD · Rout,cl
```

The minus sign says the output sags when the load draws more current. A smaller Rout,cl means better load regulation.

## Why the loop gain matters

With a PMOS pass device, the open-loop output resistance is the pass device's output resistance in parallel with the feedback divider and the load. Feedback divides it by one plus the loop gain T:

```
Rout,cl ≈ Rout,ol / (1 + T)
T = A_EA · β · gm_pass · Rout,ol
```

Here A<sub>EA</sub> is the error amplifier gain, β is the divider ratio, and gm<sub>pass</sub> is the pass device transconductance. In the LDO from my coursework, R1 = R2 gives β = 0.5, which turns a 0.6 V reference into a 1.2 V output. When T is large, the result approaches 1 / (A<sub>EA</sub> · β · gm<sub>pass</sub>). Load regulation then improves with more amplifier gain and with a stronger pass device.

## Check both ends of the range

The pass device bias current moves with the load, so gm<sub>pass</sub> and the pass device's output resistance both change from 0.1 mA to 5 mA. Loop gain is not constant across the sweep. It is safer to look at both ends than to assume one of them is the worst case.

## How to measure it

A DC sweep of the load current gives the number: record VOUT at each point and report the change over the range. A stability analysis at the same operating points gives the loop gain and explains why the number came out as it did.

> This is a background note, not a results post. Simulation results from the project report will be added when the report is final.
