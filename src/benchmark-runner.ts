import { registerAacEncoder } from '@mediabunny/aac-encoder';
import {
	ALL_FORMATS,
	BlobSource,
	BufferSource,
	BufferTarget,
	Conversion,
	Input,
	Mp4OutputFormat,
	Output,
	canEncodeAudio,
	canEncodeVideo,
} from 'mediabunny';
import { BUNDLED_SAMPLES, TARGET_PROFILE, buildBundledSampleUrl } from './benchmark-config';
import type {
	BenchmarkMode,
	BenchmarkResult,
	BrowserProfile,
	BundledSample,
	InputProfile,
	OutputProfile,
	TargetSupport,
} from './benchmark-types';
import {
	classifyErrorMessage,
	deriveRealtimeFactor,
	deriveThroughputMiBs,
	stringifyError,
} from './benchmark-utils';

type BufferedBundledSources = {
	buffers: Map<string, ArrayBuffer>;
	preloadMs: number;
};

let cachedTargetSupport: TargetSupport | null = null;
let aacEncoderRegistered = false;

const buildInputProfile = async (input: Input, sourceSizeBytes: number): Promise<InputProfile> => {
	const durationSeconds = await input.computeDuration();
	const mimeType = await input.getMimeType();
	const videoTrack = await input.getPrimaryVideoTrack();
	const audioTrack = await input.getPrimaryAudioTrack();

	let frameRate: number | null = null;
	let videoDecodable: boolean | null = null;
	if (videoTrack) {
		const packetStats = await videoTrack.computePacketStats(45);
		frameRate = Number(packetStats.averagePacketRate.toFixed(3));
		videoDecodable = await videoTrack.canDecode();
	}

	let audioDecodable: boolean | null = null;
	if (audioTrack) {
		audioDecodable = await audioTrack.canDecode();
	}

	return {
		sourceSizeBytes,
		durationSeconds,
		mimeType,
		hasVideo: videoTrack !== null,
		hasAudio: audioTrack !== null,
		videoCodec: videoTrack?.codec ?? null,
		audioCodec: audioTrack?.codec ?? null,
		videoWidth: videoTrack?.displayWidth ?? null,
		videoHeight: videoTrack?.displayHeight ?? null,
		videoRotation: videoTrack?.rotation ?? null,
		frameRate,
		audioSampleRate: audioTrack?.sampleRate ?? null,
		audioChannels: audioTrack?.numberOfChannels ?? null,
		videoDecodable,
		audioDecodable,
	};
};

const inspectOutputProfile = async (buffer: ArrayBuffer): Promise<OutputProfile> => {
	const input = new Input({
		source: new BufferSource(buffer.slice(0)),
		formats: ALL_FORMATS,
	});

	try {
		const durationSeconds = await input.computeDuration();
		const videoTrack = await input.getPrimaryVideoTrack();
		const audioTrack = await input.getPrimaryAudioTrack();

		return {
			container: 'mp4',
			videoCodec: videoTrack?.codec ?? null,
			audioCodec: audioTrack?.codec ?? null,
			durationSeconds,
			sizeBytes: buffer.byteLength,
			videoWidth: videoTrack?.displayWidth ?? null,
			videoHeight: videoTrack?.displayHeight ?? null,
			audioSampleRate: audioTrack?.sampleRate ?? null,
			audioChannels: audioTrack?.numberOfChannels ?? null,
		};
	} finally {
		input.dispose();
	}
};

const buildUnsupportedResult = (
	mode: BenchmarkMode,
	sampleId: string,
	sampleLabel: string,
	inputProfile: InputProfile | null,
	errorMessage: string,
	aacEncoderPath: TargetSupport['aacEncoderPath'],
): BenchmarkResult => {
	return {
		sampleId,
		sampleLabel,
		mode,
		status: 'unsupported',
		progress: 1,
		startedAt: new Date().toISOString(),
		finishedAt: new Date().toISOString(),
		inputProfile,
		outputProfile: null,
		timings: null,
		realtimeFactor: null,
		throughputMiBs: null,
		errorMessage,
		aacEncoderPath,
	};
};

const buildFailureResult = (
	mode: BenchmarkMode,
	sampleId: string,
	sampleLabel: string,
	inputProfile: InputProfile | null,
	errorMessage: string,
	aacEncoderPath: TargetSupport['aacEncoderPath'],
): BenchmarkResult => {
	return {
		sampleId,
		sampleLabel,
		mode,
		status: classifyErrorMessage(errorMessage),
		progress: 1,
		startedAt: new Date().toISOString(),
		finishedAt: new Date().toISOString(),
		inputProfile,
		outputProfile: null,
		timings: null,
		realtimeFactor: null,
		throughputMiBs: null,
		errorMessage,
		aacEncoderPath,
	};
};

