import JSZip from "jszip";

/** One file of an export, from inside a zip or chosen on its own. */
export interface ExportFile {
  path: string;
  text: () => Promise<string>;
  blob: () => Promise<Blob>;
}

export function isZip(file: File) {
  return (
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed" ||
    file.name.toLowerCase().endsWith(".zip")
  );
}

/** A dropped folder keeps its folder names on each file. */
function pathOf(file: File): string {
  return "path" in file && typeof file.path === "string"
    ? file.path
    : file.webkitRelativePath || file.name;
}

/**
 * Every app's export opens the same way: the zip as it was sent, the unzipped
 * folder, or the files in it.
 */
export async function openExport(files: File[]): Promise<ExportFile[]> {
  const opened = await Promise.all(
    files.map(async (file): Promise<ExportFile[]> => {
      if (!isZip(file)) {
        return [
          {
            path: pathOf(file),
            text: () => file.text(),
            blob: () => Promise.resolve(file),
          },
        ];
      }
      const zip = await JSZip.loadAsync(file);
      return Object.values(zip.files)
        .filter((entry) => !entry.dir)
        .map((entry) => ({
          path: entry.name,
          text: () => entry.async("text"),
          blob: () => entry.async("blob"),
        }));
    }),
  );
  return opened.flat();
}

/** How the chosen files show on the page while they are read. */
export function describeFiles(files: File[]) {
  const [only] = files;
  return {
    name: files.length === 1 && only ? only.name : `${files.length} files`,
    size: files.reduce((total, file) => total + file.size, 0),
    count: files.length,
  };
}
