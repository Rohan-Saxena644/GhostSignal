declare module "ggwave" {
  type EnumValue = { readonly value: number };
  interface Parameters {
    payloadLength: number;
    sampleRateInp: number;
    sampleRateOut: number;
    soundMarkerThreshold: number;
    sampleFormatInp: EnumValue;
    sampleFormatOut: EnumValue;
  }
  export interface GgWave {
    readonly SampleFormat: { GGWAVE_SAMPLE_FORMAT_F32: EnumValue };
    readonly ProtocolId: Record<string, EnumValue>;
    getDefaultParameters(): Parameters;
    init(parameters: Parameters): number;
    free(instance: number): void;
    encode(instance: number, text: string, protocol: EnumValue, volume: number): Int8Array;
    decode(instance: number, samples: Int8Array): Int8Array;
    disableLog?(): void;
  }
  export default function createGgWave(): Promise<GgWave>;
}
