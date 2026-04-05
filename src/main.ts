import './styles.css';
import { APP_TITLE, BUNDLED_SAMPLES, REPORT_NOTES, TARGET_PROFILE } from './benchmark-config';
import {
	benchmarkBundledSample,
	benchmarkUploadedFile,
	detectBrowserProfile,
	getTargetSupport,
	preloadBundledSources,
} from './benchmark-runner';
import type {
	BenchmarkMode,
	BenchmarkResult,
	BrowserProfile,
	RunSummary,
	SortDirection,
	SortKey,
	TargetSupport,
} from './benchmark-types';
import {
	buildRunSummary,
	downloadJsonFile,
	escapeHtml,
	formatBitrate,
	formatBytes,
	formatCodecPair,
	formatDuration,
	formatFrameRate,
	formatMilliseconds,
	formatMultiplier,
	formatResolution,
	formatThroughput,
	sortResults,
} from './benchmark-utils';

type AppState = {
	browserProfile: BrowserProfile;
	targetSupport: TargetSupport | null;
	results: BenchmarkResult[];
	selectedFiles: File[];
	running: boolean;
	mode: BenchmarkMode;
	sortKey: SortKey;
	sortDirection: SortDirection;
	preloadMs: number | null;
	lastRunSummary: RunSummary | null;
	statusMessage: string;
};

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
	throw new Error('Expected #app root element.');
}

app.innerHTML = `
	<div class="app-shell">
		<header class="hero">
			<div class="hero-copy">
				<p class="eyebrow">Smartphone downsample benchmark</p>
				<h1>${APP_TITLE}</h1>
				<p class="hero-description">
					Benchmark Mediabunny in the browser by normalizing common phone-style recordings to
					<strong>1280x720 AVC MP4</strong> at a fixed video bitrate and AAC stereo audio target.
				</p>
			</div>
			<div class="hero-card card">
				<p class="card-label">Standardized output</p>
				<ul class="target-list">
					<li>MP4 container</li>
					<li>${TARGET_PROFILE.videoCodec.toUpperCase()} @ ${formatBitrate(TARGET_PROFILE.videoBitrate)}</li>
					<li>${TARGET_PROFILE.audioCodec.toUpperCase()} stereo @ ${(TARGET_PROFILE.audioBitrate / 1000).toFixed(0)} kbps</li>
					<li>${TARGET_PROFILE.width}x${TARGET_PROFILE.height} ${TARGET_PROFILE.fit}</li>
				</ul>
			</div>
		</header>

		<section class="grid-top">
			<div class="card">
				<div class="section-heading">
					<h2>Browser profile</h2>
					<p id="status-pill" class="status-pill">Loading capabilities…</p>
				</div>
				<div id="browser-profile" class="profile-grid"></div>
			</div>

			<div class="card">
				<div class="section-heading">
					<h2>Benchmark notes</h2>
					<p class="section-subtitle">What the reported timings do and do not include.</p>
				</div>
				<ul class="note-list">
					${REPORT_NOTES.map(note => `<li>${escapeHtml(note)}</li>`).join('')}
				</ul>
			</div>
		</section>

		<section class="grid-main">
			<div class="card">
				<div class="section-heading">
					<div>
						<h2>Bundled smartphone suite</h2>
						<p class="section-subtitle">Comparable benchmark runs using a fixed corpus of phone-like clips.</p>
					</div>
					<button id="run-all-button" class="primary-button">Run all bundled clips</button>
				</div>
				<div id="bundled-samples" class="sample-grid"></div>
			</div>

			<div class="card">
				<div class="section-heading">
					<div>
						<h2>Upload your own clip</h2>
						<p class="section-subtitle">Use the same normalized output target for ad hoc personal comparisons.</p>
					</div>
				</div>
				<label class="upload-dropzone">
					<input id="upload-input" type="file" accept="video/*,.mp4,.mov,.m4v,.webm" multiple />
					<span>Choose one or more phone videos</span>
					<small>Canonical comparisons should still use the bundled suite.</small>
				</label>
				<div id="upload-list" class="upload-list empty-state">No files selected.</div>
				<div class="button-row">
					<button id="run-upload-button" class="secondary-button">Run uploaded clips</button>
					<button id="clear-results-button" class="ghost-button">Clear results</button>
					<button id="export-button" class="ghost-button" disabled>Export latest JSON</button>
				</div>
			</div>
		</section>

		<section class="card">
			<div class="section-heading">
				<div>
					<h2>Results</h2>
					<p id="status-message" class="section-subtitle">Ready for a benchmark run.</p>
				</div>
				<div class="legend">
					<span class="legend-chip chip-success">success</span>
					<span class="legend-chip chip-warning">unsupported</span>
					<span class="legend-chip chip-error">failed</span>
				</div>
			</div>
			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							<th data-sort-key="sample">Sample</th>
							<th data-sort-key="input">Input</th>
							<th data-sort-key="status">Status</th>
							<th data-sort-key="total">Timing</th>
							<th data-sort-key="speed">Speed</th>
							<th data-sort-key="size">Output</th>
						</tr>
					</thead>
					<tbody id="results-body">
						<tr>
							<td colspan="6" class="empty-state">Run the bundled suite or upload a clip to start benchmarking.</td>
						</tr>
					</tbody>
				</table>
			</div>
		</section>
	</div>
`;

