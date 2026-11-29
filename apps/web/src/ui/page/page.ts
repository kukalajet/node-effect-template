import type { Html } from "@effect/ui/html";

import { MutedText } from "../muted-text/muted-text.ts";
import { tw, withClasses } from "../tw/tw.ts";

const pageClasses = tw("mx-auto grid max-w-176 gap-6 px-4 py-12");

// A page's main landmark: one centered column. `className` adds classes, and
// wins over the page's own where both set the same property. The caller adds
// its children.
const Page = <M>(h: Html.H<M>, className?: string) =>
  h.main.class(withClasses(pageClasses, className));

// A page's title, and the sentence under it that says what the page is for.
const PageHeader = <M>(
  h: Html.H<M>,
  options: { readonly title: string; readonly lede: string },
) =>
  h.header.children(
    h.h1.class(tw("text-[1.75rem] font-bold")).children(options.title),
    MutedText(h).children(options.lede),
  );

export { Page, PageHeader };
