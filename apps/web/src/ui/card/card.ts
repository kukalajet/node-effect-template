import type { Html } from "effect/ui/html";

import { tw, withClasses } from "../tw/index.ts";

const cardClasses = tw("rounded-xl border border-line bg-surface");

const Card = <M>(h: Html.H<M>, className?: string) =>
  h.div.class(withClasses(cardClasses, className));

export { Card };
