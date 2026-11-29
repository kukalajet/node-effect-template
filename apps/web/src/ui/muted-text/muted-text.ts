import type { Html } from "@effect/ui/html";

import { tw, withClasses } from "../tw/tw.ts";

const mutedTextClasses = tw("mt-1 text-muted");

// A paragraph that is secondary to what is around it, such as a lede or a
// "Loading…" status. `className` adds classes, and wins over the paragraph's
// own where both set the same property. The caller adds its text.
const MutedText = <M>(h: Html.H<M>, className?: string) =>
  h.p.class(withClasses(mutedTextClasses, className));

export { MutedText };