const browserProfileElement = document.querySelector<HTMLDivElement>('#browser-profile');
const bundledSamplesElement = document.querySelector<HTMLDivElement>('#bundled-samples');
const uploadInput = document.querySelector<HTMLInputElement>('#upload-input');
const uploadListElement = document.querySelector<HTMLDivElement>('#upload-list');
const runAllButton = document.querySelector<HTMLButtonElement>('#run-all-button');
const runUploadButton = document.querySelector<HTMLButtonElement>('#run-upload-button');
const clearResultsButton = document.querySelector<HTMLButtonElement>('#clear-results-button');
const exportButton = document.querySelector<HTMLButtonElement>('#export-button');
const resultsBody = document.querySelector<HTMLTableSectionElement>('#results-body');
const statusMessageElement = document.querySelector<HTMLParagraphElement>('#status-message');
const statusPillElement = document.querySelector<HTMLParagraphElement>('#status-pill');

if (
	!browserProfileElement
	|| !bundledSamplesElement
	|| !uploadInput
	|| !uploadListElement
	|| !runAllButton
	|| !runUploadButton
	|| !clearResultsButton
	|| !exportButton
	|| !resultsBody
	|| !statusMessageElement
	|| !statusPillElement
) {
	throw new Error('Failed to initialize benchmark UI.');
}

const state: AppState = {
	browserProfile: detectBrowserProfile(),
	targetSupport: null,
	results: [],
	selectedFiles: [],
	running: false,
	mode: 'bundled',
	sortKey: 'sample',
	sortDirection: 'asc',
	preloadMs: null,
	lastRunSummary: null,
	statusMessage: 'Ready for a benchmark run.',
};

const updateStatus = (message: string) => {
	state.statusMessage = message;
	statusMessageElement.textContent = message;
};

