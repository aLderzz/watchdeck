/**
 * Spoiler blur (0.7.0). When "Hide spoilers" is on in Settings, stills and
 * synopses of episodes you haven't watched are blurred. Episode names stay,
 * so you can still find your place. Classes are shared so every place blurs alike.
 */

/** For a still: blurred, and scaled up a little so the blurred edges don't show.
 * One filter replaces another, so this repeats the softening from layout.css. */
export const BLUR_IMAGE = 'scale-110 [filter:blur(12px)_brightness(0.88)_saturate(0.8)]';

/** For a synopsis: blurred and not selectable (copying would reveal it). */
export const BLUR_TEXT = 'blur-[5px] select-none';
