import type { BundledSample, TargetProfile } from './benchmark-types';

export const APP_TITLE = 'Mediabunny Browser Bench';

export const TARGET_PROFILE: TargetProfile = {
	container: 'mp4',
	videoCodec: 'avc',
	audioCodec: 'aac',
	width: 1280,
	height: 720,
	fit: 'contain',
	videoBitrate: 2_500_000,
	audioBitrate: 128_000,
	audioSampleRate: 48_000,
	audioChannels: 2,
};

export const REPORT_NOTES = [
	'Bundled runs exclude initial sample download time from per-result timings.',
	'Uploaded clips are useful for personal comparisons, but bundled clips are the canonical benchmark suite.',
	'Bundled samples are derived benchmark assets, not raw smartphone originals.',
];

export const BUNDLED_SAMPLES: BundledSample[] = [
	{
		id: 'phone-avc-1080p30',
		label: '1080p30 AVC MP4',
		description: 'Compatibility-first phone capture profile with H.264 video and AAC audio.',
		relativePath: 'samples/phone-avc-1080p30.mp4',
		captureProfile: '1920x1080 at 30 fps, AVC/H.264, AAC stereo',
		provenance:
			'Derived from Mediabunny sample footage to emulate a common smartphone compatibility recording mode.',
	},
	{
		id: 'phone-avc-4k30',
		label: '4K30 AVC MP4',
		description: 'Higher-resolution AVC profile representing older or compatibility-oriented 4K capture.',
		relativePath: 'samples/phone-avc-4k30.mp4',
		captureProfile: '3840x2160 at 30 fps, AVC/H.264, AAC stereo',
		provenance:
			'Derived benchmark clip meant to mimic 4K phone recording in AVC compatibility mode.',
	},
	{
		id: 'phone-hevc-1080p30',
		label: '1080p30 HEVC MP4',
		description: 'Storage-saving modern phone recording with HEVC video and AAC audio.',
		relativePath: 'samples/phone-hevc-1080p30.mp4',
		captureProfile: '1920x1080 at 30 fps, HEVC/H.265, AAC stereo',
		provenance:
			'Derived benchmark clip meant to mimic mainstream HEVC phone capture.',
	},
	{
		id: 'phone-hevc-4k30',
		label: '4K30 HEVC MP4',
		description: 'Modern high-resolution phone capture at standard frame rate.',
		relativePath: 'samples/phone-hevc-4k30.mp4',
		captureProfile: '3840x2160 at 30 fps, HEVC/H.265, AAC stereo',
		provenance:
			'Derived benchmark clip meant to mimic a typical 4K HEVC phone recording.',
	},
	{
		id: 'phone-hevc-4k60',
		label: '4K60 HEVC MP4',
		description: 'Premium high-frame-rate phone capture that stresses decode and resize throughput.',
		relativePath: 'samples/phone-hevc-4k60.mp4',
		captureProfile: '3840x2160 at 60 fps, HEVC/H.265, AAC stereo',
		provenance:
			'Derived benchmark clip meant to mimic premium 4K60 phone recording.',
	},
	{
		id: 'phone-hevc-portrait',
		label: 'Portrait HEVC MP4',
		description: 'Vertical phone capture to verify contain-fit downsampling and letterboxing behavior.',
		relativePath: 'samples/phone-hevc-portrait.mp4',
		captureProfile: '1080x1920 at 30 fps, HEVC/H.265, AAC stereo',
		provenance:
			'Derived benchmark clip meant to mimic portrait smartphone recording for short-form social capture.',
	},
];

export const buildBundledSampleUrl = (relativePath: string) => {
	return new URL(relativePath, window.location.href).toString();
};
