// 1. Total Weight Size in GB
export function calculateWeightSizeGB(paramsBillion: number, bitsPerWeight: number): number {
  return (paramsBillion * bitsPerWeight) / 8 * 1.15; // 15% tensor metadata overhead
}

// 2. KV Cache Memory in GB (FP16 default)
export function calculateKVCacheGB(layers: number, hiddenSize: number, contextLength: number): number {
  const bytesPerPrecision = 2; // FP16 precision
  return (2 * layers * hiddenSize * contextLength * bytesPerPrecision) / 1e9;
}

// 3. Tokens Per Second Math
export function estimateSpeedTokPerSec(weightSizeGB: number, gpuBandwidthGBs: number): number {
  if (weightSizeGB <= 0) return 0;
  return Math.round((gpuBandwidthGBs / weightSizeGB) * 10) / 10;
}