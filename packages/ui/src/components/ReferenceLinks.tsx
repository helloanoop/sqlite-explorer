import type { RowReference } from '../lib/references';

interface ReferenceLinksProps {
  links?: RowReference[];
  text: string;
  kind: string;
  title: string;
}

/** The value is the link. Only show destinations inline when a key has several. */
export function ReferenceLinks({ links, text, kind, title }: ReferenceLinksProps) {
  const className = 'value value-' + kind;
  if (!links?.length)
    return (
      <span className={className} title={title}>
        {text}
      </span>
    );

  return (
    <span className={className}>
      {links.length > 1 && text + ' '}
      {links.map((link) => (
        <a
          key={link.id}
          className="row-reference"
          href={link.href}
          aria-label={`Follow foreign key to ${link.label} (${text.slice(0, 100)})`}
          title={`Open related row in ${link.label}\n${title}`}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {links.length > 1 ? link.label : text || '""'}
        </a>
      ))}
    </span>
  );
}
