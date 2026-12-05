export type PathId = 'expected' | 'alternative' | 'wildcard';

export interface PathInputs {
  expected: string;
  alternative: string;
  wildcard: string;
  priorities?: string;
}

export interface FuturePath {
  id: PathId;
  title: string;
  pros: [string, string];
  cons: [string, string];
  tryThisFirst?: string;
  videoPrompt: string;
  momentChoice: string;
  momentReflection: string;
  momentNextStep: string;
}

export interface PathsResponsePayload {
  paths: [FuturePath, FuturePath, FuturePath];
}

export type VideoStatus = 'idle' | 'starting' | 'painting' | 'ready' | 'error';

export interface VideoJobState {
  status: VideoStatus;
  operationName?: string;
  startedAt?: number;
  error?: string;
  hasCachedBlob?: boolean;
  /** Exact normalized user input text this video job was generated for */
  forInput?: string;
}

export interface AppConfig {
  geminiConfigured: boolean;
  omniConfigured: boolean;
  geminiModel: string;
  omniModel: string;
  unavailableReason?: string;
}

export interface PersistedSession {
  version: 4;
  inputs: PathInputs;
  revealed: boolean;
  paths: [FuturePath, FuturePath, FuturePath] | null;
  videoJobs: Record<PathId, VideoJobState>;
}
