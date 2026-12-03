import { MutedText } from "#ui/muted-text";
import { tw, withClasses } from "#ui/tw";
import type { Html } from "effect/ui/html";

const pageClasses = tw("mx-auto grid max-w-176 gap-6 px-4 py-12");

// A page's main landmark: one centered column.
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
