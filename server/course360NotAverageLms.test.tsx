// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COURSE360_HOME_BANNER_ALT, COURSE360_HOME_BANNER_URL } from '../client/src/config/platformBrand';
const boundary = vi.hoisted(() => ({
  auth: { user: null as null | { name: string; email: string }, loading: false },
  privateQuery: vi.fn(() => { throw Error('Private acquisition forbidden'); }),
  mutation: vi.fn(() => { throw Error('No checkout or customer mutation'); }),
  network: vi.fn(() => { throw Error('Network forbidden'); }),
}));
vi.mock('@/_core/hooks/useAuth', () => ({ useAuth: () => boundary.auth }));
vi.mock('@/lib/trpc', () => ({ trpc: { billing: {
  getCrossToolOffers: { useQuery: boundary.privateQuery },
  createCrossToolCheckout: { useMutation: boundary.mutation },
  getCheckoutDisclosure: { useMutation: boundary.mutation },
} } }));
import LandingPage from '../client/src/pages/LandingPage';
const addition = '        <p data-course360-adline className="text-xl font-bold text-[#147887] leading-relaxed mb-4">Not your average LMS</p>\n';
beforeEach(() => { vi.clearAllMocks(); boundary.auth.user = null; window.history.replaceState({}, '', '/'); vi.stubGlobal('fetch', boundary.network); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); expect(boundary.privateQuery).not.toHaveBeenCalled(); expect(boundary.mutation).not.toHaveBeenCalled(); expect(boundary.network).not.toHaveBeenCalled(); });
describe('Not your average LMS additive marketing', () => {
  it.each(['guest', 'signed-in'])('highlights the ad line without replacing the hero for %s', identity => {
    if (identity === 'signed-in') boundary.auth.user = { name: 'Local Reviewer', email: 'reviewer@example.invalid' };
    const { container } = render(<LandingPage />);
    const hero = container.querySelector<HTMLElement>('#hero')!;
    const line = within(hero).getByText('Not your average LMS');
    expect(container.querySelectorAll('[data-course360-adline]')).toHaveLength(1);
    expect(line.className).toContain('text-xl font-bold text-[#147887]');
    expect(line.className).not.toMatch(/hidden|sr-only/);
    expect(within(hero).getByRole('heading', { level: 1 }).textContent).toBe('Create. Educate.Grow.');
    expect(hero.textContent).toContain('Your Knowledge. Your Business. Your Platform.');
    expect(hero.textContent).toContain('Turn your expertise into an education business with Course360™.');
    expect(within(hero).getByRole('link', { name: 'Explore the LMS' }).getAttribute('href')).toBe('#run-your-school');
    expect(within(hero).getByRole('link', { name: 'Compare LMS Plans' }).getAttribute('href')).toBe('#pricing');
  });
  it('retains supplied artwork, all testimonials, section order, pricing, and separate Quiz discovery', () => {
    const { container } = render(<LandingPage />);
    expect(within(container).getByAltText(COURSE360_HOME_BANNER_ALT).getAttribute('src')).toBe(COURSE360_HOME_BANNER_URL);
    expect([...container.querySelectorAll('section[id]')].map(x => x.id)).toEqual(['hero','run-your-school','who-its-for','features','how-it-works','pricing','build-your-business','quiz-creator']);
    expect(container.querySelectorAll('blockquote')).toHaveLength(3);
    for (const name of ['Dr. Sarah Mitchell','James Okafor','Priya Sharma']) expect(container.textContent).toContain(name);
    for (const amount of ['$39.97','$99.97','$199.97']) expect(container.querySelector('#pricing')?.textContent).toContain(amount);
    expect(container.querySelector('#quiz-creator a')?.getAttribute('href')).toBe('/quiz-creator-pro');
    expect(container.querySelector('a[href="/studio-pro"],a[href="/creator-pro"]')).toBeNull();
  });
  it('reconstructs the exact pre-edit homepage by removing only the one authorized insertion', () => {
    const source = readFileSync(`${process.cwd()}/client/src/pages/LandingPage.tsx`, 'utf8');
    expect(source.split(addition)).toHaveLength(2);
    const original = source.replace(addition, '');
    expect(createHash('sha256').update(original).digest('hex')).toBe('e916e83ed1541b52a89222a48045d8d6b63bd652888d62c9b0d0f6c437073ad7');
  });
});
