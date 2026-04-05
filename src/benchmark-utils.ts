import type {
	BenchmarkResult,
	RunSummary,
	SortDirection,
	SortKey,
	TargetSupport,
} from './benchmark-types';

export const formatBytes = (bytes: number | null) => {
	if (bytes === null) {
		return '—';
	}

	if (bytes >= 1024 * 1024) {
		return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
	}

	if (bytes >= 1024) {
		return `${(bytes / 1024).toFixed(1)} KiB`;
	}

	return `${bytes} B`;
};

export const formatBitrate = (bitrate: number) => {
	return `${(bitrate / 1_000_000).toFixed(2)} Mbps`;
};

export const formatDuration = (seconds: number | null) => {
	if (seconds === null) {
		return '—';
	}

	return `${seconds.toFixed(2)} s`;
};

export const formatMilliseconds = (milliseconds: number | null) => {
	if (milliseconds === null) {
		return '—';
	}

	return `${milliseconds.toFixed(0)} ms`;
};

export const formatResolution = (width: number | null, height: number | null) => {
	if (width === null || height === null) {
		return '—';
	}

	return `${width}x${height}`;
};

export const formatFrameRate = (frameRate: number | null) => {
	if (frameRate === null) {
		return '—';
	}

	return `${frameRate.toFixed(1)} fps`;
};

export const formatCodecPair = (videoCodec: string | null, audioCodec: string | null) => {
	if (!videoCodec && !audioCodec) {
		return '—';
	}

	return [videoCodec, audioCodec].filter(Boolean).join(' + ');
};

export const formatMultiplier = (value: number | null) => {
	if (value === null) {
		return '—';
	}

	return `${value.toFixed(2)}x`;
};

export const deriveRealtimeFactor = (durationSeconds: number | null, totalMs: number | null) => {
	if (durationSeconds === null || totalMs === null || totalMs <= 0) {
		return null;
	}

	return durationSeconds / (totalMs / 1000);
};

export const deriveThroughputMiBs = (sizeBytes: number | null, totalMs: number | null) => {
	if (sizeBytes === null || totalMs === null || totalMs <= 0) {
		return null;
	}

	return sizeBytes / (1024 * 1024) / (totalMs / 1000);
};

export const formatThroughput = (value: number | null) => {
	if (value === null) {
		return '—';
	}

	return `${value.toFixed(2)} MiB/s`;
};

export const stringifyError = (error: unknown) => {
	if (error instanceof Error) {
		return error.message;
	}

	return String(error);
};

export const classifyErrorMessage = (message: string) => {
	const normalized = message.toLowerCase();
	if (
		normalized.includes('unsupported')
		|| normalized.includes('cannot decode')
		|| normalized.includes('cannot encode')
		|| normalized.includes('not supported')
		|| normalized.includes('unrecognizable format')
	) {
		return 'unsupported' as const;
	}

	return 'failed' as const;
};

export const escapeHtml = (value: string) => {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll('\'', '&#39;');
};

const compareNumbers = (left: number | null, right: number | null) => {
	if (left === right) {
		return 0;
	}
	if (left === null) {
		return 1;
	}
	if (right === null) {
		return -1;
	}

	return left - right;
};

const compareStrings = (left: string, right: string) => {
	return left.localeCompare(right, undefined, { sensitivity: 'base' });
};

const getSortValues = (result: BenchmarkResult, key: SortKey) => {
	switch (key) {
		case 'sample':
			return { stringValue: result.sampleLabel, numberValue: null };
		case 'status':
			return { stringValue: result.status, numberValue: null };
		case 'input':
			if (
				!result.inputProfile
				|| result.inputProfile.videoWidth === null
				|| result.inputProfile.videoHeight === null
			) {
				return {
					stringValue: '',
					numberValue: null,
				};
			}

			return {
				stringValue: '',
				numberValue: result.inputProfile.videoWidth * result.inputProfile.videoHeight,
			};
		case 'total':
			return { stringValue: '', numberValue: result.timings?.totalMs ?? null };
		case 'speed':
			return { stringValue: '', numberValue: result.realtimeFactor };
		case 'size':
			return { stringValue: '', numberValue: result.outputProfile?.sizeBytes ?? null };
		default:
			return { stringValue: result.sampleLabel, numberValue: null };
	}
};

export const sortResults = (results: BenchmarkResult[], key: SortKey, direction: SortDirection) => {
	const sorted = [...results].sort((left, right) => {
		const leftValues = getSortValues(left, key);
		const rightValues = getSortValues(right, key);

		if (leftValues.numberValue !== null || rightValues.numberValue !== null) {
			return compareNumbers(leftValues.numberValue, rightValues.numberValue);
		}

		return compareStrings(leftValues.stringValue, rightValues.stringValue);
	});

	if (direction === 'desc') {
		sorted.reverse();
	}

	return sorted;
};

export const buildRunSummary = (
	mode: RunSummary['mode'],
	preloadMs: number | null,
	browserProfile: RunSummary['browserProfile'],
	targetProfile: RunSummary['targetProfile'],
	targetSupport: TargetSupport,
	results: BenchmarkResult[],
	notes: string[],
): RunSummary => {
	return {
		schemaVersion: 1,
		mode,
		exportedAt: new Date().toISOString(),
		preloadMs,
		browserProfile,
		targetProfile,
		targetSupport,
		results,
		notes,
	};
};

export const downloadJsonFile = (fileName: string, payload: unknown) => {
	const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
	const objectUrl = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = objectUrl;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(objectUrl);
};
