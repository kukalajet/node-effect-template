import type { Html } from "@effect/ui/html";

import { tw, withClasses } from "../tw/tw.ts";

const noticeClasses = tw("text-sm text-danger");

// A short error message in an alert, so a screen reader reads it out wherever
// focus is. `className` adds classes, and wins over the notice's own where both
// set the same property. The caller adds its text.
const Notice = <M>(h: Html.H<M>, className?: string) =>
  h.p.class(withClasses(noticeClasses, className)).attr("role", "alert");

export { Notice };