const ensureTargetSupport = async (): Promise<TargetSupport> => {
	if (cachedTargetSupport) {
		return cachedTargetSupport;
	}

	const avcEncoder = await canEncodeVideo(TARGET_PROFILE.videoCodec, {
		width: TARGET_PROFILE.width,
		height: TARGET_PROFILE.height,
		bitrate: TARGET_PROFILE.videoBitrate,
	});

	let aacEncoder = await canEncodeAudio(TARGET_PROFILE.audioCodec, {
		numberOfChannels: TARGET_PROFILE.audioChannels,
		sampleRate: TARGET_PROFILE.audioSampleRate,
		bitrate: TARGET_PROFILE.audioBitrate,
	});

	let aacEncoderPath: TargetSupport['aacEncoderPath'] = aacEncoder ? 'native' : 'unavailable';

	if (!aacEncoder) {
		if (!aacEncoderRegistered) {
			registerAacEncoder();
			aacEncoderRegistered = true;
		}

		aacEncoder = await canEncodeAudio(TARGET_PROFILE.audioCodec, {
			numberOfChannels: TARGET_PROFILE.audioChannels,
			sampleRate: TARGET_PROFILE.audioSampleRate,
			bitrate: TARGET_PROFILE.audioBitrate,
		});

		if (aacEncoder) {
			aacEncoderPath = 'extension';
		}
	}

	cachedTargetSupport = {
		avcEncoder,
		aacEncoder,
		aacEncoderPath,
	};

	return cachedTargetSupport;
};

const benchmarkSource = async (
	mode: BenchmarkMode,
	sampleId: string,
	sampleLabel: string,
	sourceSizeBytes: number,
	createInput: () => Input,
	onProgress?: (progress: number) => void,
): Promise<BenchmarkResult> => {
	const startedAt = new Date().toISOString();
	const targetSupport = await ensureTargetSupport();

	if (!targetSupport.avcEncoder) {
		return buildUnsupportedResult(
			mode,
			sampleId,
			sampleLabel,
			null,
			'This browser cannot encode AVC/H.264 at the standardized 720p target profile.',
			targetSupport.aacEncoderPath,
		);
	}

	const input = createInput();
	let inputProfile: InputProfile | null = null;
	let output: Output<Mp4OutputFormat, BufferTarget> | null = null;

	try {
		inputProfile = await buildInputProfile(input, sourceSizeBytes);

		if (!inputProfile.hasVideo) {
			return buildFailureResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'The selected file does not contain a video track, so it cannot be benchmarked as a smartphone clip.',
				targetSupport.aacEncoderPath,
			);
		}

		if (inputProfile.videoDecodable === false) {
			return buildUnsupportedResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'This browser cannot decode the input video track.',
				targetSupport.aacEncoderPath,
			);
		}

		if (inputProfile.hasAudio && inputProfile.audioDecodable === false) {
			return buildUnsupportedResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'This browser cannot decode the input audio track.',
				targetSupport.aacEncoderPath,
			);
		}

		if (inputProfile.hasAudio && !targetSupport.aacEncoder) {
			return buildUnsupportedResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'This browser cannot encode AAC audio for the standardized output target.',
				targetSupport.aacEncoderPath,
			);
		}

		output = new Output({
			format: new Mp4OutputFormat(),
			target: new BufferTarget(),
		});

		let finalizeMs = 0;
		const originalFinalize = output.finalize.bind(output);
		output.finalize = async () => {
			const finalizeStartedAt = performance.now();
			await originalFinalize();
			finalizeMs = performance.now() - finalizeStartedAt;
		};

		const initStartedAt = performance.now();
		const conversion = await Conversion.init({
			input,
			output,
			showWarnings: false,
			video: {
				width: TARGET_PROFILE.width,
				height: TARGET_PROFILE.height,
				fit: TARGET_PROFILE.fit,
				codec: TARGET_PROFILE.videoCodec,
				bitrate: TARGET_PROFILE.videoBitrate,
				forceTranscode: true,
			},
			audio: inputProfile.hasAudio ? {
				codec: TARGET_PROFILE.audioCodec,
				bitrate: TARGET_PROFILE.audioBitrate,
				numberOfChannels: TARGET_PROFILE.audioChannels,
				sampleRate: TARGET_PROFILE.audioSampleRate,
				forceTranscode: true,
			} : undefined,
		});
		const initMs = performance.now() - initStartedAt;

		if (!conversion.isValid) {
			return buildFailureResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'The standardized output configuration was rejected by Mediabunny for this input.',
				targetSupport.aacEncoderPath,
			);
		}

		conversion.onProgress = progress => {
			onProgress?.(progress);
		};

		const executeStartedAt = performance.now();
		await conversion.execute();
		const executeAndFinalizeMs = performance.now() - executeStartedAt;
		const executeMs = Math.max(0, executeAndFinalizeMs - finalizeMs);
		const totalMs = initMs + executeMs + finalizeMs;

		const outputBuffer = output.target.buffer;
		if (!outputBuffer) {
			return buildFailureResult(
				mode,
				sampleId,
				sampleLabel,
				inputProfile,
				'Mediabunny completed without producing an output buffer.',
				targetSupport.aacEncoderPath,
			);
		}

		const outputProfile = await inspectOutputProfile(outputBuffer);
		return {
			sampleId,
			sampleLabel,
			mode,
			status: 'success',
			progress: 1,
			startedAt,
			finishedAt: new Date().toISOString(),
			inputProfile,
			outputProfile,
			timings: {
				initMs,
				executeMs,
				finalizeMs,
				totalMs,
			},
			realtimeFactor: deriveRealtimeFactor(inputProfile.durationSeconds, totalMs),
			throughputMiBs: deriveThroughputMiBs(outputProfile.sizeBytes, totalMs),
			errorMessage: null,
			aacEncoderPath: targetSupport.aacEncoderPath,
		};
	} catch (error) {
		if (output && output.state !== 'canceled' && output.state !== 'finalized') {
			try {
				await output.cancel();
			} catch {
				// Ignore cleanup errors after a benchmark failure.
			}
		}

		return buildFailureResult(
			mode,
			sampleId,
			sampleLabel,
			inputProfile,
			stringifyError(error),
			targetSupport.aacEncoderPath,
		);
	} finally {
		input.dispose();
	}
};

