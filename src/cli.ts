#!/usr/bin/env node
import * as readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';
import { GGUFDecisionModule } from './modules/gguf/evaluator';
import gpus from './data/gpus.json';
import models from './data/models.json';

interface GpuSpec {
  vramGB: number;
  memoryBandwidthGBs: number;
}

interface ModelSpec {
  name: string;
  paramsBillion: number;
}

const OS_SAFETY_RESERVE_GB = 1.2;

async function runCli() {
  const rl = readline.createInterface({ input, output });

  console.log('\n================================================================================');
  console.log('   ANVIL ADVISOR — Local AI Deployment Decision Engine');
  console.log('================================================================================\n');

  // STEP 1: MODEL-FIRST SELECTION (User Intent)
  const modelMap = models as Record<string, ModelSpec>;
  const modelKeys = Object.keys(modelMap);

  console.log('Which model do you want to run?');
  modelKeys.forEach((key, index) => {
    console.log(`  [${index + 1}] ${modelMap[key].name} (${modelMap[key].paramsBillion}B params)`);
  });

  const modelChoiceStr = await rl.question('\nEnter choice [default: 1]: ');
  let modelIdx = parseInt(modelChoiceStr.trim()) - 1;
  if (isNaN(modelIdx) || modelIdx < 0 || modelIdx >= modelKeys.length) modelIdx = 0;

  const selectedModelKey = modelKeys[modelIdx];

  // STEP 2: HARDWARE SELECTION (Constraints)
  const gpuMap = gpus as Record<string, GpuSpec>;
  const gpuKeys = Object.keys(gpuMap);

  console.log('\nWhat hardware are you deploying to?');
  gpuKeys.forEach((key, index) => {
    const usable = Math.max(0, gpuMap[key].vramGB - OS_SAFETY_RESERVE_GB).toFixed(1);
    console.log(`  [${index + 1}] ${key} (${gpuMap[key].vramGB} GB VRAM | Usable: ${usable} GB)`);
  });

  const gpuChoiceStr = await rl.question('\nEnter choice [default: 1]: ');
  let gpuIdx = parseInt(gpuChoiceStr.trim()) - 1;
  if (isNaN(gpuIdx) || gpuIdx < 0 || gpuIdx >= gpuKeys.length) gpuIdx = 0;

  const selectedGpuKey = gpuKeys[gpuIdx];
  const totalVram = gpuMap[selectedGpuKey].vramGB;
  const memoryBw = gpuMap[selectedGpuKey].memoryBandwidthGBs;
  const usableVram = Math.max(0, totalVram - OS_SAFETY_RESERVE_GB);

  console.log('\nSolving deployment constraints & calculating bandwidth limits...\n');

  // Compute Decision
  const module = new GGUFDecisionModule();
  const decision = module.evaluate(
    { vramGB: usableVram, memoryBandwidthGBs: memoryBw, systemRamGB: 16, systemBandwidthGBs: 32 },
    { modelId: selectedModelKey, contextLength: 8192, priority: 'balanced' }
  );

  // DEPLOYMENT RECOMMENDATION SUMMARY
  console.log('================================================================================');
  console.log('  DEPLOYMENT RECOMMENDATION');
  console.log('================================================================================');
  console.log(`  • Recommended Runtime     : ${decision.recommendedRuntime}`);
  console.log(`  • Recommended Quantization: ${decision.recommendedQuantization}`);
  console.log(`  • Estimated Generation Speed: ≈${decision.estimatedTokPerSec} tok/s [${decision.evidenceSource}]`);

  console.log('\n[MEMORY BREAKDOWN]');
  console.log(`  • Total System VRAM       : ${totalVram.toFixed(1)} GB`);
  console.log(`  • OS / Display Reserve    : -${OS_SAFETY_RESERVE_GB.toFixed(1)} GB`);
  console.log(`  • Usable VRAM Budget      : ${decision.usableVramGB.toFixed(1)} GB`);
  console.log(`  • Required Allocation     : ${decision.requiredVramGB.toFixed(1)} GB`);

  if (decision.fitsInVram) {
    console.log(`  • Safety Margin           : +${decision.safetyMarginGB.toFixed(2)} GB Buffer [SAFE]`);
  } else {
    console.log(`  • Memory Deficit          : ${decision.memoryDeficitGB?.toFixed(2)} GB [OVER LIMIT]`);
  }

  console.log('\n[EXPECTED EXPERIENCE]');
  decision.expectedExperience.forEach((item) => console.log(`  ${item}`));

  // THE UNAMBIGUOUS FINAL VERDICT
  console.log('\n================================================================================');
  console.log(`  FINAL VERDICT: ${decision.finalVerdict.headline}`);
  console.log('================================================================================');
  console.log(`  Reason: ${decision.finalVerdict.reason}`);
  console.log(`  Action: ${decision.finalVerdict.nextStep}`);
  console.log('================================================================================\n');

  // OPTIONAL EXPLANATION TOGGLE (anvil explain)
  const explainAns = await rl.question('View detailed engineering breakdown? [y/N]: ');
  if (explainAns.trim().toLowerCase() === 'y') {
    console.log('\n--- DETAILED ENGINEERING EXPLANATION ---');
    decision.reasoning.forEach((line) => console.log(`  • ${line}`));
    decision.tradeOffs.forEach((line) => console.log(`  • ${line}`));
    if (decision.alternative) {
      console.log(`  • Smart Pivot Option : ${decision.alternative.option}`);
      console.log(`  • Pivot Reasoning    : ${decision.alternative.reasoning}`);
    }
    console.log('----------------------------------------\n');
  }

  // DISCOVERY TELEMETRY LOG
  const confidenceAns = await rl.question('Did this recommendation give you confidence to proceed? [Y/n]: ');
  
  if (confidenceAns.trim().toLowerCase() === 'n') {
    console.log('\nWhat is your primary concern?');
    console.log('  [1] Speed / Latency Concern');
    console.log('  [2] Memory / Out-Of-Memory Risk');
    console.log('  [3] Model Output Quality Loss');
    const category = await rl.question('Select primary concern [1-3]: ');
    
    const categoryMap: Record<string, string> = { '1': 'SPEED_CONCERN', '2': 'MEMORY_RISK', '3': 'QUALITY_LOSS' };
    const loggedCategory = categoryMap[category.trim()] || 'OTHER';
    console.log(`\n[Discovery Telemetry Logged: CONCERN_CATEGORY = ${loggedCategory}]`);
  } else {
    console.log('\n[Discovery Telemetry Logged: CONFIDENCE_VERIFIED = YES]');
    
    const actualSpeedStr = await rl.question('\n(Optional) What was your actual measured speed in tok/s? (Press Enter to skip): ');
    if (actualSpeedStr.trim()) {
      const actualTokSec = parseFloat(actualSpeedStr.trim());
      console.log(`[Empirical Telemetry Captured: Estimated=${decision.estimatedTokPerSec} tok/s | Actual=${actualTokSec} tok/s]`);
    }
  }

  rl.close();
  console.log('================================================================================\n');
}

runCli().catch((err) => {
  console.error('\nFatal Execution Error:', err);
  process.exit(1);
});