const renderBrowserProfile = () => {
	const support = state.targetSupport;
	const rows = [
		['User agent', state.browserProfile.userAgent],
		['Platform', state.browserProfile.platform],
		['Language', state.browserProfile.language],
		['Hardware threads', state.browserProfile.hardwareConcurrency?.toString() ?? '—'],
		['Device memory', state.browserProfile.deviceMemoryGb === null ? '—' : `${state.browserProfile.deviceMemoryGb} GB`],
		['AVC output support', support === null ? 'Checking…' : support.avcEncoder ? 'Available' : 'Unavailable'],
		['AAC output path', support === null ? 'Checking…' : support.aacEncoderPath],
	];

	browserProfileElement.innerHTML = rows.map(([label, value]) => {
		return `
			<div class="profile-row">
				<span>${escapeHtml(label)}</span>
				<strong>${escapeHtml(value)}</strong>
			</div>
		`;
	}).join('');

	if (support === null) {
		statusPillElement.textContent = 'Loading capabilities…';
		statusPillElement.className = 'status-pill';
		return;
	}

	if (support.avcEncoder && support.aacEncoder) {
		statusPillElement.textContent = `Target ready (${support.aacEncoderPath} AAC)`;
		statusPillElement.className = 'status-pill ok';
		return;
	}

	statusPillElement.textContent = 'Target not fully supported';
	statusPillElement.className = 'status-pill warning';
};

const renderBundledSamples = () => {
	bundledSamplesElement.innerHTML = BUNDLED_SAMPLES.map(sample => {
		return `
			<article class="sample-card">
				<div>
					<p class="sample-title">${escapeHtml(sample.label)}</p>
					<p class="sample-description">${escapeHtml(sample.description)}</p>
				</div>
				<div class="sample-meta">
					<span>${escapeHtml(sample.captureProfile)}</span>
					<small>${escapeHtml(sample.provenance)}</small>
				</div>
				<button
					class="secondary-button sample-run-button"
					data-sample-id="${escapeHtml(sample.id)}"
					${state.running ? 'disabled' : ''}
				>
					Run this clip
				</button>
			</article>
		`;
	}).join('');
};

const renderUploadSelection = () => {
	if (state.selectedFiles.length === 0) {
		uploadListElement.className = 'upload-list empty-state';
		uploadListElement.textContent = 'No files selected.';
		return;
	}

	uploadListElement.className = 'upload-list';
	uploadListElement.innerHTML = state.selectedFiles.map(file => {
		return `
			<div class="upload-item">
				<strong>${escapeHtml(file.name)}</strong>
				<span>${formatBytes(file.size)}</span>
			</div>
		`;
	}).join('');
};

const renderResults = () => {
	if (state.results.length === 0) {
		resultsBody.innerHTML = `
			<tr>
				<td colspan="6" class="empty-state">Run the bundled suite or upload a clip to start benchmarking.</td>
			</tr>
		`;
		return;
	}

	const sortedResults = sortResults(state.results, state.sortKey, state.sortDirection);
	resultsBody.innerHTML = sortedResults.map(result => {
		const statusClass = result.status === 'success'
			? 'chip-success'
			: result.status === 'unsupported'
				? 'chip-warning'
				: result.status === 'failed'
					? 'chip-error'
					: 'chip-neutral';

		const timingSummary = result.timings
			? `
				<div>${formatMilliseconds(result.timings.totalMs)}</div>
				<small>init ${formatMilliseconds(result.timings.initMs)} · execute ${formatMilliseconds(result.timings.executeMs)} · finalize ${formatMilliseconds(result.timings.finalizeMs)}</small>
			`
			: `<div>—</div>`;

		const outputSummary = result.outputProfile
			? `
				<div>${formatBytes(result.outputProfile.sizeBytes)}</div>
				<small>${formatResolution(result.outputProfile.videoWidth, result.outputProfile.videoHeight)} · ${formatCodecPair(result.outputProfile.videoCodec, result.outputProfile.audioCodec)}</small>
			`
			: `<div>—</div><small>${escapeHtml(result.errorMessage ?? 'No output generated.')}</small>`;

		const inputSummary = result.inputProfile
			? `
				<div>${formatResolution(result.inputProfile.videoWidth, result.inputProfile.videoHeight)} · ${formatFrameRate(result.inputProfile.frameRate)}</div>
				<small>${formatCodecPair(result.inputProfile.videoCodec, result.inputProfile.audioCodec)} · ${formatDuration(result.inputProfile.durationSeconds)}</small>
			`
			: '<div>Awaiting inspection…</div>';

		const statusText = result.status === 'running'
			? `running ${(result.progress * 100).toFixed(0)}%`
			: result.status;

		return `
			<tr>
				<td>
					<div class="table-primary">${escapeHtml(result.sampleLabel)}</div>
					<small>${result.mode === 'bundled' ? 'bundled benchmark clip' : 'uploaded clip'} · AAC path ${escapeHtml(result.aacEncoderPath)}</small>
				</td>
				<td>${inputSummary}</td>
				<td>
					<span class="status-chip ${statusClass}">${escapeHtml(statusText)}</span>
					${result.errorMessage ? `<small>${escapeHtml(result.errorMessage)}</small>` : ''}
				</td>
				<td>${timingSummary}</td>
				<td>
					<div>${formatMultiplier(result.realtimeFactor)}</div>
					<small>${formatThroughput(result.throughputMiBs)}</small>
				</td>
				<td>${outputSummary}</td>
			</tr>
		`;
	}).join('');
};

