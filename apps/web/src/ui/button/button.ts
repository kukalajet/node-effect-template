import type { Html } from "effect/ui/html";

import { tw, withClasses } from "../tw/index.ts";

const buttonClasses = tw(
  "cursor-pointer rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-progress disabled:opacity-70",
);

// The page's primary action. Inside a disabled fieldset it shows that the form
// is busy. The caller sets its type and adds its label.
const Button = <M>(h: Html.H<M>, className?: string) =>
  h.button.class(withClasses(buttonClasses, className));

export { Button };