export const detectBrowserProfile = (): BrowserProfile => {
	const navigatorWithDeviceMemory = navigator as Navigator & { deviceMemory?: number };

	return {
		userAgent: navigator.userAgent,
		platform: navigator.platform,
		language: navigator.language,
		hardwareConcurrency: navigator.hardwareConcurrency ?? null,
		deviceMemoryGb: navigatorWithDeviceMemory.deviceMemory ?? null,
		timestamp: new Date().toISOString(),
	};
};

export const getTargetSupport = async () => {
	return ensureTargetSupport();
};

export const preloadBundledSources = async (
	samples: BundledSample[],
	onProgress?: (loaded: number, total: number) => void,
): Promise<BufferedBundledSources> => {
	const startedAt = performance.now();
	const buffers = new Map<string, ArrayBuffer>();

	for (const [index, sample] of samples.entries()) {
		const response = await fetch(buildBundledSampleUrl(sample.relativePath));
		if (!response.ok) {
			throw new Error(`Failed to preload ${sample.label}: ${response.status} ${response.statusText}`);
		}

		buffers.set(sample.id, await response.arrayBuffer());
		onProgress?.(index + 1, samples.length);
	}

	return {
		buffers,
		preloadMs: performance.now() - startedAt,
	};
};

export const benchmarkBundledSample = async (
	sample: BundledSample,
	sourceBuffer: ArrayBuffer,
	onProgress?: (progress: number) => void,
) => {
	return benchmarkSource(
		'bundled',
		sample.id,
		sample.label,
		sourceBuffer.byteLength,
		() => {
			return new Input({
				source: new BufferSource(sourceBuffer.slice(0)),
				formats: ALL_FORMATS,
			});
		},
		onProgress,
	);
};

export const benchmarkUploadedFile = async (
	file: File,
	onProgress?: (progress: number) => void,
) => {
	return benchmarkSource(
		'upload',
		`upload:${file.name}:${file.lastModified}`,
		file.name,
		file.size,
		() => {
			return new Input({
				source: new BlobSource(file),
				formats: ALL_FORMATS,
			});
		},
		onProgress,
	);
};

export const getBundledSamples = () => {
	return BUNDLED_SAMPLES;
};
