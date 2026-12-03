import { twMerge } from "tailwind-merge";

// Returns its argument: it marks a class list for `pnpm fix` to sort and for
// editors to complete.
const tw = (classes: string) => classes;

// Where both set a property, as `px-4` and `px-8` do, the caller's wins.
const withClasses = (own: string, added: string | undefined) =>
  twMerge(own, added);

export { tw, withClasses };
