import { GGUFDecisionModule } from './modules/gguf/evaluator';
import gpus from './data/gpus.json';

const module = new GGUFDecisionModule();

// Test Scenario 1: Llama 3 8B
console.log('=== TEST 1: Llama 3 8B on RTX 4060 ===');
console.log(module.evaluate(
  { ...gpus['RTX 4060 Laptop'], systemRamGB: 16, systemBandwidthGBs: 32 },
  { modelId: 'llama-3-8b', contextLength: 8192, priority: 'balanced' }
));

// Test Scenario 2: Qwen 2.5 14B (Heavy Model)
console.log('\n=== TEST 2: Qwen 2.5 14B on RTX 4060 ===');
console.log(module.evaluate(
  { ...gpus['RTX 4060 Laptop'], systemRamGB: 16, systemBandwidthGBs: 32 },
  { modelId: 'qwen-2.5-14b', contextLength: 8192, priority: 'balanced' }
));