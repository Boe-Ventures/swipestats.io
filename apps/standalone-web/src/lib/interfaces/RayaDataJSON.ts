export interface RayaDailyUsage {
  date: string;
  likes: number;
  passes: number;
  matches: number;
  messagesSent: number;
  /** Epoch seconds of each like. */
  likeTimes?: number[];
}

/** One of the uploader's own messages. Raya leaves out who it went to. */
export interface RayaMessage {
  sent_at: string;
  content: string;
}

export interface RayaPhoto {
  url: string;
  /** Our stored copy with faces blurred, when the uploader sends both. */
  blurredUrl?: string;
}

export interface AnonymizedRayaDataJSON {
  User: {
    birth_date: string;
    gender: string;
    occupation?: string;
    residence_location?: string;
    company?: string;
    status?: string;
    instagram_connected: boolean;
    website_connected: boolean;
    photos: RayaPhoto[];
  };
  Usage: RayaDailyUsage[];
  /** Missing in files saved before December 2026. */
  Messages?: RayaMessage[];
  Summary: {
    likes: number;
    passes: number;
    matches: number;
    messagesSent: number;
    firstActivityAt: string;
    lastActivityAt: string;
  };
}

export interface SwipestatsRayaProfilePayload {
  rayaId: string;
  anonymizedRayaJson: AnonymizedRayaDataJSON;
}

export type RayaArchiveFiles = Record<string, string>;