const renderControls = () => {
	runAllButton.disabled = state.running;
	runUploadButton.disabled = state.running || state.selectedFiles.length === 0;
	clearResultsButton.disabled = state.running || state.results.length === 0;
	exportButton.disabled = state.lastRunSummary === null;
};

const renderAll = () => {
	renderBrowserProfile();
	renderBundledSamples();
	renderUploadSelection();
	renderResults();
	renderControls();
	updateStatus(state.statusMessage);
};

const startResultsRun = (mode: BenchmarkMode, sampleLabels: string[]) => {
	state.mode = mode;
	state.results = sampleLabels.map(sampleLabel => {
		return {
			sampleId: sampleLabel,
			sampleLabel,
			mode,
			status: 'running',
			progress: 0,
			startedAt: new Date().toISOString(),
			finishedAt: null,
			inputProfile: null,
			outputProfile: null,
			timings: null,
			realtimeFactor: null,
			throughputMiBs: null,
			errorMessage: null,
			aacEncoderPath: state.targetSupport?.aacEncoderPath ?? 'unavailable',
		};
	});
	state.lastRunSummary = null;
	state.preloadMs = null;
	renderResults();
	renderControls();
};

const replaceResult = (sampleLabel: string, result: BenchmarkResult) => {
	const resultIndex = state.results.findIndex(entry => entry.sampleLabel === sampleLabel);
	if (resultIndex === -1) {
		state.results.push(result);
	} else {
		state.results.splice(resultIndex, 1, result);
	}

	renderResults();
};

const updateRunningProgress = (sampleLabel: string, progress: number) => {
	const result = state.results.find(entry => entry.sampleLabel === sampleLabel);
	if (!result || result.status !== 'running') {
		return;
	}

	result.progress = progress;
	renderResults();
};

const finalizeRunSummary = (mode: BenchmarkMode, results: BenchmarkResult[]) => {
	if (!state.targetSupport) {
		return;
	}

	state.lastRunSummary = buildRunSummary(
		mode,
		state.preloadMs,
		state.browserProfile,
		TARGET_PROFILE,
		state.targetSupport,
		results,
		REPORT_NOTES,
	);
	renderControls();
};

