import { describe, expect, test } from 'vitest';
import { BUNDLED_SAMPLES, TARGET_PROFILE } from '../src/benchmark-config';
import { buildRunSummary, deriveRealtimeFactor, deriveThroughputMiBs, sortResults } from '../src/benchmark-utils';
import type { BenchmarkResult, BrowserProfile, TargetSupport } from '../src/benchmark-types';

const createResult = (
	overrides: Partial<BenchmarkResult>,
): BenchmarkResult => {
	return {
		sampleId: 'sample-1',
		sampleLabel: 'Sample 1',
		mode: 'bundled',
		status: 'success',
		progress: 1,
		startedAt: '2026-04-05T12:00:00.000Z',
		finishedAt: '2026-04-05T12:00:03.000Z',
		inputProfile: {
			sourceSizeBytes: 5_000_000,
			durationSeconds: 5,
			mimeType: 'video/mp4',
			hasVideo: true,
			hasAudio: true,
			videoCodec: 'avc',
			audioCodec: 'aac',
			videoWidth: 1920,
			videoHeight: 1080,
			videoRotation: 0,
			frameRate: 30,
			audioSampleRate: 48_000,
			audioChannels: 2,
			videoDecodable: true,
			audioDecodable: true,
		},
		outputProfile: {
			container: 'mp4',
			videoCodec: 'avc',
			audioCodec: 'aac',
			durationSeconds: 5,
			sizeBytes: 2_000_000,
			videoWidth: 1280,
			videoHeight: 720,
			audioSampleRate: 48_000,
			audioChannels: 2,
		},
		timings: {
			initMs: 200,
			executeMs: 1_600,
			finalizeMs: 300,
			totalMs: 2_100,
		},
		realtimeFactor: 2.38,
		throughputMiBs: 0.91,
		errorMessage: null,
		aacEncoderPath: 'native',
		...overrides,
	};
};

describe('benchmark configuration', () => {
	test('ships the expected bundled smartphone corpus', () => {
		expect(BUNDLED_SAMPLES).toHaveLength(6);
		expect(new Set(BUNDLED_SAMPLES.map(sample => sample.id)).size).toBe(BUNDLED_SAMPLES.length);
		expect(BUNDLED_SAMPLES.every(sample => sample.relativePath.endsWith('.mp4'))).toBe(true);
	});

	test('uses the standardized 720p AVC + AAC target profile', () => {
		expect(TARGET_PROFILE.container).toBe('mp4');
		expect(TARGET_PROFILE.videoCodec).toBe('avc');
		expect(TARGET_PROFILE.audioCodec).toBe('aac');
		expect(TARGET_PROFILE.width).toBe(1280);
		expect(TARGET_PROFILE.height).toBe(720);
		expect(TARGET_PROFILE.fit).toBe('contain');
		expect(TARGET_PROFILE.videoBitrate).toBe(2_500_000);
		expect(TARGET_PROFILE.audioBitrate).toBe(128_000);
		expect(TARGET_PROFILE.audioChannels).toBe(2);
	});
});

describe('benchmark metrics', () => {
	test('derives realtime factor and throughput from bytes plus timing', () => {
		expect(deriveRealtimeFactor(5, 2_000)).toBe(2.5);
		expect(deriveThroughputMiBs(5 * 1024 * 1024, 2_000)).toBe(2.5);
		expect(deriveRealtimeFactor(5, 0)).toBeNull();
		expect(deriveThroughputMiBs(null, 2_000)).toBeNull();
	});

	test('sorts results by numeric and string fields', () => {
		const slow = createResult({
			sampleId: 'slow',
			sampleLabel: 'Slow clip',
			timings: { initMs: 100, executeMs: 5_000, finalizeMs: 200, totalMs: 5_300 },
			realtimeFactor: 0.9,
			outputProfile: { ...createResult({}).outputProfile!, sizeBytes: 3_000_000 },
		});
		const fast = createResult({
			sampleId: 'fast',
			sampleLabel: 'Fast clip',
			timings: { initMs: 100, executeMs: 1_000, finalizeMs: 100, totalMs: 1_200 },
			realtimeFactor: 4.1,
			outputProfile: { ...createResult({}).outputProfile!, sizeBytes: 1_000_000 },
		});

		expect(sortResults([slow, fast], 'total', 'asc').map(result => result.sampleId)).toEqual(['fast', 'slow']);
		expect(sortResults([slow, fast], 'size', 'desc').map(result => result.sampleId)).toEqual(['slow', 'fast']);
		expect(sortResults([slow, fast], 'sample', 'asc').map(result => result.sampleId)).toEqual(['fast', 'slow']);
	});
});

describe('report export', () => {
	test('builds the JSON export payload with target support and notes', () => {
		const browserProfile: BrowserProfile = {
			userAgent: 'Test browser',
			platform: 'MacIntel',
			language: 'en-CA',
			hardwareConcurrency: 8,
			deviceMemoryGb: 16,
			timestamp: '2026-04-05T12:00:00.000Z',
		};
		const targetSupport: TargetSupport = {
			avcEncoder: true,
			aacEncoder: true,
			aacEncoderPath: 'extension',
		};
		const results = [createResult({ aacEncoderPath: 'extension' })];

		const summary = buildRunSummary(
			'bundled',
			321,
			browserProfile,
			TARGET_PROFILE,
			targetSupport,
			results,
			['note one', 'note two'],
		);

		expect(summary.schemaVersion).toBe(1);
		expect(summary.mode).toBe('bundled');
		expect(summary.preloadMs).toBe(321);
		expect(summary.targetSupport.aacEncoderPath).toBe('extension');
		expect(summary.results).toHaveLength(1);
		expect(summary.notes).toEqual(['note one', 'note two']);
	});
});
