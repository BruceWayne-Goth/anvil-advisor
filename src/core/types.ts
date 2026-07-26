export interface HardwareProfile {
  gpuName?: string;
  vramGB: number;
  memoryBandwidthGBs: number;
  systemRamGB: number;
  systemBandwidthGBs?: number;
}

export interface UserRequirement {
  modelId: string;
  contextLength: number;
  priority: 'speed' | 'quality' | 'balanced';
}

export interface DecisionReport {
  recommendedRuntime: string;       // e.g. "GGUF (llama.cpp / Ollama)"
  recommendedQuantization: string;  // e.g. "Q4_K_M"
  gpuLayersOffloaded: number;
  fitsInVram: boolean;
  estimatedTokPerSec: number;
  evidenceSource: string;
  usableVramGB: number;
  requiredVramGB: number;
  safetyMarginGB: number;           // Positive buffer when fitting
  memoryDeficitGB?: number;         // Positive deficit when failing
  expectedExperience: string[];
  confidenceScore: number;
  reasoning: string[];
  tradeOffs: string[];
  finalVerdict: {
    status: 'DEPLOYMENT_READY' | 'DO_NOT_DEPLOY' | 'PARTIAL_OFFLOAD_CAUTION';
    headline: string;
    reason: string;
    nextStep: string;
  };
  alternative?: {
    option: string;
    reasoning: string;
  };
}

export interface IDecisionModule {
  id: string;
  evaluate(hardware: HardwareProfile, requirement: UserRequirement): DecisionReport;
}