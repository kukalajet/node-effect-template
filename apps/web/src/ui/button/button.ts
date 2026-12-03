import { tw, withClasses } from "#/ui/tw";
import type { Html } from "effect/ui/html";

const buttonClasses = tw(
  "cursor-pointer rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-progress disabled:opacity-70",
);

const Button = <M>(h: Html.H<M>, className?: string) =>
  h.button.class(withClasses(buttonClasses, className));

export { Button };
