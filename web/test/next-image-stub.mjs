// Minimal next/image stub for server-rendering React components in `node --test`.
import { createElement } from "react";

export default function NextImageStub({ src, alt, width, height, className }) {
  const resolvedSrc = typeof src === "string" ? src : (src?.src ?? "");
  return createElement("img", { src: resolvedSrc, alt, width, height, className });
}
