import { twMerge } from "tailwind-merge";

// Marks a string of Tailwind classes: `pnpm fix` sorts the classes in a `tw`
// call, and the Tailwind editor extension completes and previews them. It
// returns the string as it is.
const tw = (classes: string) => classes;

// A component's own classes with the ones its caller adds. Where two set the
// same property, such as `px-4` and `px-8`, the caller's wins, whichever comes
// first in the stylesheet.
const withClasses = (own: string, added: string | undefined) =>
  twMerge(own, added);

export { tw, withClasses };
