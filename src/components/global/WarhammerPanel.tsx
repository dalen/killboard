import React, {
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from 'react';

type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

type WarhammerPanelProps = HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'article' | 'div';
  heading?: ReactNode;
  headingContent?: ReactNode;
  headingLevel?: HeadingLevel;
  headingClassName?: string;
};

export const WarhammerPanel = ({
  as = 'section',
  heading,
  headingContent,
  headingLevel = 'h2',
  headingClassName = '',
  children,
  className = '',
  ...props
}: WarhammerPanelProps): React.ReactElement => {
  const Panel = as as ElementType;
  const Heading = headingLevel;

  return (
    <Panel {...props} className={`warhammer-window-panel ${className}`.trim()}>
      {heading != null && (
        <div className="warhammer-panel__header">
          <Heading
            className={`warhammer-panel__heading ${headingClassName}`.trim()}
          >
            {heading}
          </Heading>
          {headingContent}
        </div>
      )}
      {children}
    </Panel>
  );
};
