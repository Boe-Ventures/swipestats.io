/** What the uploader wants done with their photos. Both off sends none. */
export interface PhotoChoice {
  /** Face-blurred copies, which other people can see. */
  blurred: boolean;
  /** The unblurred photos, which only the owner sees. */
  originals: boolean;
}

export function includesPhotos(choice: PhotoChoice) {
  return choice.blurred || choice.originals;
}
