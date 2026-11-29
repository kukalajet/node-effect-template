import type { Html } from "@effect/ui/html";

import { tw, withClasses } from "../tw/tw.ts";

const cardClasses = tw("rounded-xl border border-line bg-surface");

// A bordered surface that sets content apart from the page. `className` adds
// classes, and wins over the card's own where both set the same property. The
// caller adds its children.
const Card = <M>(h: Html.H<M>, className?: string) =>
  h.div.class(withClasses(cardClasses, className));

export { Card };
