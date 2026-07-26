export interface QuantSpec {
  name: string;
  bitsPerWeight: number;
  qualityTier: number; // 1 (lowest) to 5 (highest)
}

export const GGUF_QUANTS: QuantSpec[] = [
  { name: 'Q4_K_M', bitsPerWeight: 4.5, qualityTier: 3 },
  { name: 'Q5_K_M', bitsPerWeight: 5.5, qualityTier: 4 },
  { name: 'Q8_0', bitsPerWeight: 8.5, qualityTier: 5 },
];