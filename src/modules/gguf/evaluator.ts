import { HardwareProfile, UserRequirement, DecisionReport, IDecisionModule } from '../../core/types';
import { GGUF_QUANTS } from './quants';
import { calculateWeightSizeGB, calculateKVCacheGB, estimateSpeedTokPerSec } from './math';
import models from '../../data/models.json';

interface ModelSpec {
  name: string;
  paramsBillion: number;
  layers: number;
  hiddenSize: number;
}

export class GGUFDecisionModule implements IDecisionModule {
  id = 'gguf-advisor';
  private cudaOverheadGB = 0.6;

  evaluate(hardware: HardwareProfile, requirement: UserRequirement): DecisionReport {
    const modelMap = models as Record<string, ModelSpec>;
    const modelSpec = modelMap[requirement.modelId] || modelMap['llama-3-8b'];

    const kvCacheGB = calculateKVCacheGB(modelSpec.layers, modelSpec.hiddenSize, requirement.contextLength);
    
    let candidateReport: Partial<DecisionReport> | null = null;

    for (const quant of GGUF_QUANTS) {
      const weightsGB = calculateWeightSizeGB(modelSpec.paramsBillion, quant.bitsPerWeight);
      const totalRequiredVRAM = weightsGB + kvCacheGB + this.cudaOverheadGB;
      const fitsInVram = totalRequiredVRAM <= hardware.vramGB;

      if (fitsInVram) {
        const tokPerSec = estimateSpeedTokPerSec(weightsGB, hardware.memoryBandwidthGBs);
        const marginGB = Math.round((hardware.vramGB - totalRequiredVRAM) * 100) / 100;
        
        const exp: string[] = [];
        if (tokPerSec >= 30) {
          exp.push('✓ Fluid real-time chat & interactive coding assistance');
          exp.push('✓ Fast multi-turn context processing');
        } else if (tokPerSec >= 15) {
          exp.push('✓ Comfortable reading-speed text generation');
          exp.push('⚠ Slight hesitation during long context prompt ingest');
        } else {
          exp.push('⚠ Noticeable generation delay; slow for live chat');
        }

        candidateReport = {
          recommendedRuntime: 'GGUF (llama.cpp / Ollama)',
          recommendedQuantization: quant.name,
          gpuLayersOffloaded: modelSpec.layers,
          fitsInVram: true,
          estimatedTokPerSec: tokPerSec,
          evidenceSource: 'Memory Bandwidth Roofline Model',
          usableVramGB: hardware.vramGB,
          requiredVramGB: Math.round(totalRequiredVRAM * 100) / 100,
          safetyMarginGB: marginGB,
          expectedExperience: exp,
          confidenceScore: 92,
          reasoning: [
            `${modelSpec.name} weights (${weightsGB.toFixed(2)} GB) + KV Cache (${kvCacheGB.toFixed(2)} GB) + CUDA Context (${this.cudaOverheadGB} GB) fit completely in usable VRAM.`,
            `Estimated GPU-only generation speed: ≈${tokPerSec} tok/s based on ${hardware.memoryBandwidthGBs} GB/s memory bandwidth.`
          ],
          tradeOffs: [
            quant.name === 'Q4_K_M' ? 'Preserves output quality while maximizing speed and VRAM safety margin.' : 'Higher precision, tighter memory buffer.'
          ],
          finalVerdict: {
            status: 'DEPLOYMENT_READY',
            headline: 'READY TO DEPLOY',
            reason: `This configuration fits 100% within your usable GPU VRAM with a safe ${marginGB} GB buffer.`,
            nextStep: `Execute deployment using: 'ollama run ${requirement.modelId}:${quant.name.toLowerCase()}'`
          }
        };

        if (requirement.priority === 'speed') break;
      }
    }

    if (!candidateReport) {
      const fallbackQuant = GGUF_QUANTS[0];
      const weightsGB = calculateWeightSizeGB(modelSpec.paramsBillion, fallbackQuant.bitsPerWeight);
      const availableVramForWeights = Math.max(0, hardware.vramGB - kvCacheGB - this.cudaOverheadGB);
      
      const gpuLayerRatio = Math.min(1, Math.max(0, availableVramForWeights / weightsGB));
      const gpuLayers = Math.floor(modelSpec.layers * gpuLayerRatio);
      const cpuLayers = modelSpec.layers - gpuLayers;

      const gpuSpeed = estimateSpeedTokPerSec(weightsGB, hardware.memoryBandwidthGBs);
      const cpuSpeed = estimateSpeedTokPerSec(weightsGB, hardware.systemBandwidthGBs || 32);

      const gpuFraction = gpuLayers / modelSpec.layers;
      const cpuFraction = cpuLayers / modelSpec.layers;
      const weightedTimePerToken = (gpuFraction / gpuSpeed) + (cpuFraction / cpuSpeed);
      const effectiveTokPerSec = Math.round((1 / weightedTimePerToken) * 10) / 10;
      
      const totalRequired = Math.round((weightsGB + kvCacheGB + this.cudaOverheadGB) * 100) / 100;
      const deficitGB = Math.round((totalRequired - hardware.vramGB) * 100) / 100;

      return {
        recommendedRuntime: 'GGUF (llama.cpp / Ollama)',
        recommendedQuantization: `${fallbackQuant.name} (Partial CPU Offload)`,
        gpuLayersOffloaded: gpuLayers,
        fitsInVram: false,
        estimatedTokPerSec: effectiveTokPerSec,
        evidenceSource: 'Weighted Harmonic PCIe Memory Bandwidth Model',
        usableVramGB: hardware.vramGB,
        requiredVramGB: totalRequired,
        safetyMarginGB: 0,
        memoryDeficitGB: deficitGB,
        expectedExperience: [
          '✓ Suitable for background batch execution or async script tasks',
          '✗ Not recommended for interactive live chat'
        ],
        confidenceScore: 82,
        reasoning: [
          `${modelSpec.name} exceeds available GPU VRAM by ${deficitGB} GB.`,
          `Offloading ${gpuLayers}/${modelSpec.layers} layers to GPU VRAM and ${cpuLayers} layers to System RAM.`
        ],
        tradeOffs: [
          `Generation speed drops from estimated GPU-only ≈${gpuSpeed} tok/s down to ≈${effectiveTokPerSec} tok/s due to PCIe RAM bottleneck.`
        ],
        finalVerdict: {
          status: 'DO_NOT_DEPLOY',
          headline: 'DO NOT DEPLOY (OOM / CPU THROTTLE RISK)',
          reason: `The model footprint exceeds usable GPU VRAM by ${deficitGB} GB and will heavily spill over to System RAM.`,
          nextStep: gpuLayers > 0 
            ? `Reduce context length to fit 100% in VRAM, or switch to a smaller model (e.g. Qwen 2.5 7B).`
            : `Switch to a model with < 8B parameters or upgrade to a GPU with at least ${Math.ceil(totalRequired + 2)} GB VRAM.`
        },
        alternative: {
          option: `Switch to a smaller model architecture or reduce context length`,
          reasoning: `Eliminating the ${deficitGB} GB memory deficit allows 100% GPU execution at 4x-5x faster generation speeds.`
        }
      };
    }

    return candidateReport as DecisionReport;
  }
}