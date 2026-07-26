# Anvil Advisor ⚒️

A lightweight, deterministic CLI utility to evaluate whether a GGUF model and quantization level will fit in your GPU VRAM before downloading.

## Quick Start

Run directly in your terminal:

bash
npx @gisaivan/anvil-advisor

## Features

- **Exact VRAM Footprint Calculations:** Estimates GGUF tensor memory usage based on parameters and quant levels.
- **Context Overhead & OS Safety Margins:** Factors in OS reserves so your machine doesn't spill into system RAM.
- **GO / NO-GO Verdict:** Gives an immediate recommendation with estimated memory headroom.

## License

MIT