const runBundledSamples = async (sampleIds: string[]) => {
	state.running = true;
	startResultsRun('bundled', BUNDLED_SAMPLES.filter(sample => sampleIds.includes(sample.id)).map(sample => sample.label));
	updateStatus('Checking bundled benchmark target support…');
	renderControls();

	try {
		state.targetSupport = await getTargetSupport();
		renderBrowserProfile();

		const selectedSamples = BUNDLED_SAMPLES.filter(sample => sampleIds.includes(sample.id));
		updateStatus(`Preloading ${selectedSamples.length} bundled sample${selectedSamples.length === 1 ? '' : 's'}…`);

		const preloaded = await preloadBundledSources(selectedSamples, (loaded, total) => {
			updateStatus(`Preloading bundled samples… ${loaded}/${total}`);
		});
		state.preloadMs = preloaded.preloadMs;

		for (const sample of selectedSamples) {
			updateStatus(`Benchmarking ${sample.label}…`);
			const sourceBuffer = preloaded.buffers.get(sample.id);
			if (!sourceBuffer) {
				throw new Error(`Missing preloaded data for ${sample.label}.`);
			}

			const result = await benchmarkBundledSample(sample, sourceBuffer, progress => {
				updateRunningProgress(sample.label, progress);
			});
			replaceResult(sample.label, result);
		}

		updateStatus(`Completed ${selectedSamples.length} bundled benchmark run${selectedSamples.length === 1 ? '' : 's'}.`);
		finalizeRunSummary('bundled', state.results);
	} catch (error) {
		updateStatus(`Bundled run failed: ${escapeHtml(String(error))}`);
	} finally {
		state.running = false;
		renderControls();
	}
};

const runUploadedSamples = async () => {
	state.running = true;
	const selectedFiles = [...state.selectedFiles];
	startResultsRun('upload', selectedFiles.map(file => file.name));
	updateStatus('Checking upload benchmark target support…');
	renderControls();

	try {
		state.targetSupport = await getTargetSupport();
		renderBrowserProfile();

		for (const file of selectedFiles) {
			updateStatus(`Benchmarking upload ${file.name}…`);
			const result = await benchmarkUploadedFile(file, progress => {
				updateRunningProgress(file.name, progress);
			});
			replaceResult(file.name, result);
		}

		updateStatus(`Completed ${selectedFiles.length} uploaded benchmark run${selectedFiles.length === 1 ? '' : 's'}.`);
		finalizeRunSummary('upload', state.results);
	} catch (error) {
		updateStatus(`Upload run failed: ${String(error)}`);
	} finally {
		state.running = false;
		renderControls();
	}
};

uploadInput.addEventListener('change', event => {
	const target = event.currentTarget as HTMLInputElement;
	state.selectedFiles = [...(target.files ?? [])];
	renderUploadSelection();
	renderControls();
});

runAllButton.addEventListener('click', () => {
	void runBundledSamples(BUNDLED_SAMPLES.map(sample => sample.id));
});

runUploadButton.addEventListener('click', () => {
	if (state.selectedFiles.length === 0) {
		return;
	}

	void runUploadedSamples();
});

clearResultsButton.addEventListener('click', () => {
	state.results = [];
	state.lastRunSummary = null;
	state.preloadMs = null;
	updateStatus('Results cleared.');
	renderResults();
	renderControls();
});

exportButton.addEventListener('click', () => {
	if (!state.lastRunSummary) {
		return;
	}

	const timestamp = new Date().toISOString().replaceAll(':', '-');
	downloadJsonFile(`mediabunny-browser-bench-${timestamp}.json`, state.lastRunSummary);
});

bundledSamplesElement.addEventListener('click', event => {
	const target = event.target as HTMLElement;
	const button = target.closest<HTMLButtonElement>('[data-sample-id]');
	if (!button || state.running) {
		return;
	}

	const sampleId = button.dataset.sampleId;
	if (!sampleId) {
		return;
	}

	void runBundledSamples([sampleId]);
});

document.querySelectorAll<HTMLTableCellElement>('th[data-sort-key]').forEach(header => {
	header.addEventListener('click', () => {
		const sortKey = header.dataset.sortKey as SortKey | undefined;
		if (!sortKey) {
			return;
		}

		if (state.sortKey === sortKey) {
			state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
		} else {
			state.sortKey = sortKey;
			state.sortDirection = 'asc';
		}

		renderResults();
	});
});

const bootstrap = async () => {
	renderAll();
	state.targetSupport = await getTargetSupport();
	renderBrowserProfile();
	renderControls();
};

void bootstrap();
