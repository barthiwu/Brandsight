// Browser-only: samples still frames from a video the user picked, so the
// video itself never has to be uploaded or processed on the server. Frames
// come back as JPEG blobs ready to upload as "video_frame" assets.
import { DEFAULT_FRAME_COUNT, MAX_VIDEO_SECONDS, formatTimestamp, pickFrameTimes } from "./assetKinds";

export interface ExtractedFrame {
  blob: Blob;
  /** Position in the video, in seconds. */
  seconds: number;
}

const LOAD_TIMEOUT_MS = 20_000;
const SEEK_TIMEOUT_MS = 10_000;
const UNREADABLE = "Your browser couldn't read this video. Try an MP4 (H.264) or WebM file.";

function once(video: HTMLVideoElement, event: "loadedmetadata" | "seeked", timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => cleanup(() => reject(new Error(UNREADABLE))), timeoutMs);
    const onEvent = () => cleanup(resolve);
    const onError = () => cleanup(() => reject(new Error(UNREADABLE)));
    function cleanup(done: () => void) {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener("error", onError);
      done();
    }
    video.addEventListener(event, onEvent);
    video.addEventListener("error", onError);
  });
}

export async function extractVideoFrames(
  file: File,
  count: number = DEFAULT_FRAME_COUNT,
  maxWidth = 1024
): Promise<ExtractedFrame[]> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await once(video, "loadedmetadata", LOAD_TIMEOUT_MS);

    const { duration, videoWidth, videoHeight } = video;
    if (!Number.isFinite(duration) || duration <= 0 || !videoWidth || !videoHeight) throw new Error(UNREADABLE);
    // A length cap keeps one huge file from tying up the browser and the audit.
    if (duration > MAX_VIDEO_SECONDS + 1) {
      throw new Error(
        `That video is ${formatTimestamp(duration)} long. Videos can be at most ${formatTimestamp(MAX_VIDEO_SECONDS)}. Trim it or pick a shorter one.`
      );
    }

    const scale = Math.min(1, maxWidth / videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(videoWidth * scale);
    canvas.height = Math.round(videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(UNREADABLE);

    const frames: ExtractedFrame[] = [];
    for (const seconds of pickFrameTimes(duration, count)) {
      const seeked = once(video, "seeked", SEEK_TIMEOUT_MS);
      video.currentTime = seconds;
      await seeked;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob) throw new Error(UNREADABLE);
      frames.push({ blob, seconds });
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
