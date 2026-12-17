import { fullSize } from "./useArtwork";
import { type Project } from "./model";
type Bridge = {
  webkit?: {
    messageHandlers?: { savePNG?: { postMessage: (base64: string) => void } };
  };
};
export async function exportPNG(project: Project) {
  const canvas = await fullSize(project);
  const native = (window as Bridge).webkit?.messageHandlers?.savePNG;
  if (native) {
    native.postMessage(canvas.toDataURL("image/png").split(",")[1]);
    return;
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))),
      "image/png",
    ),
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = project.tool.toLowerCase().replace(" ", "-") + ".png";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
