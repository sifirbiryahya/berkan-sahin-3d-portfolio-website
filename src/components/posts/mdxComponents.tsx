import type { Route } from "next";
import Link from "next/link";
import type { MDXRemoteProps } from "next-mdx-remote/rsc";
import type { ComponentPropsWithoutRef } from "react";

import { cx } from "@/lib/cx";

type MdxComponents = NonNullable<MDXRemoteProps["components"]>;

const LINK_STYLES =
  "font-medium text-link underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm";

/** Internal links use next/link (no prefetch: it would fetch the 3D chunk); others open safely. */
function MdxLink({ href = "", className, children, ...rest }: ComponentPropsWithoutRef<"a">) {
  if (href.startsWith("/") && !href.startsWith("//")) {
    // MDX links are free-form strings, so they cannot satisfy typedRoutes at compile time.
    return (
      <Link
        {...(rest.title ? { title: rest.title } : {})}
        {...(rest["aria-label"] ? { "aria-label": rest["aria-label"] } : {})}
        href={href as Route}
        prefetch={false}
        className={cx(LINK_STYLES, className)}
      >
        {children}
      </Link>
    );
  }

  // Any other scheme (javascript:, data:, ...) is not a link we want: show the text only.
  if (!/^(https?:\/\/|mailto:|tel:|#)/i.test(href)) return <span>{children}</span>;

  const isExternal = /^https?:\/\//i.test(href);
  return (
    <a
      {...rest}
      href={href}
      className={cx(LINK_STYLES, className)}
      {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

/**
 * Typography for post bodies. MDX never injects raw HTML here: every element is mapped to a
 * component, and the content is local to the repository (docs/PLAN.md section 4.5).
 */
export const mdxComponents: MdxComponents = {
  h2: ({ children, ...props }) => (
    <h2 {...props} className="mt-10 mb-3 font-serif text-2xl font-semibold text-foreground">
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3 {...props} className="mt-8 mb-2 font-serif text-xl font-semibold text-foreground">
      {children}
    </h3>
  ),
  p: (props) => <p {...props} className="my-4 leading-8 text-foreground" />,
  ul: (props) => <ul {...props} className="my-4 list-disc space-y-2 pl-6 text-foreground" />,
  ol: (props) => <ol {...props} className="my-4 list-decimal space-y-2 pl-6 text-foreground" />,
  li: (props) => <li {...props} className="leading-7 marker:text-secondary" />,
  blockquote: (props) => (
    <blockquote
      {...props}
      className="my-6 border-l-4 border-secondary pl-4 font-serif text-lg text-foreground italic"
    />
  ),
  a: MdxLink,
  strong: (props) => <strong {...props} className="font-semibold text-foreground" />,
  code: (props) => (
    <code {...props} className="rounded-sm bg-surface-raised px-1.5 py-0.5 text-[0.9em]" />
  ),
  pre: (props) => (
    <pre
      {...props}
      className="my-6 overflow-x-auto rounded-lg border border-border bg-surface p-4 text-sm"
    />
  ),
  hr: () => <hr className="my-8 border-border" />,
};
