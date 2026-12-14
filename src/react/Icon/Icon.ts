import { createElement, type ComponentPropsWithoutRef, type ReactElement } from 'react';

export interface IIconProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children' | 'dangerouslySetInnerHTML'> {
    iconName: string;
    codepoints: Readonly<Record<string, number>>;
    fontFamily: string;
}

export const Icon = ({ iconName, codepoints, fontFamily, style, role, 'aria-hidden': ariaHidden, ...props }: IIconProps): ReactElement | null => {
    if (!Object.prototype.hasOwnProperty.call(codepoints, iconName)) {
        return null;
    }

    const hasLabel = Boolean(props['aria-label'] || props['aria-labelledby']);
    return createElement('span', {
        ...props,
        role: role ?? (hasLabel ? 'img' : undefined),
        'aria-hidden': ariaHidden ?? (hasLabel ? undefined : true),
        style: {
            display: 'inline-block',
            lineHeight: 1,
            ...style,
            fontFamily,
            fontStyle: 'normal',
            fontWeight: 'normal'
        }
    }, String.fromCodePoint(codepoints[iconName]));
};
