// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App.tsx'

vi.mock('./data/loadCatalog.ts', async () => {
  const { sampleCatalog } = await import('./test/sampleCatalog.ts')
  return { loadCatalog: () => Promise.resolve(sampleCatalog) }
})

async function renderApp() {
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('searchbox', { name: 'Search skills' })
  return user
}

const skillsPane = () => within(screen.getByRole('region', { name: 'Skills' }))
const detailPane = () => within(screen.getByRole('region', { name: 'Skill details' }))
const categories = () => within(screen.getByRole('navigation', { name: 'Filter by category' }))

describe('Agent Skills Catalog', () => {
  it('shows a loading message, then the catalog with the best skill selected', async () => {
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading the catalog')
    await screen.findByRole('searchbox', { name: 'Search skills' })

    expect(screen.getByPlaceholderText('Search 5 skills by name, task or publisher')).toBeInTheDocument()
    expect(skillsPane().getByRole('heading', { level: 2, name: '5 skills' })).toBeInTheDocument()
    // Default selection is the most installed skill overall.
    expect(detailPane().getByRole('heading', { level: 2, name: 'Find Skills' })).toBeInTheDocument()
    expect(detailPane().getByText('4,100,000 installs')).toBeInTheDocument()
    expect(detailPane().getByText('1 step · 1 decision')).toBeInTheDocument()
  })

  it('lists skills in category groups with install counts and listing counts', async () => {
    await renderApp()
    const documents = skillsPane().getByRole('region', { name: 'Documents & Office' })
    const rows = within(documents).getAllByRole('button')
    expect(rows[0]).toHaveTextContent('PPTX')
    expect(rows[0]).toHaveTextContent('246K')
    expect(rows[1]).toHaveTextContent('DOCX')
  })

  it('filters by search text and clears it with Escape', async () => {
    const user = await renderApp()
    const search = screen.getByRole('searchbox', { name: 'Search skills' })
    await user.type(search, 'react')
    expect(await skillsPane().findByRole('heading', { level: 2, name: '1 skill' })).toBeInTheDocument()
    expect(skillsPane().getByRole('button', { name: /React Patterns/ })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(search).toHaveValue('')
    expect(await skillsPane().findByRole('heading', { level: 2, name: '5 skills' })).toBeInTheDocument()
  })

  it('filters by category and resets with All skills', async () => {
    const user = await renderApp()
    await user.click(categories().getByRole('button', { name: /Documents & Office/ }))
    expect(await skillsPane().findByRole('heading', { level: 2, name: '2 skills' })).toBeInTheDocument()
    expect(categories().getByRole('button', { name: /Documents & Office/ })).toHaveAttribute('aria-pressed', 'true')

    await user.click(categories().getByRole('button', { name: /All skills/ }))
    expect(await skillsPane().findByRole('heading', { level: 2, name: '5 skills' })).toBeInTheDocument()
  })

  it('shows the details of a clicked skill and marks the row as selected', async () => {
    const user = await renderApp()
    const row = skillsPane().getByRole('button', { name: /React Patterns/ })
    await user.click(row)
    expect(row).toHaveAttribute('aria-pressed', 'true')
    expect(detailPane().getByRole('heading', { level: 2, name: 'React Patterns' })).toBeInTheDocument()
    expect(detailPane().getByText('npx skills add acme/skills --skill react-patterns')).toBeInTheDocument()
    expect(detailPane().queryByRole('heading', { name: 'Workflow' })).not.toBeInTheDocument()
  })

  it('moves the selection with the arrow keys', async () => {
    const user = await renderApp()
    const first = skillsPane().getByRole('button', { name: /PPTX/ })
    first.focus()
    await user.keyboard('{ArrowDown}')
    expect(skillsPane().getByRole('button', { name: /DOCX/ })).toHaveAttribute('aria-pressed', 'true')
    expect(detailPane().getByRole('heading', { level: 2, name: 'DOCX' })).toBeInTheDocument()
  })

  it('copies the install command', async () => {
    const user = await renderApp()
    await user.click(detailPane().getByRole('button', { name: /Copy/ }))
    expect(await navigator.clipboard.readText()).toBe('npx skills add vercel-labs/skills --skill find-skills')
    expect(detailPane().getByRole('button', { name: /Copied/ })).toBeInTheDocument()
  })

  it('reverses the sort direction', async () => {
    const user = await renderApp()
    const toggle = screen.getByRole('button', { name: /Sorted descending/ })
    await user.click(toggle)
    expect(screen.getByRole('button', { name: /Sorted ascending/ })).toBeInTheDocument()
  })

  it('ranks by best match in a flat list while searching and restores the defaults afterwards', async () => {
    const user = await renderApp()
    const sort = screen.getByRole('combobox', { name: 'Sort skills by' })
    const group = screen.getByRole('combobox', { name: 'Group skills by' })
    expect(sort).toHaveTextContent('Most installed')
    expect(group).toHaveTextContent('Category')

    await user.type(screen.getByRole('searchbox', { name: 'Search skills' }), 'react')
    expect(sort).toHaveTextContent('Best match')
    expect(group).toHaveTextContent('None')
    expect(skillsPane().queryByRole('heading', { level: 2, name: /Frontend & Web/ })).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(sort).toHaveTextContent('Most installed')
    expect(group).toHaveTextContent('Category')
    expect(skillsPane().getByRole('region', { name: 'Documents & Office' })).toBeInTheDocument()
  })

  it('offers to clear filters when nothing matches', async () => {
    const user = await renderApp()
    await user.type(screen.getByRole('searchbox', { name: 'Search skills' }), 'zzzzzz')
    expect(await screen.findByText('No skills match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await skillsPane().findByRole('heading', { level: 2, name: '5 skills' })).toBeInTheDocument()
  })

  it('filters by creator with the searchable menu', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: /^Filter by creator/ }))
    const popover = screen.getByRole('dialog', { name: 'Filter by creator' })
    const menu = await screen.findByRole('listbox', { name: 'Filter by creator' })
    const search = screen.getByRole('textbox', { name: 'Find a creator' })

    await user.type(search, 'no-such-creator')
    expect(await within(popover).findByRole('status')).toHaveTextContent('No matches')

    await user.clear(search)
    await user.type(search, 'verc')
    await user.click(within(menu).getByRole('option', { name: /Vercel/ }))

    expect(await skillsPane().findByRole('heading', { level: 2, name: '1 skill' })).toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: /^Filter by creator/ })
    expect(trigger).toHaveTextContent('Vercel')
    expect(trigger).toHaveAccessibleName('Filter by creator: Vercel')
  })

  it('describes the data sources in the About dialog', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: 'About' }))
    const dialog = await screen.findByRole('dialog', { name: 'About Agent Skills Catalog' })
    expect(within(dialog).getByRole('link', { name: /Anthropic Skills/ })).toHaveAttribute('href', 'https://example.com/anthropic')
    expect(within(dialog).getByText(/skills\.sh leaderboard snapshot captured December 22, 2026/)).toBeInTheDocument()
  })

  it('credits the creator with links to GitHub and LinkedIn in the About dialog', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: 'About' }))
    const dialog = await screen.findByRole('dialog', { name: 'About Agent Skills Catalog' })
    expect(within(dialog).getByText('Russ Rimmerman')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/russrimm')
    expect(within(dialog).getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/russrimm')
  })
})
