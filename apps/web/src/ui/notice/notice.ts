import { tw, withClasses } from "#/ui/tw";
import type { Html } from "effect/ui/html";

const noticeClasses = tw("text-sm text-danger");

const Notice = <M>(h: Html.H<M>, className?: string) =>
  h.p.class(withClasses(noticeClasses, className)).attr("role", "alert");

export { Notice };
