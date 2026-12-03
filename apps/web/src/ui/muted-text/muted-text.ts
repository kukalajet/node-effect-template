import { tw, withClasses } from "#/ui/tw";
import type { Html } from "effect/ui/html";

const mutedTextClasses = tw("mt-1 text-muted");

const MutedText = <M>(h: Html.H<M>, className?: string) =>
  h.p.class(withClasses(mutedTextClasses, className));

export { MutedText };
