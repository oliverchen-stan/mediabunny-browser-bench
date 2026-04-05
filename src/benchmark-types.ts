export type BenchmarkMode = 'bundled' | 'upload';

export type BenchmarkStatus = 'running' | 'success' | 'unsupported' | 'failed';

export type SortDirection = 'asc' | 'desc';

export type SortKey = 'sample' | 'status' | 'input' | 'total' | 'speed' | 'size';

export type TargetProfile = {
	container: 'mp4';
	videoCodec: 'avc';
	audioCodec: 'aac';
	width: number;
	height: number;
	fit: 'contain';
	videoBitrate: number;
	audioBitrate: number;
	audioSampleRate: number;
	audioChannels: number;
};

export type BundledSample = {
	id: string;
	label: string;
	description: string;
	relativePath: string;
	captureProfile: string;
	provenance: string;
};

export type BrowserProfile = {
	userAgent: string;
	platform: string;
	language: string;
	hardwareConcurrency: number | null;
	deviceMemoryGb: number | null;
	timestamp: string;
};

export type TargetSupport = {
	avcEncoder: boolean;
	aacEncoder: boolean;
	aacEncoderPath: 'native' | 'extension' | 'unavailable';
};

export type InputProfile = {
	sourceSizeBytes: number;
	durationSeconds: number;
	mimeType: string;
	hasVideo: boolean;
	hasAudio: boolean;
	videoCodec: string | null;
	audioCodec: string | null;
	videoWidth: number | null;
	videoHeight: number | null;
	videoRotation: number | null;
	frameRate: number | null;
	audioSampleRate: number | null;
	audioChannels: number | null;
	videoDecodable: boolean | null;
	audioDecodable: boolean | null;
};

export type OutputProfile = {
	container: 'mp4';
	videoCodec: string | null;
	audioCodec: string | null;
	durationSeconds: number;
	sizeBytes: number;
	videoWidth: number | null;
	videoHeight: number | null;
	audioSampleRate: number | null;
	audioChannels: number | null;
};

export type TimingBreakdown = {
	initMs: number;
	executeMs: number;
	finalizeMs: number;
	totalMs: number;
};

export type BenchmarkResult = {
	sampleId: string;
	sampleLabel: string;
	mode: BenchmarkMode;
	status: BenchmarkStatus;
	progress: number;
	startedAt: string;
	finishedAt: string | null;
	inputProfile: InputProfile | null;
	outputProfile: OutputProfile | null;
	timings: TimingBreakdown | null;
	realtimeFactor: number | null;
	throughputMiBs: number | null;
	errorMessage: string | null;
	aacEncoderPath: TargetSupport['aacEncoderPath'];
};

export type RunSummary = {
	schemaVersion: 1;
	mode: BenchmarkMode;
	exportedAt: string;
	preloadMs: number | null;
	browserProfile: BrowserProfile;
	targetProfile: TargetProfile;
	targetSupport: TargetSupport;
	results: BenchmarkResult[];
	notes: string[];
};
