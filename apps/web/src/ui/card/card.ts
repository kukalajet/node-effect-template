import { tw, withClasses } from "#/ui/tw";
import type { Html } from "effect/ui/html";

const cardClasses = tw("rounded-xl border border-line bg-surface");

const Card = <M>(h: Html.H<M>, className?: string) =>
  h.div.class(withClasses(cardClasses, className));

export { Card };
