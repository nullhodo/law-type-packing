import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { downloadBlob } from "../utils/download";

const FRAME_RATE = 60;
const BITRATE = 24_000_000;
const FRAME_DURATION_US = Math.round(1_000_000 / FRAME_RATE);
/** H.264 High 5.2 → High 5.1 → Baseline 5.1 */
const AVC_CODEC_CANDIDATES = ["avc1.640034", "avc1.640033", "avc1.420033"];
const MEDIA_RECORDER_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm",
];

type RecordingMode = "none" | "mp4-muxer" | "mediarecorder";

/**
 * 60fps high-bitrate canvas recorder.
 * Uses WebCodecs + mp4-muxer (H.264 MP4) and falls back to MediaRecorder.
 * Frames are captured explicitly via `captureFrame()` after each draw so the
 * timestamps advance exactly 1/60 s per rendered frame.
 */
export class VideoRecorder {
  private mode: RecordingMode = "none";
  private muxer: Muxer<ArrayBufferTarget> | null = null;
  private encoder: VideoEncoder | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaChunks: Blob[] = [];
  private mediaMimeType = "video/webm";
  private frameCount = 0;
  private encoderFailed = false;

  constructor(private readonly getCanvas: () => HTMLCanvasElement) {}

  get isRecording(): boolean {
    return this.mode !== "none";
  }

  /** エンコーダーが止まり、録画を続けられない状態か */
  get hasFailed(): boolean {
    return this.encoderFailed;
  }

  /** Number of frames encoded so far (video time = frames / 60 s). */
  get capturedFrames(): number {
    return this.frameCount;
  }

  /** Recorded size (H.264 requires even dimensions). */
  getRecordingSize(): { width: number; height: number } {
    const canvas = this.getCanvas();
    return {
      width: Math.floor(canvas.width / 2) * 2,
      height: Math.floor(canvas.height / 2) * 2,
    };
  }

  async start(): Promise<boolean> {
    if (this.isRecording) return false;
    this.frameCount = 0;
    this.encoderFailed = false;
    if (await this.startMp4Muxer()) return true;
    return this.startMediaRecorder();
  }

  private async startMp4Muxer(): Promise<boolean> {
    if (typeof VideoEncoder === "undefined") return false;
    const { width, height } = this.getRecordingSize();

    try {
      let config: VideoEncoderConfig | null = null;
      for (const codec of AVC_CODEC_CANDIDATES) {
        const candidate: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate: BITRATE,
          framerate: FRAME_RATE,
        };
        const support = await VideoEncoder.isConfigSupported(candidate);
        if (support.supported) {
          config = candidate;
          break;
        }
      }
      if (!config) return false;

      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: "avc", width, height },
        fastStart: "in-memory",
      });
      const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (error) => {
          this.encoderFailed = true;
          console.error("[VideoEncoder Error]", error);
        },
      });
      encoder.configure(config);

      this.muxer = muxer;
      this.encoder = encoder;
      this.mode = "mp4-muxer";
      console.log(
        `[mp4-muxer] Recording ${width}x${height} (${config.codec})`,
      );
      return true;
    } catch (error) {
      console.warn("[mp4-muxer] Falling back to MediaRecorder:", error);
      return false;
    }
  }

  private startMediaRecorder(): boolean {
    try {
      const stream = this.getCanvas().captureStream(FRAME_RATE);
      this.mediaMimeType =
        MEDIA_RECORDER_MIME_CANDIDATES.find((mime) =>
          MediaRecorder.isTypeSupported(mime),
        ) ?? "video/webm";
      this.mediaChunks = [];
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: this.mediaMimeType,
        videoBitsPerSecond: BITRATE,
      });
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) this.mediaChunks.push(event.data);
      };
      this.mediaRecorder.start(100);
      this.mode = "mediarecorder";
      return true;
    } catch (error) {
      console.error("[VideoRecorder] Failed to start recording:", error);
      return false;
    }
  }

  /** Encodes the current canvas contents as the next frame. */
  captureFrame(): void {
    if (this.mode === "mediarecorder") {
      // ストリームが自動で録画するので、時刻を進めるために数だけ数える
      this.frameCount++;
      return;
    }
    if (
      this.mode !== "mp4-muxer" ||
      this.encoder?.state !== "configured"
    ) {
      return;
    }
    try {
      const frame = new VideoFrame(this.getCanvas(), {
        timestamp: this.frameCount * FRAME_DURATION_US,
        duration: FRAME_DURATION_US,
      });
      this.encoder.encode(frame, {
        keyFrame: this.frameCount % FRAME_RATE === 0,
      });
      frame.close();
      this.frameCount++;
    } catch (error) {
      console.warn("[VideoRecorder] Frame encode warning:", error);
    }
  }

  /**
   * Stops recording and downloads `${filenameBase}.mp4` (or `.webm`).
   * Returns the saved file name, or null when nothing was saved.
   */
  async stop(filenameBase: string): Promise<string | null> {
    const mode = this.mode;
    this.mode = "none";

    if (mode === "mp4-muxer" && this.encoder && this.muxer) {
      try {
        await this.encoder.flush();
        this.encoder.close();
        this.muxer.finalize();
        const filename = `${filenameBase}.mp4`;
        downloadBlob(
          new Blob([this.muxer.target.buffer], { type: "video/mp4" }),
          filename,
        );
        return filename;
      } catch (error) {
        console.error("[mp4-muxer] Finalize error:", error);
        return null;
      } finally {
        this.encoder = null;
        this.muxer = null;
      }
    }

    if (mode === "mediarecorder" && this.mediaRecorder) {
      const recorder = this.mediaRecorder;
      this.mediaRecorder = null;
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        if (recorder.state === "inactive") resolve();
        else recorder.stop();
      });
      const extension = this.mediaMimeType.includes("mp4")
        ? "mp4"
        : "webm";
      const filename = `${filenameBase}.${extension}`;
      downloadBlob(
        new Blob(this.mediaChunks, { type: this.mediaMimeType }),
        filename,
      );
      this.mediaChunks = [];
      return filename;
    }

    return null;
  }
}
